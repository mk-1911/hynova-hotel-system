import secrets
from datetime import date
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from psycopg.errors import InsufficientPrivilege
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from app.api.dependencies.permissions import (
    require_any_permission,
    require_permission,
)
from app.api.dependencies.tenant import TenantContext
from app.db.session import get_db

from .common import (
    SCHEMA,
    _commit,
    _hotel_scope,
    _is_privilege_error,
    _record_not_found,
    _require_hotel,
)

router = APIRouter()


class InvoiceItemCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    description: str = Field(min_length=1, max_length=300)
    quantity: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    unit_price: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    discount_amount: Decimal = Field(
        default=Decimal(0),
        ge=0,
        max_digits=14,
        decimal_places=2,
    )
    tax_rate: Decimal = Field(
        default=Decimal(0),
        ge=0,
        le=100,
        max_digits=5,
        decimal_places=2,
    )


class InvoiceCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: UUID
    invoice_date: date = Field(default_factory=date.today)
    due_date: date = Field(default_factory=date.today)
    currency: str = Field(default="EGP", min_length=3, max_length=3)
    items: list[InvoiceItemCreate] = Field(min_length=1, max_length=50)
    issue_immediately: bool = True


class PaymentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    payment_method: Literal[
        "Cash",
        "Bank_Transfer",
        "Credit_Card",
        "Debit_Card",
        "Digital_Wallet",
        "Payment_Gateway",
        "Other",
    ] = "Cash"
    transaction_reference: str | None = Field(
        default=None,
        max_length=100,
    )


InvoiceReadTenant = Annotated[
    TenantContext,
    Depends(require_permission("accounting.view")),
]
InvoiceWriteTenant = Annotated[
    TenantContext,
    Depends(require_permission("accounting.manage")),
]
PaymentWriteTenant = Annotated[
    TenantContext,
    Depends(require_any_permission(
        "accounting.manage",
        "payments.record",
    )),
]


@router.get("/hotels/{hotel_id}/finance/invoices")
def list_invoices(
    hotel_id: UUID,
    tenant: InvoiceReadTenant,
    db: Annotated[Session, Depends(get_db)],
    limit: int = 50,
    offset: int = 0,
):
    _require_hotel(db, tenant, hotel_id)

    rows = db.execute(
        text(f"""
            SELECT
                i.*,
                c.full_name AS customer_name,
                c.phone AS customer_phone,
                COALESCE((
                    SELECT SUM(p.amount)
                    FROM {SCHEMA}.payments AS p
                    WHERE p.invoice_id = i.id
                      AND p.organization_id = i.organization_id
                      AND p.status = 'Completed'
                ), 0) AS paid_amount
            FROM {SCHEMA}.invoices AS i
            JOIN {SCHEMA}.customers AS c
              ON c.id = i.customer_id
             AND c.organization_id = i.organization_id
            WHERE i.organization_id = :organization_id
            ORDER BY i.invoice_date DESC, i.created_at DESC
            LIMIT :limit OFFSET :offset
        """),
        {
            "organization_id": tenant.organization_id,
            "limit": limit,
            "offset": offset,
        },
    ).mappings().all()

    return [
        {
            **dict(row),
            "balance_due": max(
                Decimal(0),
                Decimal(row["total_amount"]) - Decimal(row["paid_amount"]),
            ),
        }
        for row in rows
    ]


@router.post(
    "/hotels/{hotel_id}/finance/invoices",
    status_code=201,
)
def create_invoice(
    hotel_id: UUID,
    payload: InvoiceCreate,
    tenant: InvoiceWriteTenant,
    db: Annotated[Session, Depends(get_db)],
):
    _require_hotel(db, tenant, hotel_id)

    if payload.due_date < payload.invoice_date:
        raise HTTPException(
            status_code=422,
            detail="Due date cannot be before invoice date.",
        )

    customer = db.execute(
        text(f"""
            SELECT id
            FROM {SCHEMA}.customers
            WHERE id = :customer_id
              AND organization_id = :organization_id
            LIMIT 1
        """),
        {
            "customer_id": payload.customer_id,
            "organization_id": tenant.organization_id,
        },
    ).first()

    if customer is None:
        raise HTTPException(
            status_code=404,
            detail="Guest not found.",
        )

    subtotal = Decimal(0)
    tax_total = Decimal(0)
    discount_total = Decimal(0)
    computed_items = []

    for item in payload.items:
        gross = (
            item.quantity * item.unit_price
        ).quantize(Decimal("0.01"))

        if item.discount_amount > gross:
            raise HTTPException(
                status_code=422,
                detail="Item discount cannot exceed line amount.",
            )

        taxable = gross - item.discount_amount
        item_tax = (
            taxable * item.tax_rate / Decimal(100)
        ).quantize(Decimal("0.01"))
        line_total = taxable + item_tax

        subtotal += gross
        discount_total += item.discount_amount
        tax_total += item_tax

        computed_items.append({
            "description": item.description.strip(),
            "quantity": item.quantity,
            "unit_price": item.unit_price,
            "discount_amount": item.discount_amount,
            "tax_rate": item.tax_rate,
            "tax_amount": item_tax,
            "line_total": line_total,
        })

    total_amount = subtotal + tax_total - discount_total
    invoice_number = f"INV-{secrets.token_hex(4).upper()}"
    invoice_status = (
        "Issued" if payload.issue_immediately else "Draft"
    )

    invoice = db.execute(
        text(f"""
            INSERT INTO {SCHEMA}.invoices (
                organization_id,
                customer_id,
                invoice_number,
                invoice_date,
                due_date,
                subtotal,
                tax_amount,
                discount_amount,
                total_amount,
                currency,
                status,
                issued_at
            )
            VALUES (
                :organization_id,
                :customer_id,
                :invoice_number,
                :invoice_date,
                :due_date,
                :subtotal,
                :tax_amount,
                :discount_amount,
                :total_amount,
                :currency,
                :status,
                CASE
                    WHEN :status = 'Issued' THEN NOW()
                    ELSE NULL
                END
            )
            RETURNING *
        """),
        {
            "organization_id": tenant.organization_id,
            "customer_id": payload.customer_id,
            "invoice_number": invoice_number,
            "invoice_date": payload.invoice_date,
            "due_date": payload.due_date,
            "subtotal": subtotal,
            "tax_amount": tax_total,
            "discount_amount": discount_total,
            "total_amount": total_amount,
            "currency": payload.currency.upper(),
            "status": invoice_status,
        },
    ).mappings().one()

    for item in computed_items:
        db.execute(
            text(f"""
                INSERT INTO {SCHEMA}.invoice_items (
                    invoice_id,
                    description,
                    quantity,
                    unit_price,
                    discount_amount,
                    tax_rate,
                    tax_amount,
                    line_total
                )
                VALUES (
                    :invoice_id,
                    :description,
                    :quantity,
                    :unit_price,
                    :discount_amount,
                    :tax_rate,
                    :tax_amount,
                    :line_total
                )
            """),
            {
                "invoice_id": invoice["id"],
                **item,
            },
        )

    _commit(db)
    return dict(invoice)


