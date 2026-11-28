from datetime import date
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.dependencies.permissions import require_permission
from app.api.dependencies.tenant import TenantContext
from app.db.session import get_db

from .common import (
    SCHEMA,
    _commit,
    _exec_safe,
    _hotel_scope,
    _record_not_found,
    _require_hotel,
)

router = APIRouter()


class FinanceCategoryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=120)
    category_type: Literal["Income", "Expense"]


class FinanceTransactionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    transaction_type: Literal["Income", "Expense"]
    description: str = Field(min_length=1, max_length=500)
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    currency: str = Field(default="EGP", min_length=3, max_length=3)
    category_id: UUID | None = None
    payment_method: str | None = Field(default=None, max_length=40)
    reference_number: str | None = Field(default=None, max_length=120)
    transaction_date: date = Field(default_factory=date.today)
    notes: str | None = None


class FinanceTransactionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    transaction_type: Literal["Income", "Expense"] | None = None
    description: str | None = Field(default=None, min_length=1, max_length=500)
    amount: Decimal | None = Field(
        default=None,
        gt=0,
        max_digits=14,
        decimal_places=2,
    )
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    category_id: UUID | None = None
    payment_method: str | None = Field(default=None, max_length=40)
    reference_number: str | None = Field(default=None, max_length=120)
    transaction_date: date | None = None
    notes: str | None = None


FinanceReadTenant = Annotated[
    TenantContext,
    Depends(require_permission("accounting.view")),
]
FinanceWriteTenant = Annotated[
    TenantContext,
    Depends(require_permission("accounting.manage")),
]


