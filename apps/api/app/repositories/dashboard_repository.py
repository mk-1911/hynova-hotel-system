from datetime import date, timedelta
from decimal import Decimal
import logging
from typing import Any
from uuid import UUID

from psycopg.errors import InsufficientPrivilege
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from app.core.config import settings

SCHEMA = f'"{settings.DB_SCHEMA}"'
logger = logging.getLogger(__name__)


def _is_insufficient_privilege(exc: ProgrammingError) -> bool:
    orig = getattr(exc, "orig", None)
    return isinstance(orig, InsufficientPrivilege) or getattr(orig, "sqlstate", None) == "42501"


class DashboardRepository:

    @staticmethod
    def _one(db: Session, query: str, params: dict[str, Any]):
        result = db.execute(text(query), params).mappings().first()
        return dict(result) if result is not None else None

    @staticmethod
    def _many(db: Session, query: str, params: dict[str, Any]):
        results = db.execute(text(query), params).mappings().all()
        return [dict(row) for row in results]

    @staticmethod
    def get_hotel_dashboard(
        db: Session,
        organization_id: UUID,
        hotel_id: UUID,
        today: date,
        *,
        branch_id: UUID | None = None,
        date_from: date | None = None,
        date_to: date | None = None,
    ):
        hotel_conditions = [
            "id = :hotel_id",
            "organization_id = :organization_id",
            "is_active = TRUE",
        ]
        hotel_params: dict[str, Any] = {
            "hotel_id": hotel_id,
            "organization_id": organization_id,
        }
        if branch_id is not None:
            hotel_conditions.append("branch_id = :branch_id")
            hotel_params["branch_id"] = branch_id

        hotel = DashboardRepository._one(
            db,
            f"""
            SELECT id, branch_id, name
            FROM {SCHEMA}.hotels
            WHERE {" AND ".join(hotel_conditions)}
            """,
            hotel_params,
        )

        if hotel is None:
            return None

        resolved_to = date_to or today
        resolved_from = date_from or (resolved_to - timedelta(days=13))
        if resolved_from > resolved_to:
            raise ValueError("Dashboard start date cannot be after its end date.")
        if (resolved_to - resolved_from).days > 60:
            resolved_from = resolved_to - timedelta(days=60)
        month_start = today.replace(day=1)

        metrics = DashboardRepository._one(
            db,
            f"""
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
                      AND status = 'Available'
                ) AS available_rooms,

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
                      AND status = 'Reserved'
                ) AS reserved_rooms,

                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.rooms
                    WHERE hotel_id = :hotel_id
                      AND status = 'Cleaning'
                ) AS cleaning_rooms,

                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.rooms
                    WHERE hotel_id = :hotel_id
                      AND status = 'Maintenance'
                ) AS maintenance_rooms,

                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.rooms
                    WHERE hotel_id = :hotel_id
                      AND status = 'Out_of_Service'
                ) AS out_of_service_rooms,

                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.rooms
                    WHERE hotel_id = :hotel_id
                      AND status NOT IN ('Maintenance', 'Out_of_Service')
                ) AS operational_rooms,

                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.reservations
                    WHERE hotel_id = :hotel_id
                      AND check_in = :today
                      AND status IN ('Pending', 'Confirmed')
                ) AS arrivals_today,

                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.reservations
                    WHERE hotel_id = :hotel_id
                      AND check_out = :today
                      AND status = 'Checked_In'
                ) AS departures_today,

                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.reservations
                    WHERE hotel_id = :hotel_id
                      AND check_in >= :today
                      AND status IN ('Pending', 'Confirmed')
                ) AS upcoming_reservations_count,

                (
                    SELECT COALESCE(SUM(rr.adults_count + rr.children_count), 0)
                    FROM {SCHEMA}.reservations AS r
                    JOIN {SCHEMA}.reservation_rooms AS rr
                      ON rr.reservation_id = r.id
                     AND rr.hotel_id = r.hotel_id
                    WHERE r.hotel_id = :hotel_id
                      AND r.status = 'Checked_In'
                ) AS in_house_guests,

                (
                    SELECT COALESCE(SUM(rr.nightly_rate), 0)
                    FROM {SCHEMA}.reservations AS r
                    JOIN {SCHEMA}.reservation_rooms AS rr
                      ON rr.reservation_id = r.id
                     AND rr.hotel_id = r.hotel_id
                    WHERE r.hotel_id = :hotel_id
                      AND r.status IN ('Confirmed', 'Checked_In', 'Checked_Out')
                      AND r.check_in <= :today
                      AND r.check_out > :today
                ) AS room_revenue_today,

                (
                    SELECT COALESCE(SUM(
                        GREATEST(
                            0,
                            LEAST(r.check_out, CAST(:today AS date) + 1)
                            - GREATEST(r.check_in, CAST(:month_start AS date))
                        ) * rr.nightly_rate
                    ), 0)
                    FROM {SCHEMA}.reservations AS r
                    JOIN {SCHEMA}.reservation_rooms AS rr
                      ON rr.reservation_id = r.id
                     AND rr.hotel_id = r.hotel_id
                    WHERE r.hotel_id = :hotel_id
                      AND r.status IN ('Confirmed', 'Checked_In', 'Checked_Out')
                      AND r.check_in <= :today
                      AND r.check_out > :month_start
                ) AS room_revenue_month,

                (
                    SELECT COALESCE(SUM(i.total_amount), 0)
                    - COALESCE((
                        SELECT SUM(p.amount)
                        FROM {SCHEMA}.payments AS p
                        JOIN {SCHEMA}.invoices AS inv
                          ON inv.id = p.invoice_id
                         AND inv.organization_id = p.organization_id
                        WHERE p.organization_id = :organization_id
                          AND p.status = 'Completed'
                          AND inv.status IN ('Issued', 'Partially_Paid', 'Overdue')
                    ), 0)
                    FROM {SCHEMA}.invoices AS i
                    WHERE i.organization_id = :organization_id
                      AND i.status IN ('Issued', 'Partially_Paid', 'Overdue')
                ) AS outstanding_balances
            """,
            {
                "hotel_id": hotel_id,
                "organization_id": organization_id,
                "today": today,
                "month_start": month_start,
            },
        )

        # Optional finance_transactions metrics (graceful savepoint if DB grant not yet applied)
        fin_today = Decimal(0)
        fin_month_income = Decimal(0)
        fin_month_expenses = Decimal(0)
        recent_transactions: list[dict[str, Any]] = []

        try:
            with db.begin_nested():
                fin_row = DashboardRepository._one(
                    db,
                    f"""
                    SELECT
                        COALESCE(SUM(amount) FILTER (
                            WHERE transaction_type = 'Income' AND transaction_date = :today
                        ), 0) AS income_today,
                        COALESCE(SUM(amount) FILTER (
                            WHERE transaction_type = 'Income'
                              AND transaction_date >= :month_start
                              AND transaction_date <= :today
                        ), 0) AS income_month,
                        COALESCE(SUM(amount) FILTER (
                            WHERE transaction_type = 'Expense'
                              AND transaction_date >= :month_start
                              AND transaction_date <= :today
                        ), 0) AS expenses_month
                    FROM {SCHEMA}.finance_transactions
                    WHERE organization_id = :organization_id
                      AND hotel_id = :hotel_id
                    """,
                    {
                        "organization_id": organization_id,
                        "hotel_id": hotel_id,
                        "today": today,
                        "month_start": month_start,
                    },
                )
                if fin_row:
                    fin_today = Decimal(fin_row["income_today"])
                    fin_month_income = Decimal(fin_row["income_month"])
                    fin_month_expenses = Decimal(fin_row["expenses_month"])

                recent_transactions = DashboardRepository._many(
                    db,
                    f"""
                    SELECT
                        id,
                        transaction_type,
                        description,
                        amount,
                        currency,
                        transaction_date,
                        payment_method
                    FROM {SCHEMA}.finance_transactions
                    WHERE organization_id = :organization_id
                      AND hotel_id = :hotel_id
                    ORDER BY transaction_date DESC, created_at DESC
                    LIMIT 6
                    """,
                    {
                        "organization_id": organization_id,
                        "hotel_id": hotel_id,
                    },
                )
        except ProgrammingError as exc:
            if _is_insufficient_privilege(exc):
                logger.warning("finance_transactions privilege missing for dashboard query")
            else:
                raise

        # Optional inventory_items low-stock count
        low_stock_count = 0
        try:
            with db.begin_nested():
                inv_row = DashboardRepository._one(
                    db,
                    f"""
                    SELECT COUNT(*)::INTEGER AS low_stock_count
                    FROM {SCHEMA}.inventory_items
                    WHERE organization_id = :organization_id
                      AND hotel_id = :hotel_id
                      AND is_active = TRUE
                      AND quantity <= minimum_quantity
                    """,
                    {
                        "organization_id": organization_id,
                        "hotel_id": hotel_id,
                    },
                )
                if inv_row:
                    low_stock_count = int(inv_row["low_stock_count"])
        except ProgrammingError as exc:
            if _is_insufficient_privilege(exc):
                logger.warning("inventory_items privilege missing for dashboard query")
            else:
                raise

        room_status = DashboardRepository._many(
            db,
            f"""
            WITH status_list(status, sort_order) AS (
                VALUES
                    ('Available', 1),
                    ('Occupied', 2),
                    ('Reserved', 3),
                    ('Cleaning', 4),
                    ('Maintenance', 5),
                    ('Out_of_Service', 6)
            )
            SELECT
                s.status,
                COUNT(r.id)::INTEGER AS count
            FROM status_list AS s
            LEFT JOIN {SCHEMA}.rooms AS r
              ON r.hotel_id = :hotel_id
             AND r.status = s.status
            GROUP BY s.status, s.sort_order
            ORDER BY s.sort_order
            """,
            {"hotel_id": hotel_id},
        )

        upcoming_arrivals = DashboardRepository._many(
            db,
            f"""
            SELECT
                r.id AS reservation_id,
                r.booking_number,
                c.full_name AS customer_name,
                r.check_in,
                r.check_out,
                r.status,
                COUNT(rr.id)::INTEGER AS room_count,
                COALESCE(SUM(rr.adults_count + rr.children_count), 0)::INTEGER AS guest_count
            FROM {SCHEMA}.reservations AS r
            JOIN {SCHEMA}.customers AS c
              ON c.id = r.customer_id
             AND c.organization_id = r.organization_id
            LEFT JOIN {SCHEMA}.reservation_rooms AS rr
              ON rr.reservation_id = r.id
             AND rr.hotel_id = r.hotel_id
            WHERE r.hotel_id = :hotel_id
              AND r.check_in >= :today
              AND r.status IN ('Pending', 'Confirmed')
            GROUP BY r.id, r.booking_number, c.full_name, r.check_in, r.check_out, r.status
            ORDER BY r.check_in ASC, r.created_at ASC
            LIMIT 5
            """,
            {"hotel_id": hotel_id, "today": today},
        )

        recent_reservations = DashboardRepository._many(
            db,
            f"""
            SELECT
                r.id AS reservation_id,
                r.booking_number,
                c.full_name AS customer_name,
                r.check_in,
                r.check_out,
                r.status,
                COUNT(rr.id)::INTEGER AS room_count,
                COALESCE(
                    SUM(rr.nightly_rate * GREATEST(1, r.check_out - r.check_in)),
                    0
                ) AS estimated_total
            FROM {SCHEMA}.reservations AS r
            JOIN {SCHEMA}.customers AS c
              ON c.id = r.customer_id
             AND c.organization_id = r.organization_id
            LEFT JOIN {SCHEMA}.reservation_rooms AS rr
              ON rr.reservation_id = r.id
             AND rr.hotel_id = r.hotel_id
            WHERE r.hotel_id = :hotel_id
            GROUP BY r.id, r.booking_number, c.full_name, r.check_in, r.check_out, r.status
            ORDER BY r.created_at DESC
            LIMIT 6
            """,
            {"hotel_id": hotel_id},
        )

        booking_status_distribution = DashboardRepository._many(
            db,
            f"""
            SELECT status, COUNT(*)::INTEGER AS count
            FROM {SCHEMA}.reservations
            WHERE hotel_id = :hotel_id
              AND check_in <= :date_to
              AND check_out >= :date_from
            GROUP BY status
            ORDER BY count DESC
            """,
            {
                "hotel_id": hotel_id,
                "date_from": resolved_from,
                "date_to": resolved_to,
            },
        )

        total_rooms = int(metrics["total_rooms"])
        occupied_rooms = int(metrics["occupied_rooms"])
        operational_rooms = int(metrics["operational_rooms"])

        occupancy_rate = (
            round(occupied_rooms / operational_rooms * 100, 1)
            if operational_rooms > 0
            else 0.0
        )

        # Daily occupancy & revenue trend for the selected period.
        daily_bookings = DashboardRepository._many(
            db,
            f"""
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
             AND r.status IN ('Confirmed', 'Checked_In', 'Checked_Out')
             AND r.check_in <= d.day
             AND r.check_out > d.day
            LEFT JOIN {SCHEMA}.reservation_rooms AS rr
              ON rr.reservation_id = r.id
             AND rr.hotel_id = r.hotel_id
            GROUP BY d.day
            ORDER BY d.day
            """,
            {
                "hotel_id": hotel_id,
                "date_from": resolved_from,
                "date_to": resolved_to,
            },
        )

        fin_by_day: dict[date, tuple[Decimal, Decimal]] = {}
        try:
            with db.begin_nested():
                fin_days = DashboardRepository._many(
                    db,
                    f"""
                    SELECT
                        transaction_date AS date,
                        COALESCE(SUM(amount) FILTER (WHERE transaction_type = 'Income'), 0) AS income,
                        COALESCE(SUM(amount) FILTER (WHERE transaction_type = 'Expense'), 0) AS expenses
                    FROM {SCHEMA}.finance_transactions
                    WHERE organization_id = :organization_id
                      AND hotel_id = :hotel_id
                      AND transaction_date BETWEEN :date_from AND :date_to
                    GROUP BY transaction_date
                    """,
                    {
                        "organization_id": organization_id,
                        "hotel_id": hotel_id,
                        "date_from": resolved_from,
                        "date_to": resolved_to,
                    },
                )
                for row in fin_days:
                    fin_by_day[row["date"]] = (
                        Decimal(row["income"]),
                        Decimal(row["expenses"]),
                    )
        except ProgrammingError as exc:
            if not _is_insufficient_privilege(exc):
                raise

        occupancy_trends = []
        for row in daily_bookings:
            day_date = row["date"]
            occ = int(row["occupied_rooms"])
            occ_rate = (
                round(occ / operational_rooms * 100, 1)
                if operational_rooms > 0
                else 0.0
            )
            fin_inc, fin_exp = fin_by_day.get(day_date, (Decimal(0), Decimal(0)))
            occupancy_trends.append(
                {
                    "date": day_date,
                    "occupancy_rate": occ_rate,
                    "occupied_rooms": occ,
                    # Finance transactions may already include room revenue; avoid double-counting.
                    "revenue": fin_inc if fin_inc > 0 else Decimal(row["room_revenue"]),
                    "expenses": fin_exp,
                }
            )

        revenue_today = fin_today if fin_today > 0 else Decimal(metrics["room_revenue_today"])
        revenue_this_month = (
            fin_month_income
            if fin_month_income > 0
            else Decimal(metrics["room_revenue_month"])
        )

        return {
            "hotel_id": hotel["id"],
            "hotel_name": hotel["name"],
            "as_of_date": today,
            "date_from": resolved_from,
            "date_to": resolved_to,
            "metrics": {
                "total_rooms": total_rooms,
                "available_rooms": int(metrics["available_rooms"]),
                "occupied_rooms": occupied_rooms,
                "reserved_rooms": int(metrics["reserved_rooms"]),
                "cleaning_rooms": int(metrics["cleaning_rooms"]),
                "maintenance_rooms": int(metrics["maintenance_rooms"]),
                "out_of_service_rooms": int(metrics["out_of_service_rooms"]),
                "operational_rooms": operational_rooms,
                "occupancy_rate": occupancy_rate,
                "arrivals_today": int(metrics["arrivals_today"]),
                "departures_today": int(metrics["departures_today"]),
                "in_house_guests": int(metrics["in_house_guests"]),
                "upcoming_reservations_count": int(metrics["upcoming_reservations_count"]),
                "revenue_today": revenue_today,
                "revenue_this_month": revenue_this_month,
                "expenses_this_month": fin_month_expenses,
                "outstanding_balances": max(Decimal(0), Decimal(metrics["outstanding_balances"])),
                "low_stock_count": low_stock_count,
            },
            "room_status": room_status,
            "upcoming_arrivals": upcoming_arrivals,
            "recent_reservations": recent_reservations,
            "recent_transactions": recent_transactions,
            "occupancy_trends": occupancy_trends,
            "booking_status_distribution": booking_status_distribution,
        }
