from datetime import date, timedelta
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from psycopg.errors import InsufficientPrivilege
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from app.api.dependencies.permissions import require_permission
from app.api.dependencies.tenant import TenantContext, get_tenant_context
from app.db.session import get_db

from .common import (
    SCHEMA,
    _hotel_scope,
    _is_privilege_error,
    _require_hotel,
    _resolve_period,
)

router = APIRouter()


@router.get("/hotels/{hotel_id}/reports/overview")
def get_reports_overview(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reports.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    date_from: date | None = None,
    date_to: date | None = None,
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)
    start, end = _resolve_period(date_from, date_to)

    income = Decimal(0)
    expenses = Decimal(0)
    tx_count = 0

    try:
        with db.begin_nested():
            finance = db.execute(
                text(f"""
                    SELECT
                        COALESCE(
                            SUM(amount) FILTER (
                                WHERE transaction_type = 'Income'
                            ), 0
                        ) AS income,
                        COALESCE(
                            SUM(amount) FILTER (
                                WHERE transaction_type = 'Expense'
                            ), 0
                        ) AS expenses,
                        COUNT(*) AS tx_count
                    FROM {SCHEMA}.finance_transactions
                    WHERE organization_id = :organization_id
                      AND branch_id IS NOT DISTINCT FROM :branch_id
                      AND hotel_id = :hotel_id
                      AND transaction_date BETWEEN :date_from AND :date_to
                """),
                {
                    **scope,
                    "date_from": start,
                    "date_to": end,
                },
            ).mappings().one()

            income = Decimal(finance["income"])
            expenses = Decimal(finance["expenses"])
            tx_count = int(finance["tx_count"])

    except ProgrammingError as exc:
        if not _is_privilege_error(exc):
            raise

    inv_items = 0
    low_stock_items = 0
    inv_value = Decimal(0)

    try:
        with db.begin_nested():
            inventory = db.execute(
                text(f"""
                    SELECT
                        COUNT(*) AS item_count,
                        COUNT(*) FILTER (
                            WHERE quantity <= minimum_quantity
                        ) AS low_stock_count,
                        COALESCE(
                            SUM(quantity * unit_cost), 0
                        ) AS stock_value
                    FROM {SCHEMA}.inventory_items
                    WHERE organization_id = :organization_id
                      AND branch_id IS NOT DISTINCT FROM :branch_id
                      AND hotel_id = :hotel_id
                      AND is_active = TRUE
                """),
                scope,
            ).mappings().one()

            inv_items = int(inventory["item_count"])
            low_stock_items = int(inventory["low_stock_count"])
            inv_value = Decimal(inventory["stock_value"])

    except ProgrammingError as exc:
        if not _is_privilege_error(exc):
            raise

    ops = db.execute(
        text(f"""
            SELECT
                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.rooms
                    WHERE hotel_id = :hotel_id
                ) AS total_rooms,
                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.rooms
                    WHERE hotel_id = :hotel_id
                      AND status = 'Occupied'
                ) AS occupied_rooms,
                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.rooms
                    WHERE hotel_id = :hotel_id
                      AND status NOT IN (
                          'Maintenance',
                          'Out_of_Service'
                      )
                ) AS operational_rooms,
                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.reservations
                    WHERE hotel_id = :hotel_id
                      AND check_in <= :date_to
                      AND check_out >= :date_from
                ) AS total_reservations,
                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.reservations
                    WHERE hotel_id = :hotel_id
                      AND check_in BETWEEN :date_from AND :date_to
                      AND status NOT IN ('Cancelled', 'No_Show')
                ) AS arrivals_count,
                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.reservations
                    WHERE hotel_id = :hotel_id
                      AND check_out BETWEEN :date_from AND :date_to
                      AND status IN ('Checked_In', 'Checked_Out')
                ) AS departures_count,
                (
                    SELECT COUNT(DISTINCT customer_id)
                    FROM {SCHEMA}.reservations
                    WHERE hotel_id = :hotel_id
                      AND check_in <= :date_to
                      AND check_out >= :date_from
                ) AS active_guests,
                (
                    SELECT COALESCE(
                        SUM(
                            GREATEST(
                                0,
                                LEAST(
                                    r.check_out,
                                    CAST(:date_to AS date) + 1
                                )
                                - GREATEST(
                                    r.check_in,
                                    CAST(:date_from AS date)
                                )
                            ) * rr.nightly_rate
                        ),
                        0
                    )
                    FROM {SCHEMA}.reservations AS r
                    JOIN {SCHEMA}.reservation_rooms AS rr
                      ON rr.reservation_id = r.id
                     AND rr.hotel_id = r.hotel_id
                    WHERE r.hotel_id = :hotel_id
                      AND r.status IN (
                          'Confirmed',
                          'Checked_In',
                          'Checked_Out'
                      )
                      AND r.check_in <= :date_to
                      AND r.check_out > :date_from
                ) AS room_revenue,
                (
                    SELECT COALESCE(SUM(p.amount), 0)
                    FROM {SCHEMA}.payments AS p
                    JOIN {SCHEMA}.invoices AS i
                      ON i.id = p.invoice_id
                     AND i.organization_id = p.organization_id
                    WHERE p.organization_id = :organization_id
                      AND p.status = 'Completed'
                      AND p.payment_date::date
                          BETWEEN :date_from AND :date_to
                ) AS collected_payments
        """),
        {
            "hotel_id": hotel_id,
            "organization_id": tenant.organization_id,
            "date_from": start,
            "date_to": end,
        },
    ).mappings().one()

    operational_rooms = int(ops["operational_rooms"])
    occupied_rooms = int(ops["occupied_rooms"])

    occupancy_rate = (
        round(occupied_rooms / operational_rooms * 100, 1)
        if operational_rooms > 0
        else 0.0
    )

    effective_income = (
        income
        if income > 0
        else Decimal(ops["room_revenue"])
    )

    return {
        "hotel_id": hotel_id,
        "date_from": start,
        "date_to": end,
        "total_income": effective_income,
        "total_expenses": expenses,
        "net_profit": effective_income - expenses,
        "total_transactions": tx_count,
        "transaction_count": tx_count,
        "inventory_items": inv_items,
        "low_stock_items": low_stock_items,
        "inventory_value": inv_value,
        "total_rooms": int(ops["total_rooms"]),
        "occupied_rooms": occupied_rooms,
        "occupancy_rate": occupancy_rate,
        "total_reservations": int(ops["total_reservations"]),
        "arrivals_count": int(ops["arrivals_count"]),
        "departures_count": int(ops["departures_count"]),
        "active_guests": int(ops["active_guests"]),
        "room_revenue": Decimal(ops["room_revenue"]),
        "collected_payments": Decimal(ops["collected_payments"]),
    }