@router.get("/hotels/{hotel_id}/finance/categories")
def list_finance_categories(
    hotel_id: UUID,
    tenant: FinanceReadTenant,
    db: Annotated[Session, Depends(get_db)],
    category_type: Literal["Income", "Expense"] | None = None,
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    rows = _exec_safe(
        db,
        f"""
            SELECT *
            FROM {SCHEMA}.finance_categories
            WHERE organization_id = :organization_id
              AND branch_id IS NOT DISTINCT FROM :branch_id
              AND hotel_id = :hotel_id
              AND is_active = TRUE
              AND (
                  CAST(:category_type AS TEXT) IS NULL
                  OR category_type = CAST(:category_type AS TEXT)
              )
            ORDER BY category_type, name
        """,
        {**scope, "category_type": category_type},
    ).mappings().all()

    return [dict(row) for row in rows]


@router.post(
    "/hotels/{hotel_id}/finance/categories",
    status_code=201,
)
def create_finance_category(
    hotel_id: UUID,
    payload: FinanceCategoryCreate,
    tenant: FinanceWriteTenant,
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    row = _exec_safe(
        db,
        f"""
            INSERT INTO {SCHEMA}.finance_categories (
                organization_id,
                branch_id,
                hotel_id,
                name,
                category_type
            )
            VALUES (
                :organization_id,
                :branch_id,
                :hotel_id,
                :name,
                :category_type
            )
            RETURNING *
        """,
        {
            **scope,
            "name": payload.name.strip(),
            "category_type": payload.category_type,
        },
    ).mappings().one()

    _commit(db)
    return dict(row)


@router.get("/hotels/{hotel_id}/finance/summary")
def get_finance_summary(
    hotel_id: UUID,
    tenant: FinanceReadTenant,
    db: Annotated[Session, Depends(get_db)],
    date_from: date | None = None,
    date_to: date | None = None,
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=422,
            detail="The start date must not be after the end date.",
        )

    row = _exec_safe(
        db,
        f"""
            SELECT
                COALESCE(
                    SUM(amount) FILTER (
                        WHERE transaction_type = 'Income'
                    ), 0
                ) AS total_income,
                COALESCE(
                    SUM(amount) FILTER (
                        WHERE transaction_type = 'Expense'
                    ), 0
                ) AS total_expenses,
                COUNT(*) AS transaction_count
            FROM {SCHEMA}.finance_transactions
            WHERE organization_id = :organization_id
              AND branch_id IS NOT DISTINCT FROM :branch_id
              AND hotel_id = :hotel_id
              AND (
                  CAST(:date_from AS DATE) IS NULL
                  OR transaction_date >= :date_from
              )
              AND (
                  CAST(:date_to AS DATE) IS NULL
                  OR transaction_date <= :date_to
              )
        """,
        {
            **scope,
            "date_from": date_from,
            "date_to": date_to,
        },
    ).mappings().one()

    # Invoices and payments are organization-scoped in the current schema.
    # They cannot be accurately attributed to one hotel until invoices
    # have a hotel_id or another authoritative hotel relationship.
    inv_row = db.execute(
        text(f"""
            SELECT
                COALESCE(SUM(i.total_amount), 0) AS total_invoiced,
                COALESCE((
                    SELECT SUM(p.amount)
                    FROM {SCHEMA}.payments AS p
                    JOIN {SCHEMA}.invoices AS pi
                      ON pi.id = p.invoice_id
                     AND pi.organization_id = p.organization_id
                    WHERE p.organization_id = :organization_id
                      AND p.status = 'Completed'
                      AND pi.status NOT IN ('Cancelled', 'Voided')
                ), 0) AS total_collected
            FROM {SCHEMA}.invoices AS i
            WHERE i.organization_id = :organization_id
              AND i.status NOT IN ('Cancelled', 'Voided')
        """),
        {"organization_id": tenant.organization_id},
    ).mappings().one()

    income = Decimal(row["total_income"])
    expenses = Decimal(row["total_expenses"])
    total_invoiced = Decimal(inv_row["total_invoiced"])
    total_collected = Decimal(inv_row["total_collected"])

    return {
        "hotel_id": hotel_id,
        "date_from": date_from,
        "date_to": date_to,
        "total_income": income,
        "total_expenses": expenses,
        "net_profit": income - expenses,
        "transaction_count": int(row["transaction_count"]),
        "total_invoiced": total_invoiced,
        "total_collected": total_collected,
        "outstanding_balance": max(
            Decimal(0),
            total_invoiced - total_collected,
        ),
    }


@router.get("/hotels/{hotel_id}/finance/transactions")
def list_finance_transactions(
    hotel_id: UUID,
    tenant: FinanceReadTenant,
    db: Annotated[Session, Depends(get_db)],
    transaction_type: Literal["Income", "Expense"] | None = None,
    category_id: UUID | None = None,
    search: str | None = Query(default=None, max_length=150),
    date_from: date | None = None,
    date_to: date | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    if date_from and date_to and date_from > date_to:
        raise HTTPException(status_code=422, detail="Invalid date range.")

    normalized_search = search.strip() if search else None

    rows = _exec_safe(
        db,
        f"""
            SELECT
                ft.*,
                fc.name AS category_name
            FROM {SCHEMA}.finance_transactions AS ft
            LEFT JOIN {SCHEMA}.finance_categories AS fc
              ON fc.id = ft.category_id
             AND fc.hotel_id = ft.hotel_id
            WHERE ft.organization_id = :organization_id
              AND ft.branch_id IS NOT DISTINCT FROM :branch_id
              AND ft.hotel_id = :hotel_id
              AND (
                  CAST(:transaction_type AS TEXT) IS NULL
                  OR ft.transaction_type = :transaction_type
              )
              AND (
                  CAST(:category_id AS UUID) IS NULL
                  OR ft.category_id = :category_id
              )
              AND (
                  CAST(:date_from AS DATE) IS NULL
                  OR ft.transaction_date >= :date_from
              )
              AND (
                  CAST(:date_to AS DATE) IS NULL
                  OR ft.transaction_date <= :date_to
              )
              AND (
                  CAST(:search AS TEXT) IS NULL
                  OR ft.description ILIKE :search_pattern
                  OR ft.reference_number ILIKE :search_pattern
                  OR ft.payment_method ILIKE :search_pattern
                  OR fc.name ILIKE :search_pattern
              )
            ORDER BY ft.transaction_date DESC, ft.created_at DESC
            LIMIT :limit OFFSET :offset
        """,
        {
            **scope,
            "transaction_type": transaction_type,
            "category_id": category_id,
            "date_from": date_from,
            "date_to": date_to,
            "search": normalized_search,
            "search_pattern": (
                f"%{normalized_search}%"
                if normalized_search
                else None
            ),
            "limit": limit,
            "offset": offset,
        },
    ).mappings().all()

    return [dict(row) for row in rows]


@router.post(
    "/hotels/{hotel_id}/finance/transactions",
    status_code=201,
)
def create_finance_transaction(
    hotel_id: UUID,
    payload: FinanceTransactionCreate,
    tenant: FinanceWriteTenant,
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    if payload.category_id is not None:
        category = _exec_safe(
            db,
            f"""
                SELECT id
                FROM {SCHEMA}.finance_categories
                WHERE id = :category_id
                  AND organization_id = :organization_id
                  AND hotel_id = :hotel_id
                LIMIT 1
            """,
            {
                "category_id": payload.category_id,
                "organization_id": tenant.organization_id,
                "hotel_id": hotel_id,
            },
        ).first()

        if category is None:
            raise HTTPException(
                status_code=404,
                detail="Finance category not found.",
            )

    row = _exec_safe(
        db,
        f"""
            INSERT INTO {SCHEMA}.finance_transactions (
                organization_id,
                branch_id,
                hotel_id,
                category_id,
                transaction_type,
                description,
                amount,
                currency,
                payment_method,
                reference_number,
                transaction_date,
                notes
            )
            VALUES (
                :organization_id,
                :branch_id,
                :hotel_id,
                :category_id,
                :transaction_type,
                :description,
                :amount,
                :currency,
                :payment_method,
                :reference_number,
                :transaction_date,
                :notes
            )
            RETURNING *
        """,
        {
            **scope,
            **payload.model_dump(),
            "currency": payload.currency.upper(),
        },
    ).mappings().one()

    _commit(db)
    return dict(row)


@router.patch(
    "/hotels/{hotel_id}/finance/transactions/{transaction_id}"
)
def update_finance_transaction(
    hotel_id: UUID,
    transaction_id: UUID,
    payload: FinanceTransactionUpdate,
    tenant: FinanceWriteTenant,
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(
            status_code=422,
            detail="At least one field must be supplied.",
        )

    for required_field in (
        "transaction_type",
        "description",
        "amount",
        "currency",
        "transaction_date",
    ):
        if required_field in changes and changes[required_field] is None:
            raise HTTPException(
                status_code=422,
                detail=f"{required_field} cannot be null.",
            )

    if "currency" in changes:
        changes["currency"] = changes["currency"].upper()

    if changes.get("category_id") is not None:
        category = _exec_safe(
            db,
            f"""
                SELECT id
                FROM {SCHEMA}.finance_categories
                WHERE id = :category_id
                  AND organization_id = :organization_id
                  AND hotel_id = :hotel_id
                  AND is_active = TRUE
                LIMIT 1
            """,
            {
                "category_id": changes["category_id"],
                "organization_id": tenant.organization_id,
                "hotel_id": hotel_id,
            },
        ).first()

        if category is None:
            raise HTTPException(
                status_code=404,
                detail="Finance category not found.",
            )

    allowed = {
        "transaction_type",
        "description",
        "amount",
        "currency",
        "category_id",
        "payment_method",
        "reference_number",
        "transaction_date",
        "notes",
    }

    assignments = ", ".join(
        f"{column} = :{column}"
        for column in changes
        if column in allowed
    )

    if not assignments:
        raise HTTPException(
            status_code=422,
            detail="No valid fields supplied.",
        )

    row = _exec_safe(
        db,
        f"""
            UPDATE {SCHEMA}.finance_transactions
            SET {assignments}, updated_at = NOW()
            WHERE id = :transaction_id
              AND organization_id = :organization_id
              AND branch_id IS NOT DISTINCT FROM :branch_id
              AND hotel_id = :hotel_id
            RETURNING *
        """,
        {
            **scope,
            **changes,
            "transaction_id": transaction_id,
        },
    ).mappings().first()

    if row is None:
        _record_not_found()

    _commit(db)
    return dict(row)


@router.delete(
    "/hotels/{hotel_id}/finance/transactions/{transaction_id}",
    status_code=204,
)
def delete_finance_transaction(
    hotel_id: UUID,
    transaction_id: UUID,
    tenant: FinanceWriteTenant,
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    deleted = _exec_safe(
        db,
        f"""
            DELETE FROM {SCHEMA}.finance_transactions
            WHERE id = :transaction_id
              AND organization_id = :organization_id
              AND branch_id IS NOT DISTINCT FROM :branch_id
              AND hotel_id = :hotel_id
            RETURNING id
        """,
        {
            **scope,
            "transaction_id": transaction_id,
        },
    ).first()

    if deleted is None:
        _record_not_found()

    _commit(db)


@router.get("/hotels/{hotel_id}/finance/accounts")
def list_chart_of_accounts(
    hotel_id: UUID,
    tenant: FinanceReadTenant,
    db: Annotated[Session, Depends(get_db)],
):
    _require_hotel(db, tenant, hotel_id)

    rows = db.execute(
        text(f"""
            SELECT
                id,
                account_code,
                account_name,
                account_type,
                parent_account_id,
                is_active
            FROM {SCHEMA}.accounts
            WHERE organization_id = :organization_id
              AND is_active = TRUE
            ORDER BY account_code
        """),
        {"organization_id": tenant.organization_id},
    ).mappings().all()

    return [dict(row) for row in rows]