@router.post(
    "/hotels/{hotel_id}/finance/invoices/{invoice_id}/payments",
    status_code=201,
)
def record_invoice_payment(
    hotel_id: UUID,
    invoice_id: UUID,
    payload: PaymentCreate,
    tenant: PaymentWriteTenant,
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    invoice = db.execute(
        text(f"""
            SELECT
                id,
                total_amount,
                currency,
                status,
                invoice_number
            FROM {SCHEMA}.invoices
            WHERE id = :invoice_id
              AND organization_id = :organization_id
            FOR UPDATE
        """),
        {
            "invoice_id": invoice_id,
            "organization_id": tenant.organization_id,
        },
    ).mappings().first()

    if invoice is None:
        _record_not_found("Invoice not found.")

    if invoice["status"] in ("Cancelled", "Voided", "Paid"):
        raise HTTPException(
            status_code=409,
            detail=(
                "Cannot record payment on an invoice with status "
                f"{invoice['status']}."
            ),
        )

    already_paid = Decimal(
        db.execute(
            text(f"""
                SELECT COALESCE(SUM(amount), 0)
                FROM {SCHEMA}.payments
                WHERE invoice_id = :invoice_id
                  AND organization_id = :organization_id
                  AND status = 'Completed'
            """),
            {
                "invoice_id": invoice_id,
                "organization_id": tenant.organization_id,
            },
        ).scalar_one()
    )

    remaining = Decimal(invoice["total_amount"]) - already_paid

    if payload.amount > remaining:
        raise HTTPException(
            status_code=409,
            detail=(
                "Payment exceeds remaining invoice balance "
                f"({remaining})."
            ),
        )

    payment = db.execute(
        text(f"""
            INSERT INTO {SCHEMA}.payments (
                organization_id,
                invoice_id,
                payment_date,
                amount,
                payment_method,
                transaction_reference,
                status
            )
            VALUES (
                :organization_id,
                :invoice_id,
                NOW(),
                :amount,
                :payment_method,
                :transaction_reference,
                'Completed'
            )
            RETURNING *
        """),
        {
            "organization_id": tenant.organization_id,
            "invoice_id": invoice_id,
            "amount": payload.amount,
            "payment_method": payload.payment_method,
            "transaction_reference": payload.transaction_reference,
        },
    ).mappings().one()

    new_paid = already_paid + payload.amount
    new_status = (
        "Paid"
        if new_paid >= Decimal(invoice["total_amount"])
        else "Partially_Paid"
    )

    db.execute(
        text(f"""
            UPDATE {SCHEMA}.invoices
            SET status = :status,
                updated_at = NOW()
            WHERE id = :invoice_id
              AND organization_id = :organization_id
        """),
        {
            "status": new_status,
            "invoice_id": invoice_id,
            "organization_id": tenant.organization_id,
        },
    )

    # Keep the original savepoint behavior: failure to mirror the payment
    # into finance_transactions must not discard the payment itself.
    try:
        with db.begin_nested():
            db.execute(
                text(f"""
                    INSERT INTO {SCHEMA}.finance_transactions (
                        organization_id,
                        branch_id,
                        hotel_id,
                        transaction_type,
                        description,
                        amount,
                        currency,
                        payment_method,
                        reference_number,
                        transaction_date
                    )
                    VALUES (
                        :organization_id,
                        :branch_id,
                        :hotel_id,
                        'Income',
                        :description,
                        :amount,
                        :currency,
                        :payment_method,
                        :reference_number,
                        CURRENT_DATE
                    )
                """),
                {
                    **scope,
                    "description": (
                        f"Invoice payment ({invoice['invoice_number']})"
                    ),
                    "amount": payload.amount,
                    "currency": invoice["currency"],
                    "payment_method": payload.payment_method,
                    "reference_number": (
                        payload.transaction_reference
                        or invoice["invoice_number"]
                    ),
                },
            )
    except ProgrammingError as exc:
        if not _is_privilege_error(exc):
            raise

    _commit(db)
    return dict(payment)