@router.get("/hotels/{hotel_id}/reports/occupancy")
def get_occupancy_report(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reports.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    date_from: date | None = None,
    date_to: date | None = None,
):
    _require_hotel(db, tenant, hotel_id)
    start, end = _resolve_period(date_from, date_to)

    if (end - start).days > 90:
        start = end - timedelta(days=90)

    operational_rooms = int(
        db.execute(
            text(f"""
                SELECT COUNT(*)
                FROM {SCHEMA}.rooms
                WHERE hotel_id = :hotel_id
                  AND status NOT IN (
                      'Maintenance',
                      'Out_of_Service'
                  )
            """),
            {"hotel_id": hotel_id},
        ).scalar_one()
    )

    rows = db.execute(
        text(f"""
            WITH days AS (
                SELECT generate_series(
                    CAST(:date_from AS date),
                    CAST(:date_to AS date),
                    INTERVAL '1 day'
                )::date AS day
            )
            SELECT
                d.day AS date,
                COUNT(DISTINCT rr.room_id)::INTEGER AS occupied_rooms,
                COALESCE(SUM(rr.nightly_rate), 0) AS room_revenue
            FROM days AS d
            LEFT JOIN {SCHEMA}.reservations AS r
              ON r.hotel_id = :hotel_id
             AND r.status IN (
                 'Confirmed',
                 'Checked_In',
                 'Checked_Out'
             )
             AND r.check_in <= d.day
             AND r.check_out > d.day
            LEFT JOIN {SCHEMA}.reservation_rooms AS rr
              ON rr.reservation_id = r.id
             AND rr.hotel_id = r.hotel_id
            GROUP BY d.day
            ORDER BY d.day
        """),
        {
            "hotel_id": hotel_id,
            "date_from": start,
            "date_to": end,
        },
    ).mappings().all()

    return [
        {
            "date": row["date"],
            "occupied_rooms": int(row["occupied_rooms"]),
            "operational_rooms": operational_rooms,
            "occupancy_rate": (
                round(
                    int(row["occupied_rooms"])
                    / operational_rooms
                    * 100,
                    1,
                )
                if operational_rooms > 0
                else 0.0
            ),
            "room_revenue": Decimal(row["room_revenue"]),
        }
        for row in rows
    ]


