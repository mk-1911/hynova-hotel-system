import secrets
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings

SCHEMA = f'"{settings.DB_SCHEMA}"'

ACTIVE_RESERVATION_STATUSES = (
    "Pending",
    "Confirmed",
    "Checked_In",
)

UNAVAILABLE_ROOM_STATUSES = (
    "Maintenance",
    "Cleaning",
    "Out_of_Service",
)


class ReservationsRepository:

    @staticmethod
    def _one(db: Session, query: str, params: dict[str, Any]):
        result = db.execute(
            text(query),
            params,
        ).mappings().first()

        return dict(result) if result is not None else None

    @staticmethod
    def _many(db: Session, query: str, params: dict[str, Any]):
        results = db.execute(
            text(query),
            params,
        ).mappings().all()

        return [dict(row) for row in results]

    # ------------------------------------------------------------------
    # Validation and locking
    # ------------------------------------------------------------------

    @staticmethod
    def get_customer(
        db: Session,
        organization_id: UUID,
        customer_id: UUID,
    ):
        return ReservationsRepository._one(
            db,
            f"""
            SELECT id, organization_id, is_active
            FROM {SCHEMA}.customers
            WHERE id = :customer_id
              AND organization_id = :organization_id
            """,
            {
                "customer_id": customer_id,
                "organization_id": organization_id,
            },
        )

    @staticmethod
    def lock_room(
        db: Session,
        hotel_id: UUID,
        room_id: UUID,
    ):
        return ReservationsRepository._one(
            db,
            f"""
            SELECT
                r.id,
                r.hotel_id,
                r.room_type_id,
                r.room_number,
                r.status,
                rt.capacity,
                rt.is_active AS room_type_active
            FROM {SCHEMA}.rooms AS r
            JOIN {SCHEMA}.room_types AS rt
              ON rt.id = r.room_type_id
             AND rt.hotel_id = r.hotel_id
            WHERE r.id = :room_id
              AND r.hotel_id = :hotel_id
            FOR UPDATE OF r
            """,
            {
                "room_id": room_id,
                "hotel_id": hotel_id,
            },
        )

    @staticmethod
    def has_conflicting_reservation(
        db: Session,
        room_id: UUID,
        check_in,
        check_out,
        *,
        exclude_reservation_id: UUID | None = None,
    ) -> bool:
        return bool(
            db.execute(
                text(
                    f"""
                    SELECT EXISTS (
                        SELECT 1
                        FROM {SCHEMA}.reservation_rooms AS rr
                        JOIN {SCHEMA}.reservations AS r
                          ON r.id = rr.reservation_id
                         AND r.hotel_id = rr.hotel_id
                        WHERE rr.room_id = :room_id
                          AND r.status IN (
                              'Pending',
                              'Confirmed',
                              'Checked_In'
                          )
                          AND r.check_in < :check_out
                          AND r.check_out > :check_in
                          AND (
                              :exclude_reservation_id IS NULL
                              OR r.id <> :exclude_reservation_id
                          )
                    )
                    """
                ),
                {
                    "room_id": room_id,
                    "check_in": check_in,
                    "check_out": check_out,
                    "exclude_reservation_id": exclude_reservation_id,
                },
            ).scalar_one()
        )

    @staticmethod
    def validate_room_for_booking(
        db: Session,
        *,
        hotel_id: UUID,
        room_id: UUID,
        check_in,
        check_out,
        adults_count: int,
        children_count: int,
        exclude_reservation_id: UUID | None = None,
    ):
        """
        Lock and validate a room for the requested date range.

        Current occupancy does not automatically prevent future bookings.
        Reservation overlap is the authoritative availability check.
        """

        if check_in >= check_out:
            raise ValueError("Check-out must be after check-in.")
        if adults_count < 1 or children_count < 0:
            raise ValueError("At least one adult is required and child count cannot be negative.")

        room = ReservationsRepository.lock_room(
            db,
            hotel_id,
            room_id,
        )

        if room is None:
            raise ValueError(
                f"Room {room_id} does not belong to this hotel."
            )

        if not room["room_type_active"]:
            raise ValueError(
                f"Room {room['room_number']} has an inactive room type."
            )

        if adults_count + children_count > room["capacity"]:
            raise ValueError(
                f"Room {room['room_number']} exceeds its guest capacity."
            )

        if room["status"] in UNAVAILABLE_ROOM_STATUSES:
            raise ValueError(
                f"Room {room['room_number']} is not operationally available."
            )

        conflict = ReservationsRepository.has_conflicting_reservation(
            db,
            room_id,
            check_in,
            check_out,
            exclude_reservation_id=exclude_reservation_id,
        )

        if conflict:
            raise ValueError(
                f"Room {room['room_number']} is already reserved "
                "for some or all of these dates."
            )

        return room

    # ------------------------------------------------------------------
    # Availability
    # ------------------------------------------------------------------

    @staticmethod
    def get_availability(
        db: Session,
        hotel_id: UUID,
        check_in,
        check_out,
    ):
        if check_in >= check_out:
            raise ValueError("Check-out must be after check-in.")
        return ReservationsRepository._many(
            db,
            f"""
            SELECT
                r.id AS room_id,
                r.room_number,
                r.room_type_id,
                rt.name AS room_type_name,
                rt.capacity,
                rt.base_rate,
                r.status,
                (
                    r.status NOT IN (
                        'Maintenance',
                        'Cleaning',
                        'Out_of_Service'
                    )
                    AND NOT EXISTS (
                        SELECT 1
                        FROM {SCHEMA}.reservation_rooms AS rr
                        JOIN {SCHEMA}.reservations AS res
                          ON res.id = rr.reservation_id
                         AND res.hotel_id = rr.hotel_id
                        WHERE rr.room_id = r.id
                          AND res.status IN (
                              'Pending',
                              'Confirmed',
                              'Checked_In'
                          )
                          AND res.check_in < :check_out
                          AND res.check_out > :check_in
                    )
                ) AS is_available
            FROM {SCHEMA}.rooms AS r
            JOIN {SCHEMA}.room_types AS rt
              ON rt.id = r.room_type_id
             AND rt.hotel_id = r.hotel_id
            WHERE r.hotel_id = :hotel_id
              AND rt.is_active = TRUE
            ORDER BY r.floor_number, r.room_number
            """,
            {
                "hotel_id": hotel_id,
                "check_in": check_in,
                "check_out": check_out,
            },
        )

    # ------------------------------------------------------------------
    # Reservation creation
    # ------------------------------------------------------------------

    @staticmethod
    def generate_booking_number() -> str:
        return f"HMS-{secrets.token_hex(6).upper()}"

    @staticmethod
    def create_reservation(
        db: Session,
        *,
        organization_id: UUID,
        hotel_id: UUID,
        customer_id: UUID,
        created_by_id: UUID,
        check_in,
        check_out,
        rooms: list[dict[str, Any]],
    ):
        if check_in >= check_out:
            raise ValueError("Check-out must be after check-in.")
        room_ids = [room["room_id"] for room in rooms]
        if not room_ids or len(room_ids) != len(set(room_ids)):
            raise ValueError("A reservation must contain unique assigned rooms.")
        for room in sorted(rooms, key=lambda item: str(item["room_id"])):
            ReservationsRepository.validate_room_for_booking(
                db,
                hotel_id=hotel_id,
                room_id=room["room_id"],
                check_in=check_in,
                check_out=check_out,
                adults_count=room["adults_count"],
                children_count=room["children_count"],
            )

        booking_number = ReservationsRepository.generate_booking_number()

        reservation = ReservationsRepository._one(
            db,
            f"""
            INSERT INTO {SCHEMA}.reservations (
                organization_id,
                hotel_id,
                customer_id,
                booking_number,
                check_in,
                check_out,
                status,
                created_by_id
            )
            VALUES (
                :organization_id,
                :hotel_id,
                :customer_id,
                :booking_number,
                :check_in,
                :check_out,
                'Pending',
                :created_by_id
            )
            RETURNING *
            """,
            {
                "organization_id": organization_id,
                "hotel_id": hotel_id,
                "customer_id": customer_id,
                "booking_number": booking_number,
                "check_in": check_in,
                "check_out": check_out,
                "created_by_id": created_by_id,
            },
        )

        for room in rooms:
            db.execute(
                text(
                    f"""
                    INSERT INTO {SCHEMA}.reservation_rooms (
                        reservation_id,
                        room_id,
                        hotel_id,
                        nightly_rate,
                        adults_count,
                        children_count
                    )
                    VALUES (
                        :reservation_id,
                        :room_id,
                        :hotel_id,
                        :nightly_rate,
                        :adults_count,
                        :children_count
                    )
                    """
                ),
                {
                    "reservation_id": reservation["id"],
                    "room_id": room["room_id"],
                    "hotel_id": hotel_id,
                    "nightly_rate": room["nightly_rate"],
                    "adults_count": room["adults_count"],
                    "children_count": room["children_count"],
                },
            )

        return reservation

    # ------------------------------------------------------------------
    # Read operations
    # ------------------------------------------------------------------

    @staticmethod
    def list_reservations(
        db: Session,
        hotel_id: UUID,
        *,
        reservation_status: str | None,
        check_in_from,
        check_in_to,
        search: str | None = None,
        limit: int,
        offset: int,
    ):
        conditions = ["r.hotel_id = :hotel_id"]

        params: dict[str, Any] = {
            "hotel_id": hotel_id,
            "limit": limit,
            "offset": offset,
        }

        if reservation_status:
            conditions.append("r.status = :reservation_status")
            params["reservation_status"] = reservation_status

        if check_in_from:
            conditions.append("r.check_in >= :check_in_from")
            params["check_in_from"] = check_in_from

        if check_in_to:
            conditions.append("r.check_in <= :check_in_to")
            params["check_in_to"] = check_in_to

        if search:
            conditions.append(
                """
                (
                    r.booking_number ILIKE :search
                    OR c.full_name ILIKE :search
                    OR c.phone ILIKE :search
                )
                """
            )
            params["search"] = f"%{search}%"

        return ReservationsRepository._many(
            db,
            f"""
            SELECT
                r.*,
                c.full_name AS customer_name,
                c.phone AS customer_phone,
                (
                    SELECT COUNT(*)
                    FROM {SCHEMA}.reservation_rooms AS rr
                    WHERE rr.reservation_id = r.id
                      AND rr.hotel_id = r.hotel_id
                ) AS room_count,
                (
                    SELECT COALESCE(
                        SUM(rr.nightly_rate * GREATEST(1, r.check_out - r.check_in)),
                        0
                    )
                    FROM {SCHEMA}.reservation_rooms AS rr
                    WHERE rr.reservation_id = r.id
                      AND rr.hotel_id = r.hotel_id
                ) AS estimated_total
            FROM {SCHEMA}.reservations AS r
            JOIN {SCHEMA}.customers AS c
              ON c.id = r.customer_id
             AND c.organization_id = r.organization_id
            WHERE {" AND ".join(conditions)}
            ORDER BY r.check_in DESC, r.created_at DESC
            LIMIT :limit
            OFFSET :offset
            """,
            params,
        )

        # ------------------------------------------------------------------
    # Room Rack
    # ------------------------------------------------------------------

    @staticmethod
    def get_room_rack(
        db: Session,
        hotel_id: UUID,
        date_from,
        date_to,
    ):
        rooms = ReservationsRepository._many(
            db,
            f"""
            SELECT
                r.id,
                r.hotel_id,
                r.room_type_id,
                r.room_number,
                r.floor_number,
                r.status,
                rt.name AS room_type_name,
                rt.capacity AS room_capacity,
                rt.base_rate
            FROM {SCHEMA}.rooms AS r
            JOIN {SCHEMA}.room_types AS rt
              ON rt.id = r.room_type_id
             AND rt.hotel_id = r.hotel_id
            WHERE r.hotel_id = :hotel_id
            ORDER BY
                r.floor_number,
                r.room_number
            """,
            {
                "hotel_id": hotel_id,
            },
        )

        reservations = ReservationsRepository._many(
            db,
            f"""
            SELECT
                res.id,
                res.booking_number,
                res.customer_id,
                c.full_name AS customer_name,
                c.phone AS customer_phone,
                res.check_in,
                res.check_out,
                res.status,
                rr.room_id,
                room.room_number
            FROM {SCHEMA}.reservations AS res
            JOIN {SCHEMA}.reservation_rooms AS rr
              ON rr.reservation_id = res.id
             AND rr.hotel_id = res.hotel_id
            JOIN {SCHEMA}.rooms AS room
              ON room.id = rr.room_id
             AND room.hotel_id = rr.hotel_id
            JOIN {SCHEMA}.customers AS c
              ON c.id = res.customer_id
             AND c.organization_id = res.organization_id
            WHERE res.hotel_id = :hotel_id
              AND res.status IN (
                  'Pending',
                  'Confirmed',
                  'Checked_In'
              )
              AND res.check_in < :date_to
              AND res.check_out > :date_from
            ORDER BY
                room.floor_number,
                room.room_number,
                res.check_in,
                res.booking_number
            """,
            {
                "hotel_id": hotel_id,
                "date_from": date_from,
                "date_to": date_to,
            },
        )

        return {
            "rooms": rooms,
            "reservations": reservations,
        }

    @staticmethod
    def get_reservation(
        db: Session,
        hotel_id: UUID,
        reservation_id: UUID,
        *,
        lock: bool = False,
    ):
        suffix = "FOR UPDATE OF res" if lock else ""

        return ReservationsRepository._one(
            db,
            f"""
            SELECT
                res.*,
                c.full_name AS customer_name,
                c.phone AS customer_phone,
                c.email AS customer_email
            FROM {SCHEMA}.reservations AS res
            JOIN {SCHEMA}.customers AS c
              ON c.id = res.customer_id
             AND c.organization_id = res.organization_id
            WHERE res.id = :reservation_id
              AND res.hotel_id = :hotel_id
            {suffix}
            """,
            {
                "reservation_id": reservation_id,
                "hotel_id": hotel_id,
            },
        )

    @staticmethod
    def get_reservation_rooms(
        db: Session,
        hotel_id: UUID,
        reservation_id: UUID,
        *,
        lock: bool = False,
    ):
        suffix = "FOR UPDATE OF r" if lock else ""

        return ReservationsRepository._many(
            db,
            f"""
            SELECT
                rr.id,
                rr.reservation_id,
                rr.room_id,
                rr.hotel_id,
                rr.nightly_rate,
                rr.adults_count,
                rr.children_count,
                rr.created_at,
                r.room_number,
                r.status AS room_status,
                rt.name AS room_type_name
            FROM {SCHEMA}.reservation_rooms AS rr
            JOIN {SCHEMA}.rooms AS r
              ON r.id = rr.room_id
             AND r.hotel_id = rr.hotel_id
            JOIN {SCHEMA}.room_types AS rt
              ON rt.id = r.room_type_id
             AND rt.hotel_id = r.hotel_id
            WHERE rr.reservation_id = :reservation_id
              AND rr.hotel_id = :hotel_id
            ORDER BY r.room_number
            {suffix}
            """,
            {
                "reservation_id": reservation_id,
                "hotel_id": hotel_id,
            },
        )

    # ------------------------------------------------------------------
    # Reservation updates
    # ------------------------------------------------------------------

    @staticmethod
    def update_dates(
        db: Session,
        hotel_id: UUID,
        reservation_id: UUID,
        check_in,
        check_out,
    ):
        if check_in >= check_out:
            raise ValueError("Check-out must be after check-in.")
        reservation = ReservationsRepository._one(
            db,
            f"""
            SELECT id, status FROM {SCHEMA}.reservations
            WHERE id = :reservation_id AND hotel_id = :hotel_id
            FOR UPDATE
            """,
            {"reservation_id": reservation_id, "hotel_id": hotel_id},
        )
        if reservation is None:
            return None
        if reservation["status"] not in {"Pending", "Confirmed"}:
            raise ValueError("Only pending or confirmed reservations can have their dates changed.")
        rooms = ReservationsRepository._many(
            db,
            f"""
            SELECT room_id, adults_count, children_count
            FROM {SCHEMA}.reservation_rooms
            WHERE reservation_id = :reservation_id AND hotel_id = :hotel_id
            ORDER BY room_id
            """,
            {"reservation_id": reservation_id, "hotel_id": hotel_id},
        )
        if not rooms:
            raise ValueError("Reservation has no assigned rooms.")
        for room in sorted(rooms, key=lambda item: str(item["room_id"])):
            ReservationsRepository.validate_room_for_booking(
                db, hotel_id=hotel_id, room_id=room["room_id"],
                check_in=check_in, check_out=check_out,
                adults_count=room["adults_count"], children_count=room["children_count"],
                exclude_reservation_id=reservation_id,
            )
        return ReservationsRepository._one(
            db,
            f"""
            UPDATE {SCHEMA}.reservations
            SET check_in = :check_in, check_out = :check_out, updated_at = NOW()
            WHERE id = :reservation_id AND hotel_id = :hotel_id
            RETURNING *
            """,
            {"reservation_id": reservation_id, "hotel_id": hotel_id,
             "check_in": check_in, "check_out": check_out},
        )

    @staticmethod
    def cancel_reservation(
        db: Session,
        hotel_id: UUID,
        reservation_id: UUID,
        reason: str | None,
    ):
        return ReservationsRepository._one(
            db,
            f"""
            UPDATE {SCHEMA}.reservations
            SET
                status = 'Cancelled',
                cancelled_at = NOW(),
                cancellation_reason = :reason,
                updated_at = NOW()
            WHERE id = :reservation_id
              AND hotel_id = :hotel_id
            RETURNING *
            """,
            {
                "reservation_id": reservation_id,
                "hotel_id": hotel_id,
                "reason": reason,
            },
        )

    # ------------------------------------------------------------------
    # Check-in / Check-out
    # ------------------------------------------------------------------

    @staticmethod
    def set_reservation_status(
        db: Session,
        hotel_id: UUID,
        reservation_id: UUID,
        new_status: str,
    ):
        allowed_transitions = {
            "Pending": {"Confirmed", "Cancelled", "No_Show"},
            "Confirmed": {"Checked_In", "Cancelled", "No_Show"},
            "Checked_In": {"Checked_Out"},
            "Checked_Out": set(),
            "Cancelled": set(),
            "No_Show": set(),
        }
        current = ReservationsRepository._one(
            db,
            f"""SELECT id, status FROM {SCHEMA}.reservations
                WHERE id = :reservation_id AND hotel_id = :hotel_id FOR UPDATE""",
            {"reservation_id": reservation_id, "hotel_id": hotel_id},
        )
        if current is None:
            return None
        if new_status not in allowed_transitions.get(current["status"], set()):
            raise ValueError(f"Invalid reservation status transition: {current['status']} -> {new_status}.")

        timestamp_column = {
            "Checked_In": "actual_check_in_at",
            "Checked_Out": "actual_check_out_at",
        }.get(new_status)
        timestamp_update = f"{timestamp_column} = NOW()," if timestamp_column else ""
        return ReservationsRepository._one(
            db,
            f"""UPDATE {SCHEMA}.reservations
                SET status = :new_status, {timestamp_update} updated_at = NOW()
                WHERE id = :reservation_id AND hotel_id = :hotel_id
                RETURNING *""",
            {"reservation_id": reservation_id, "hotel_id": hotel_id, "new_status": new_status},
        )

    @staticmethod
    def update_room_status(
        db: Session,
        hotel_id: UUID,
        room_id: UUID,
        new_status: str,
    ):
        allowed_statuses = {
            "Available", "Occupied", "Reserved", "Maintenance", "Cleaning", "Out_of_Service",
        }
        if new_status not in allowed_statuses:
            raise ValueError("Invalid room status.")
        room = ReservationsRepository._one(
            db,
            f"""SELECT id, status FROM {SCHEMA}.rooms
                WHERE id = :room_id AND hotel_id = :hotel_id FOR UPDATE""",
            {"room_id": room_id, "hotel_id": hotel_id},
        )
        if room is None:
            return None
        checked_in = bool(db.execute(text(f"""
            SELECT EXISTS (
                SELECT 1 FROM {SCHEMA}.reservation_rooms rr
                JOIN {SCHEMA}.reservations r
                  ON r.id = rr.reservation_id AND r.hotel_id = rr.hotel_id
                WHERE rr.room_id = :room_id AND rr.hotel_id = :hotel_id
                  AND r.status = 'Checked_In'
            )
        """), {"room_id": room_id, "hotel_id": hotel_id}).scalar_one())
        if new_status == "Available" and checked_in:
            raise ValueError("A room assigned to an in-house guest cannot be marked available.")
        if new_status == "Occupied" and not checked_in:
            raise ValueError("A room can only be marked occupied by checking in a reservation.")
        return ReservationsRepository._one(
            db,
            f"""UPDATE {SCHEMA}.rooms
                SET status = :new_status, updated_at = NOW()
                WHERE id = :room_id AND hotel_id = :hotel_id
                RETURNING id, hotel_id, room_type_id, room_number, floor_number, status, created_at, updated_at""",
            {"room_id": room_id, "hotel_id": hotel_id, "new_status": new_status},
        )

