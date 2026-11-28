from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.passwords import hash_password
from app.db.rls import set_rls_context
from app.db.session import get_db
from app.schemas.registration import RegistrationRequest

router = APIRouter(
    prefix="/auth",
    tags=["Registration"],
)

SCHEMA = settings.DB_SCHEMA

if not SCHEMA.replace("_", "").isalnum():
    raise RuntimeError("Invalid database schema configuration.")


OWNER_PERMISSIONS = (
    "dashboard.view",

    "reservations.view",
    "reservations.create",
    "reservations.update",
    "reservations.cancel",
    "reservations.check_in",
    "reservations.check_out",

    "guests.view",
    "guests.create",
    "guests.update",

    "rooms.view",
    "rooms.manage",

    "inventory.view",
    "inventory.manage",

    "accounting.view",
    "accounting.manage",

    "billing.view",
    "billing.manage",
    "payments.record",

    "reports.view",
    "reports.export",

    "settings.view",
    "settings.manage",

    "users.view",
    "users.manage",

    "roles.view",
    "roles.manage",

    "memberships.manage",
    "security.manage",
    "audit.view",

    "tours.view",
    "tours.manage",
)

MANAGER_PERMISSIONS = (
    "dashboard.view",
    "reservations.view", "reservations.create", "reservations.update",
    "reservations.cancel", "reservations.check_in", "reservations.check_out",
    "guests.view", "guests.create", "guests.update",
    "rooms.view", "rooms.manage",
    "inventory.view", "inventory.manage",
    "accounting.view", "accounting.manage",
    "billing.view", "billing.manage", "payments.record",
    "reports.view", "reports.export",
    "settings.view", "settings.manage", "roles.view", "users.view",
    "tours.view", "tours.manage",
)

RECEPTIONIST_PERMISSIONS = (
    "dashboard.view",
    "reservations.view", "reservations.create", "reservations.update",
    "reservations.cancel", "reservations.check_in", "reservations.check_out",
    "guests.view", "guests.create", "guests.update",
    "rooms.view",
)



def _execute(db: Session, query: str, params: dict):
    return db.execute(
        text(query.format(schema=SCHEMA)),
        params,
    )