@router.get("/hotels/{hotel_id}/reports/reservations")
def get_reservations_report(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reports.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    date_from: date | None = None,
    date_to: date | None = None,
):
    _require_hotel(db, tenant, hotel_id)
    start, end = _resolve_period(date_from, date_to)

    by_status = db.execute(
        text(f"""
            SELECT
                status,
                COUNT(*)::INTEGER AS count
            FROM {SCHEMA}.reservations
            WHERE hotel_id = :hotel_id
              AND check_in <= :date_to
              AND check_out >= :date_from
            GROUP BY status
            ORDER BY count DESC
        """),
        {
            "hotel_id": hotel_id,
            "date_from": start,
            "date_to": end,
        },
    ).mappings().all()

    items = db.execute(
        text(f"""
            SELECT
                r.id,
                r.booking_number,
                c.full_name AS customer_name,
                c.phone AS customer_phone,
                r.check_in,
                r.check_out,
                r.status,
                GREATEST(
                    1,
                    r.check_out - r.check_in
                )::INTEGER AS nights,
                COUNT(rr.id)::INTEGER AS room_count,
                COALESCE(
                    SUM(
                        rr.nightly_rate
                        * GREATEST(1, r.check_out - r.check_in)
                    ),
                    0
                ) AS total_amount
            FROM {SCHEMA}.reservations AS r
            JOIN {SCHEMA}.customers AS c
              ON c.id = r.customer_id
             AND c.organization_id = r.organization_id
            LEFT JOIN {SCHEMA}.reservation_rooms AS rr
              ON rr.reservation_id = r.id
             AND rr.hotel_id = r.hotel_id
            WHERE r.hotel_id = :hotel_id
              AND r.check_in <= :date_to
              AND r.check_out >= :date_from
            GROUP BY r.id, c.full_name, c.phone
            ORDER BY r.check_in DESC
            LIMIT 200
        """),
        {
            "hotel_id": hotel_id,
            "date_from": start,
            "date_to": end,
        },
    ).mappings().all()

    return {
        "by_status": [dict(row) for row in by_status],
        "reservations": [dict(row) for row in items],
    }


@router.get("/hotels/{hotel_id}/reports/rooms")
def get_room_performance_report(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reports.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    date_from: date | None = None,
    date_to: date | None = None,
):
    _require_hotel(db, tenant, hotel_id)
    start, end = _resolve_period(date_from, date_to)

    rows = db.execute(
        text(f"""
            SELECT
                rm.id AS room_id,
                rm.room_number,
                rm.floor_number,
                rm.status,
                rt.name AS room_type_name,
                rt.base_rate,
                COUNT(DISTINCT r.id)::INTEGER AS booking_count,
                COALESCE(
                    SUM(
                        GREATEST(
                            0,
                            LEAST(
                                r.check_out,
                                CAST(:date_to AS date) + 1
                            )
                            - GREATEST(
                                r.check_in,
                                CAST(:date_from AS date)
                            )
                        )
                    ),
                    0
                )::INTEGER AS nights_booked,
                COALESCE(
                    SUM(
                        GREATEST(
                            0,
                            LEAST(
                                r.check_out,
                                CAST(:date_to AS date) + 1
                            )
                            - GREATEST(
                                r.check_in,
                                CAST(:date_from AS date)
                            )
                        ) * rr.nightly_rate
                    ),
                    0
                ) AS revenue
            FROM {SCHEMA}.rooms AS rm
            JOIN {SCHEMA}.room_types AS rt
              ON rt.id = rm.room_type_id
             AND rt.hotel_id = rm.hotel_id
            LEFT JOIN {SCHEMA}.reservation_rooms AS rr
              ON rr.room_id = rm.id
             AND rr.hotel_id = rm.hotel_id
            LEFT JOIN {SCHEMA}.reservations AS r
              ON r.id = rr.reservation_id
             AND r.hotel_id = rr.hotel_id
             AND r.status IN (
                 'Confirmed',
                 'Checked_In',
                 'Checked_Out'
             )
             AND r.check_in <= :date_to
             AND r.check_out > :date_from
            WHERE rm.hotel_id = :hotel_id
            GROUP BY rm.id, rt.name, rt.base_rate
            ORDER BY
                revenue DESC,
                rm.floor_number,
                rm.room_number
        """),
        {
            "hotel_id": hotel_id,
            "date_from": start,
            "date_to": end,
        },
    ).mappings().all()

    return [dict(row) for row in rows]


