from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings

SCHEMA = f'"{settings.DB_SCHEMA}"'


class HotelOperationsRepository:

    # -----------------------------------------------------------------------
    # Shared helpers
    # -----------------------------------------------------------------------

    @staticmethod
    def _one(db: Session, query: str, params: dict[str, Any]):
        result = db.execute(text(query), params).mappings().first()
        return dict(result) if result is not None else None

    @staticmethod
    def _many(db: Session, query: str, params: dict[str, Any]):
        results = db.execute(text(query), params).mappings().all()
        return [dict(row) for row in results]

    # -----------------------------------------------------------------------
    # Customers
    # -----------------------------------------------------------------------

    @staticmethod
    def list_customers(
        db: Session,
        organization_id: UUID,
        *,
        search: str | None,
        active_only: bool,
        limit: int,
        offset: int,
    ):
        conditions = ["c.organization_id = :organization_id"]

        params: dict[str, Any] = {
            "organization_id": organization_id,
            "limit": limit,
            "offset": offset,
        }

        if active_only:
            conditions.append("c.is_active = TRUE")

        if search:
            conditions.append(
                """
                (
                    c.full_name ILIKE :search
                    OR c.email ILIKE :search
                    OR c.phone ILIKE :search
                    OR c.passport_number ILIKE :search
                )
                """
            )
            params["search"] = f"%{search}%"

        where_clause = " AND ".join(conditions)

        return HotelOperationsRepository._many(
            db,
            f"""
            SELECT
                c.id,
                c.organization_id,
                c.full_name,
                c.email,
                c.phone,
                c.nationality,
                c.passport_number,
                c.is_active,
                c.created_at,
                c.updated_at,
                (
                    SELECT COUNT(*)::INTEGER
                    FROM {SCHEMA}.reservations AS r
                    WHERE r.customer_id = c.id
                      AND r.organization_id = c.organization_id
                      AND r.status NOT IN ('Cancelled', 'No_Show')
                ) AS stays,
                (
                    SELECT MAX(r.check_out)
                    FROM {SCHEMA}.reservations AS r
                    WHERE r.customer_id = c.id
                      AND r.organization_id = c.organization_id
                      AND r.status NOT IN ('Cancelled', 'No_Show')
                ) AS last_stay,
                (
                    SELECT COALESCE(SUM(rr.nightly_rate * GREATEST(1, r.check_out - r.check_in)), 0)
                    FROM {SCHEMA}.reservations AS r
                    JOIN {SCHEMA}.reservation_rooms AS rr
                      ON rr.reservation_id = r.id AND rr.hotel_id = r.hotel_id
                    WHERE r.customer_id = c.id
                      AND r.organization_id = c.organization_id
                      AND r.status NOT IN ('Cancelled', 'No_Show')
                ) AS lifetime_spend
            FROM {SCHEMA}.customers AS c
            WHERE {where_clause}
            ORDER BY c.created_at DESC, c.id
            LIMIT :limit
            OFFSET :offset
            """,
            params,
        )

    @staticmethod
    def get_customer(
        db: Session,
        organization_id: UUID,
        customer_id: UUID,
    ):
        return HotelOperationsRepository._one(
            db,
            f"""
            SELECT
                id,
                organization_id,
                full_name,
                email,
                phone,
                nationality,
                passport_number,
                is_active,
                created_at,
                updated_at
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
    def create_customer(
        db: Session,
        organization_id: UUID,
        data: dict[str, Any],
    ):
        return HotelOperationsRepository._one(
            db,
            f"""
            INSERT INTO {SCHEMA}.customers (
                organization_id,
                full_name,
                email,
                phone,
                nationality,
                passport_number
            )
            VALUES (
                :organization_id,
                :full_name,
                :email,
                :phone,
                :nationality,
                :passport_number
            )
            RETURNING
                id,
                organization_id,
                full_name,
                email,
                phone,
                nationality,
                passport_number,
                is_active,
                created_at,
                updated_at
            """,
            {
                "organization_id": organization_id,
                **data,
            },
        )


    @staticmethod
    def find_customer_duplicates(
        db: Session,
        organization_id: UUID,
        *,
        email: str | None,
        passport_number: str | None,
        phone: str | None,
    ):
        conditions = [
            "organization_id = :organization_id",
            "is_active = TRUE",
        ]

        params: dict[str, Any] = {
            "organization_id": organization_id,
        }

        if email:
            conditions.append("LOWER(BTRIM(email)) = :email")
            params["email"] = email.lower().strip()

        if passport_number:
            conditions.append(
                "LOWER(BTRIM(passport_number)) = :passport_number"
            )
            params["passport_number"] = passport_number.lower().strip()

        normalized_phone = "".join(char for char in (phone or "") if char.isdigit())
        if normalized_phone:
            conditions.append(
                "REGEXP_REPLACE(phone, '[^0-9]', '', 'g') = :phone_digits"
            )
            params["phone_digits"] = normalized_phone

        if len(conditions) == 2:
            return []

        customers = HotelOperationsRepository._many(
            db,
            f"""
            SELECT
                id,
                organization_id,
                full_name,
                email,
                phone,
                nationality,
                passport_number,
                is_active,
                created_at,
                updated_at
            FROM {SCHEMA}.customers
            WHERE {" AND ".join(conditions)}
            ORDER BY created_at DESC, id
            """,
            params,
        )

        matches = []

        for customer in customers:
            reasons = []

            if (
                passport_number
                and (customer["passport_number"] or "").strip().lower()
                == passport_number.lower().strip()
            ):
                reasons.append("passport")

            if (
                email
                and (customer["email"] or "").strip().lower()
                == email.lower().strip()
            ):
                reasons.append("email")

            if phone:
                existing_phone = "".join(
                    char
                    for char in (customer["phone"] or "")
                    if char.isdigit()
                )
                submitted_phone = normalized_phone

                if existing_phone and submitted_phone and existing_phone == submitted_phone:
                    reasons.append("phone")

            if reasons:
                matches.append({
                    "customer": customer,
                    "reasons": reasons,
                    "passport_match": "passport" in reasons,
                })

        matches.sort(
            key=lambda match: (
                not match["passport_match"],
                -len(match["reasons"]),
            )
        )

        return matches    

    @staticmethod
    def update_customer(
        db: Session,
        organization_id: UUID,
        customer_id: UUID,
        data: dict[str, Any],
    ):
        allowed = {
            "full_name",
            "email",
            "phone",
            "nationality",
            "passport_number",
            "is_active",
        }

        updates = {
            key: value
            for key, value in data.items()
            if key in allowed
        }

        if not updates:
            return HotelOperationsRepository.get_customer(
                db,
                organization_id,
                customer_id,
            )

        assignments = ", ".join(
            f"{column} = :{column}"
            for column in updates
        )

        return HotelOperationsRepository._one(
            db,
            f"""
            UPDATE {SCHEMA}.customers
            SET
                {assignments},
                updated_at = NOW()
            WHERE id = :customer_id
              AND organization_id = :organization_id
            RETURNING
                id,
                organization_id,
                full_name,
                email,
                phone,
                nationality,
                passport_number,
                is_active,
                created_at,
                updated_at
            """,
            {
                **updates,
                "customer_id": customer_id,
                "organization_id": organization_id,
            },
        )

    # -----------------------------------------------------------------------
    # Hotels
    # -----------------------------------------------------------------------

    @staticmethod
    def list_hotels(
        db: Session,
        organization_id: UUID,
        *,
        branch_id: UUID | None = None,
        active_only: bool,
    ):
        conditions = ["organization_id = :organization_id"]
        params: dict[str, Any] = {"organization_id": organization_id}

        if branch_id is not None:
            conditions.append("branch_id = :branch_id")
            params["branch_id"] = branch_id

        if active_only:
            conditions.append("is_active = TRUE")

        return HotelOperationsRepository._many(
            db,
            f"""
            SELECT
                id,
                organization_id,
                branch_id,
                name,
                address,
                star_rating,
                is_active,
                created_at,
                updated_at
            FROM {SCHEMA}.hotels
            WHERE {" AND ".join(conditions)}
            ORDER BY name, id
            """,
            params,
        )

    # -----------------------------------------------------------------------
    # Room Types
    # -----------------------------------------------------------------------

    @staticmethod
    def get_hotel(
        db: Session,
        hotel_id: UUID,
        *,
        organization_id: UUID | None = None,
        branch_id: UUID | None = None,
    ):
        conditions = ["id = :hotel_id", "is_active = TRUE"]
        params: dict[str, Any] = {"hotel_id": hotel_id}

        if organization_id is not None:
            conditions.append("organization_id = :organization_id")
            params["organization_id"] = organization_id

        if branch_id is not None:
            conditions.append("branch_id = :branch_id")
            params["branch_id"] = branch_id

        return HotelOperationsRepository._one(
            db,
            f"""
            SELECT id, organization_id, branch_id, name, address, star_rating, is_active
            FROM {SCHEMA}.hotels
            WHERE {" AND ".join(conditions)}
            """,
            params,
        )

    @staticmethod
    def list_customer_reservations(
        db: Session,
        organization_id: UUID,
        customer_id: UUID,
        *,
        branch_id: UUID | None = None,
    ):
        conditions = [
            "r.organization_id = :organization_id",
            "r.customer_id = :customer_id",
        ]
        params: dict[str, Any] = {
            "organization_id": organization_id,
            "customer_id": customer_id,
        }

        if branch_id is not None:
            conditions.append("h.branch_id = :branch_id")
            params["branch_id"] = branch_id

        return HotelOperationsRepository._many(
            db,
            f"""
            SELECT
                r.id,
                r.hotel_id,
                h.name AS hotel_name,
                r.booking_number,
                r.booking_date,
                r.check_in,
                r.check_out,
                r.status,
                COUNT(rr.id)::INTEGER AS room_count,
                COALESCE(
                    SUM(rr.nightly_rate * GREATEST(1, r.check_out - r.check_in)),
                    0
                ) AS estimated_total
            FROM {SCHEMA}.reservations AS r
            JOIN {SCHEMA}.hotels AS h
              ON h.id = r.hotel_id
             AND h.organization_id = r.organization_id
            LEFT JOIN {SCHEMA}.reservation_rooms AS rr
              ON rr.reservation_id = r.id
             AND rr.hotel_id = r.hotel_id
            WHERE {" AND ".join(conditions)}
            GROUP BY r.id, h.name
            ORDER BY r.check_in DESC, r.created_at DESC
            LIMIT 50
            """,
            params,
        )

    @staticmethod
    def list_room_types(
        db: Session,
        hotel_id: UUID,
        *,
        active_only: bool,
    ):
        active_condition = "AND is_active = TRUE" if active_only else ""

        return HotelOperationsRepository._many(
            db,
            f"""
            SELECT
                id,
                hotel_id,
                name,
                capacity,
                base_rate,
                description,
                is_active,
                created_at,
                updated_at
            FROM {SCHEMA}.room_types
            WHERE hotel_id = :hotel_id
              {active_condition}
            ORDER BY name, id
            """,
            {"hotel_id": hotel_id},
        )

    @staticmethod
    def get_room_type(
        db: Session,
        hotel_id: UUID,
        room_type_id: UUID,
    ):
        return HotelOperationsRepository._one(
            db,
            f"""
            SELECT
                id,
                hotel_id,
                name,
                capacity,
                base_rate,
                description,
                is_active,
                created_at,
                updated_at
            FROM {SCHEMA}.room_types
            WHERE id = :room_type_id
              AND hotel_id = :hotel_id
            """,
            {
                "room_type_id": room_type_id,
                "hotel_id": hotel_id,
            },
        )

    @staticmethod
    def create_room_type(
        db: Session,
        data: dict[str, Any],
    ):
        return HotelOperationsRepository._one(
            db,
            f"""
            INSERT INTO {SCHEMA}.room_types (
                hotel_id,
                name,
                capacity,
                base_rate,
                description
            )
            VALUES (
                :hotel_id,
                :name,
                :capacity,
                :base_rate,
                :description
            )
            RETURNING
                id,
                hotel_id,
                name,
                capacity,
                base_rate,
                description,
                is_active,
                created_at,
                updated_at
            """,
            data,
        )

    @staticmethod
    def update_room_type(
        db: Session,
        hotel_id: UUID,
        room_type_id: UUID,
        data: dict[str, Any],
    ):
        allowed = {
            "name",
            "capacity",
            "base_rate",
            "description",
            "is_active",
        }

        updates = {
            key: value
            for key, value in data.items()
            if key in allowed
        }

        if not updates:
            return HotelOperationsRepository.get_room_type(
                db,
                hotel_id,
                room_type_id,
            )

        assignments = ", ".join(
            f"{column} = :{column}"
            for column in updates
        )

        return HotelOperationsRepository._one(
            db,
            f"""
            UPDATE {SCHEMA}.room_types
            SET
                {assignments},
                updated_at = NOW()
            WHERE id = :room_type_id
              AND hotel_id = :hotel_id
            RETURNING
                id,
                hotel_id,
                name,
                capacity,
                base_rate,
                description,
                is_active,
                created_at,
                updated_at
            """,
            {
                **updates,
                "room_type_id": room_type_id,
                "hotel_id": hotel_id,
            },
        )

    # -----------------------------------------------------------------------
    # Rooms
    # -----------------------------------------------------------------------

    @staticmethod
    def list_rooms(
        db: Session,
        hotel_id: UUID,
        *,
        status_filter: str | None,
        room_type_id: UUID | None,
    ):
        conditions = ["r.hotel_id = :hotel_id"]

        params: dict[str, Any] = {
            "hotel_id": hotel_id,
        }

        if status_filter:
            conditions.append("r.status = :status")
            params["status"] = status_filter

        if room_type_id:
            conditions.append("r.room_type_id = :room_type_id")
            params["room_type_id"] = room_type_id

        return HotelOperationsRepository._many(
            db,
            f"""
            SELECT
                r.id,
                r.hotel_id,
                r.room_type_id,
                r.room_number,
                r.floor_number,
                r.status,
                r.created_at,
                r.updated_at,
                rt.name AS room_type_name,
                rt.capacity AS room_capacity,
                rt.base_rate
            FROM {SCHEMA}.rooms AS r
            JOIN {SCHEMA}.room_types AS rt
              ON rt.id = r.room_type_id
             AND rt.hotel_id = r.hotel_id
            WHERE {" AND ".join(conditions)}
            ORDER BY r.floor_number, r.room_number
            """,
            params,
        )

    @staticmethod
    def get_room(
        db: Session,
        hotel_id: UUID,
        room_id: UUID,
    ):
        return HotelOperationsRepository._one(
            db,
            f"""
            SELECT
                id,
                hotel_id,
                room_type_id,
                room_number,
                floor_number,
                status,
                created_at,
                updated_at
            FROM {SCHEMA}.rooms
            WHERE id = :room_id
              AND hotel_id = :hotel_id
            """,
            {
                "room_id": room_id,
                "hotel_id": hotel_id,
            },
        )

    @staticmethod
    def create_room(
        db: Session,
        data: dict[str, Any],
    ):
        return HotelOperationsRepository._one(
            db,
            f"""
            INSERT INTO {SCHEMA}.rooms (
                hotel_id,
                room_type_id,
                room_number,
                floor_number
            )
            VALUES (
                :hotel_id,
                :room_type_id,
                :room_number,
                :floor_number
            )
            RETURNING
                id,
                hotel_id,
                room_type_id,
                room_number,
                floor_number,
                status,
                created_at,
                updated_at
            """,
            data,
        )

    @staticmethod
    def update_room(
        db: Session,
        hotel_id: UUID,
        room_id: UUID,
        data: dict[str, Any],
    ):
        allowed = {
            "room_type_id",
            "room_number",
            "floor_number",
            "status",
        }

        updates = {
            key: value
            for key, value in data.items()
            if key in allowed
        }

        if not updates:
            return HotelOperationsRepository.get_room(
                db,
                hotel_id,
                room_id,
            )

        assignments = ", ".join(
            f"{column} = :{column}"
            for column in updates
        )

        return HotelOperationsRepository._one(
            db,
            f"""
            UPDATE {SCHEMA}.rooms
            SET
                {assignments},
                updated_at = NOW()
            WHERE id = :room_id
              AND hotel_id = :hotel_id
            RETURNING
                id,
                hotel_id,
                room_type_id,
                room_number,
                floor_number,
                status,
                created_at,
                updated_at
            """,
            {
                **updates,
                "room_id": room_id,
                "hotel_id": hotel_id,
            },
        )