def _check_existing_account(
    db: Session,
    *,
    username: str,
    email: str,
) -> None:
    result = _execute(
        db,
        """
        SELECT
            EXISTS (
                SELECT 1
                FROM {schema}.users
                WHERE LOWER(username) = :username
            ) AS username_exists,

            EXISTS (
                SELECT 1
                FROM {schema}.users
                WHERE LOWER(email) = :email
            ) AS email_exists
        """,
        {
            "username": username,
            "email": email,
        },
    ).mappings().one()

    if result["username_exists"]:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This username is already registered.",
        )

    if result["email_exists"]:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email address is already registered.",
        )


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
)
def register(
    payload: RegistrationRequest,
    db: Annotated[Session, Depends(get_db)],
):
    username = payload.username.strip().lower()
    email = str(payload.email).strip().lower()

    # Public registration always creates a NEW organization.
    # No organization ID, role ID, or branch ID is accepted
    # from the client.
    try:
        _check_existing_account(
            db,
            username=username,
            email=email,
        )

        organization_id = uuid4()
        branch_id = uuid4()
        hotel_id = uuid4()
        user_id = uuid4()
        role_id = uuid4()
        manager_role_id = uuid4()
        receptionist_role_id = uuid4()
        membership_id = uuid4()

        password_hash = hash_password(payload.password)

        # Public registration creates the very first tenant records, so a
        # signed tenant context must be established before any tenant write.
        # Without it, the organizations RLS policy rejects the bootstrap insert.
        set_rls_context(
            db,
            user_id=user_id,
            organization_id=organization_id,
            branch_id=branch_id,
        )

        # 1. Organization
        _execute(
            db,
            """
            INSERT INTO {schema}.organizations (
                id,
                name,
                email,
                phone,
                is_active
            )
            VALUES (
                :id,
                :name,
                :email,
                :phone,
                TRUE
            )
            """,
            {
                "id": organization_id,
                "name": payload.organization_name.strip(),
                "email": email,
                "phone": payload.organization_phone.strip(),
            },
        )

        # 2. First branch
        _execute(
            db,
            """
            INSERT INTO {schema}.branches (
                id,
                organization_id,
                name,
                is_active
            )
            VALUES (
                :id,
                :organization_id,
                :name,
                TRUE
            )
            """,
            {
                "id": branch_id,
                "organization_id": organization_id,
                "name": payload.branch_name.strip(),
            },
        )

        # 3. First hotel
        _execute(
            db,
            """
            INSERT INTO {schema}.hotels (
                id,
                organization_id,
                branch_id,
                name,
                is_active
            )
            VALUES (
                :id,
                :organization_id,
                :branch_id,
                :name,
                TRUE
            )
            """,
            {
                "id": hotel_id,
                "organization_id": organization_id,
                "branch_id": branch_id,
                "name": payload.hotel_name.strip(),
            },
        )

        # 4. Administrator user
        _execute(
            db,
            """
            INSERT INTO {schema}.users (
                id,
                username,
                password_hash,
                email,
                first_name,
                last_name,
                is_active
            )
            VALUES (
                :id,
                :username,
                :password_hash,
                :email,
                :first_name,
                :last_name,
                TRUE
            )
            """,
            {
                "id": user_id,
                "username": username,
                "password_hash": password_hash,
                "email": email,
                "first_name": payload.first_name.strip(),
                "last_name": payload.last_name.strip(),
            },
        )

        # 5. Owner role belonging to this organization
        _execute(
            db,
            """
            INSERT INTO {schema}.roles (
                id,
                organization_id,
                role_code,
                name,
                description,
                is_system
            )
            VALUES (
                :id,
                :organization_id,
                'owner',
                'Owner',
                'Organization owner with full administrative access.',
                FALSE
            )
            """,
            {
                "id": role_id,
                "organization_id": organization_id,
            },
        )

        # 6. Owner permissions
        for permission in OWNER_PERMISSIONS:
            _execute(
                db,
                """
                INSERT INTO {schema}.role_permissions (
                    organization_id,
                    role_id,
                    permission_code
                )
                VALUES (
                    :organization_id,
                    :role_id,
                    :permission_code
                )
                """,
                {
                    "organization_id": organization_id,
                    "role_id": role_id,
                    "permission_code": permission,
                },
            )

        # 7. Create the standard operational roles for this organization.
        for operational_role_id, role_code, role_name, description, permissions in (
            (manager_role_id, "manager", "Manager", "Hotel manager with operational and business-module access.", MANAGER_PERMISSIONS),
            (receptionist_role_id, "receptionist", "Receptionist", "Front-desk access with configurable additional module permissions.", RECEPTIONIST_PERMISSIONS),
        ):
            _execute(
                db,
                """
                INSERT INTO {schema}.roles (
                    id, organization_id, role_code, name, description, is_system
                ) VALUES (
                    :id, :organization_id, :role_code, :name, :description, FALSE
                )
                """,
                {
                    "id": operational_role_id,
                    "organization_id": organization_id,
                    "role_code": role_code,
                    "name": role_name,
                    "description": description,
                },
            )
            for permission in permissions:
                _execute(
                    db,
                    """
                    INSERT INTO {schema}.role_permissions (
                        organization_id, role_id, permission_code
                    ) VALUES (
                        :organization_id, :role_id, :permission_code
                    )
                    """,
                    {
                        "organization_id": organization_id,
                        "role_id": operational_role_id,
                        "permission_code": permission,
                    },
                )

        # 8. Connect administrator to organization and branch
        _execute(
            db,
            """
            INSERT INTO {schema}.memberships (
                id,
                organization_id,
                user_id,
                branch_id,
                role_id,
                is_active
            )
            VALUES (
                :id,
                :organization_id,
                :user_id,
                :branch_id,
                :role_id,
                TRUE
            )
            """,
            {
                "id": membership_id,
                "organization_id": organization_id,
                "user_id": user_id,
                "branch_id": branch_id,
                "role_id": role_id,
            },
        )

        # Everything succeeds or nothing is created.
        db.commit()

        return {
            "message": "Your organization has been registered successfully.",
            "organization_id": str(organization_id),
            "branch_id": str(branch_id),
            "hotel_id": str(hotel_id),
            "user_id": str(user_id),
            "username": username,
            "email": email,
        }

    except HTTPException:
        db.rollback()
        raise

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "An account with these details already exists, "
                "or a registration constraint was violated."
            ),
        )

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Registration could not be completed.",
        )

    except Exception:
        db.rollback()
        raise