@router.get("/hotels/{hotel_id}/reports/guests")
def get_guest_report(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reports.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    date_from: date | None = None,
    date_to: date | None = None,
):
    _require_hotel(db, tenant, hotel_id)
    start, end = _resolve_period(date_from, date_to)

    rows = db.execute(
        text(f"""
            SELECT
                c.id AS customer_id,
                c.full_name,
                c.phone,
                c.email,
                c.nationality,
                COUNT(DISTINCT r.id)::INTEGER AS stay_count,
                COALESCE(
                    SUM(
                        GREATEST(1, r.check_out - r.check_in)
                    ),
                    0
                )::INTEGER AS total_nights,
                COALESCE(
                    SUM(
                        rr.nightly_rate
                        * GREATEST(1, r.check_out - r.check_in)
                    ),
                    0
                ) AS total_spend,
                MAX(r.check_in) AS last_stay
            FROM {SCHEMA}.customers AS c
            JOIN {SCHEMA}.reservations AS r
              ON r.customer_id = c.id
             AND r.organization_id = c.organization_id
            LEFT JOIN {SCHEMA}.reservation_rooms AS rr
              ON rr.reservation_id = r.id
             AND rr.hotel_id = r.hotel_id
            WHERE r.hotel_id = :hotel_id
              AND r.status <> 'Cancelled'
              AND r.check_in <= :date_to
              AND r.check_out >= :date_from
            GROUP BY c.id
            ORDER BY total_spend DESC, stay_count DESC
            LIMIT 100
        """),
        {
            "hotel_id": hotel_id,
            "date_from": start,
            "date_to": end,
        },
    ).mappings().all()

    return [dict(row) for row in rows]


@router.get("/hotels/{hotel_id}/reports/inventory")
def get_inventory_report(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reports.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    items = db.execute(
        text(f"""
            SELECT
                i.id,
                i.name,
                i.sku,
                i.unit,
                i.quantity,
                i.minimum_quantity,
                i.unit_cost,
                (i.quantity * i.unit_cost) AS stock_value,
                (i.quantity <= i.minimum_quantity) AS is_low_stock,
                GREATEST(
                    0,
                    i.minimum_quantity - i.quantity
                ) AS shortage
            FROM {SCHEMA}.inventory_items AS i
            WHERE i.organization_id = :organization_id
              AND i.branch_id IS NOT DISTINCT FROM :branch_id
              AND i.hotel_id = :hotel_id
              AND i.is_active = TRUE
            ORDER BY
                (i.quantity <= i.minimum_quantity) DESC,
                stock_value DESC
        """),
        scope,
    ).mappings().all()

    return [dict(row) for row in items]


@router.get("/hotels/{hotel_id}/search")
def global_search(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(get_tenant_context),
    ],
    db: Annotated[Session, Depends(get_db)],
    q: str = Query(min_length=1, max_length=120),
):
    hotel = _require_hotel(db, tenant, hotel_id)
    pattern = f"%{q.strip()}%"

    results: dict[str, list] = {
        "reservations": [],
        "guests": [],
        "rooms": [],
        "inventory": [],
        "tours": [],
        "finance": [],
    }

    if "reservations.view" in tenant.permissions:
        rows = db.execute(
            text(f"""
                SELECT
                    r.id,
                    r.booking_number,
                    r.status,
                    r.check_in,
                    r.check_out,
                    c.full_name AS customer_name
                FROM {SCHEMA}.reservations AS r
                JOIN {SCHEMA}.customers AS c
                  ON c.id = r.customer_id
                 AND c.organization_id = r.organization_id
                WHERE r.hotel_id = :hotel_id
                  AND (
                      r.booking_number ILIKE :pattern
                      OR c.full_name ILIKE :pattern
                  )
                ORDER BY r.check_in DESC
                LIMIT 5
            """),
            {
                "hotel_id": hotel_id,
                "pattern": pattern,
            },
        ).mappings().all()

        results["reservations"] = [dict(row) for row in rows]

    if "guests.view" in tenant.permissions:
        rows = db.execute(
            text(f"""
                SELECT DISTINCT
                    c.id,
                    c.full_name,
                    c.phone,
                    c.email
                FROM {SCHEMA}.customers AS c
                WHERE c.organization_id = :organization_id
                  AND c.is_active = TRUE
                  AND (
                      c.full_name ILIKE :pattern
                      OR c.phone ILIKE :pattern
                      OR c.email ILIKE :pattern
                  )
                ORDER BY c.full_name
                LIMIT 5
            """),
            {
                "hotel_id": hotel_id,
                "organization_id": tenant.organization_id,
                "pattern": pattern,
            },
        ).mappings().all()

        results["guests"] = [dict(row) for row in rows]

    if "rooms.view" in tenant.permissions:
        rows = db.execute(
            text(f"""
                SELECT
                    rm.id,
                    rm.room_number,
                    rm.floor_number,
                    rm.status,
                    rt.name AS room_type_name
                FROM {SCHEMA}.rooms AS rm
                JOIN {SCHEMA}.room_types AS rt
                  ON rt.id = rm.room_type_id
                 AND rt.hotel_id = rm.hotel_id
                WHERE rm.hotel_id = :hotel_id
                  AND (
                      rm.room_number ILIKE :pattern
                      OR rt.name ILIKE :pattern
                  )
                ORDER BY rm.room_number
                LIMIT 5
            """),
            {
                "hotel_id": hotel_id,
                "pattern": pattern,
            },
        ).mappings().all()

        results["rooms"] = [dict(row) for row in rows]

    if "inventory.view" in tenant.permissions:
        try:
            with db.begin_nested():
                rows = db.execute(
                    text(f"""
                        SELECT
                            id,
                            name,
                            sku,
                            quantity,
                            minimum_quantity,
                            unit
                        FROM {SCHEMA}.inventory_items
                        WHERE organization_id = :organization_id
                          AND branch_id IS NOT DISTINCT FROM :branch_id
                          AND hotel_id = :hotel_id
                          AND is_active = TRUE
                          AND (
                              name ILIKE :pattern
                              OR sku ILIKE :pattern
                          )
                        ORDER BY name
                        LIMIT 5
                    """),
                    {
                        **_hotel_scope(hotel),
                        "pattern": pattern,
                    },
                ).mappings().all()

                results["inventory"] = [
                    dict(row) for row in rows
                ]

        except ProgrammingError as exc:
            if not _is_privilege_error(exc):
                raise

    if "tours.view" in tenant.permissions:
        rows = db.execute(
            text(f"""
                SELECT p.id, p.name, p.destination,
                       min(d.departure_date) AS next_departure
                FROM {SCHEMA}.tour_packages p
                LEFT JOIN {SCHEMA}.tour_departures d
                  ON d.tour_package_id=p.id AND d.organization_id=p.organization_id
                 AND d.status NOT IN ('Cancelled','Completed')
                WHERE p.organization_id=:organization_id AND p.is_active=TRUE
                  AND (p.name ILIKE :pattern OR p.destination ILIKE :pattern)
                GROUP BY p.id,p.name,p.destination
                ORDER BY p.name LIMIT 5
            """), {"organization_id":tenant.organization_id,"pattern":pattern}
        ).mappings().all()
        results["tours"] = [dict(row) for row in rows]

    if "accounting.view" in tenant.permissions:
        rows = db.execute(
            text(f"""
                SELECT ft.id, ft.reference_number, ft.description,
                       ft.transaction_type, ft.amount, fc.name AS category_name
                FROM {SCHEMA}.finance_transactions ft
                LEFT JOIN {SCHEMA}.finance_categories fc
                  ON fc.id=ft.category_id AND fc.organization_id=ft.organization_id
                WHERE ft.organization_id=:organization_id
                  AND ft.branch_id IS NOT DISTINCT FROM :branch_id
                  AND ft.hotel_id=:hotel_id
                  AND (ft.reference_number ILIKE :pattern OR ft.description ILIKE :pattern OR fc.name ILIKE :pattern)
                ORDER BY ft.transaction_date DESC LIMIT 5
            """), {**_hotel_scope(hotel),"pattern":pattern}
        ).mappings().all()
        results["finance"] = [dict(row) for row in rows]

    return results


@router.get("/hotels/{hotel_id}/notifications")
def list_notifications(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(get_tenant_context),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    notifications: list[dict] = []

    if "reservations.view" in tenant.permissions:
        arrivals = db.execute(
            text(f"""
                SELECT
                    r.id,
                    r.booking_number,
                    c.full_name,
                    r.status
                FROM {SCHEMA}.reservations AS r
                JOIN {SCHEMA}.customers AS c
                  ON c.id = r.customer_id
                 AND c.organization_id = r.organization_id
                WHERE r.hotel_id = :hotel_id
                  AND r.check_in = CURRENT_DATE
                  AND r.status IN ('Pending', 'Confirmed')
                ORDER BY r.created_at DESC
                LIMIT 5
            """),
            {"hotel_id": hotel_id},
        ).mappings().all()

        for row in arrivals:
            notifications.append({
                "id": f"arrival-{row['id']}",
                "type": "arrival",
                "severity": "info",
                "title": f"Arrival today: {row['full_name']}",
                "subtitle": (
                    f"Booking {row['booking_number']} "
                    f"({row['status']})"
                ),
                "route": "/app/operations",
            })

    if "inventory.view" in tenant.permissions:
        try:
            with db.begin_nested():
                low_items = db.execute(
                    text(f"""
                        SELECT
                            id,
                            name,
                            quantity,
                            minimum_quantity,
                            unit
                        FROM {SCHEMA}.inventory_items
                        WHERE organization_id = :organization_id
                          AND branch_id IS NOT DISTINCT FROM :branch_id
                          AND hotel_id = :hotel_id
                          AND is_active = TRUE
                          AND quantity <= minimum_quantity
                        ORDER BY
                            (minimum_quantity - quantity) DESC
                        LIMIT 5
                    """),
                    _hotel_scope(hotel),
                ).mappings().all()

                for item in low_items:
                    notifications.append({
                        "id": f"low-stock-{item['id']}",
                        "type": "low_stock",
                        "severity": "warning",
                        "title": f"Low stock: {item['name']}",
                        "subtitle": (
                            f"{item['quantity']} {item['unit']} "
                            f"(min {item['minimum_quantity']})"
                        ),
                        "route": "/app/inventory",
                    })

        except ProgrammingError as exc:
            if not _is_privilege_error(exc):
                raise

    if any(
        permission in tenant.permissions
        for permission in (
            "accounting.view",
            "finance.view",
            "billing.view",
        )
    ):
        overdue = db.execute(
            text(f"""
                SELECT
                    i.id,
                    i.invoice_number,
                    i.total_amount,
                    i.currency,
                    c.full_name
                FROM {SCHEMA}.invoices AS i
                JOIN {SCHEMA}.customers AS c
                  ON c.id = i.customer_id
                 AND c.organization_id = i.organization_id
                WHERE i.organization_id = :organization_id
                  AND i.status IN (
                      'Issued',
                      'Partially_Paid',
                      'Overdue'
                  )
                  AND i.due_date <= CURRENT_DATE
                ORDER BY i.due_date ASC
                LIMIT 5
            """),
            {
                "organization_id": tenant.organization_id,
            },
        ).mappings().all()

        for invoice in overdue:
            notifications.append({
                "id": f"invoice-{invoice['id']}",
                "type": "payment_due",
                "severity": "warning",
                "title": (
                    f"Payment due: {invoice['invoice_number']}"
                ),
                "subtitle": (
                    f"{invoice['full_name']} Â· "
                    f"{invoice['total_amount']} "
                    f"{invoice['currency']}"
                ),
                "route": "/app/finance",
            })

    return notifications
