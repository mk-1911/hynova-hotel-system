from getpass import getpass

from argon2 import PasswordHasher
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.db.session import engine

PASSWORD_HASHER = PasswordHasher()

ROLES = {
    "owner": "Owner",
    "organization_admin": "Organization Admin",
    "branch_manager": "Branch Manager",
    "receptionist": "Receptionist",
    "accountant": "Accountant",
    "inventory_manager": "Inventory Manager",
}

ROLE_PERMISSIONS = {
    "branch_manager": {
        "dashboard.view",
        "guests.view",
        "guests.create",
        "guests.update",
        "reservations.view",
        "reservations.create",
        "reservations.update",
        "reservations.cancel",
        "reservations.check_in",
        "reservations.check_out",
        "rooms.view",
        "rooms.manage",
        "billing.view",
        "payments.record",
        "tours.view",
        "tours.manage",
        "users.view",
        "reports.view",
    },
    "receptionist": {
        "dashboard.view",
        "guests.view",
        "guests.create",
        "guests.update",
        "reservations.view",
        "reservations.create",
        "reservations.update",
        "reservations.cancel",
        "reservations.check_in",
        "reservations.check_out",
        "rooms.view",
        "billing.view",
        "payments.record",
        "tours.view",
    },
    "accountant": {
        "dashboard.view",
        "guests.view",
        "reservations.view",
        "billing.view",
        "billing.manage",
        "payments.record",
        "accounting.view",
        "accounting.manage",
        "reports.view",
        "reports.export",
    },
    "inventory_manager": {
        "dashboard.view",
        "inventory.view",
        "inventory.manage",
        "reports.view",
        "reports.export",
    },
}


def prompt_required(label: str, max_length: int) -> str:
    while True:
        value = input(f"{label}: ").strip()

        if not value:
            print("This field is required.")
            continue

        if len(value) > max_length:
            print(f"Maximum length is {max_length} characters.")
            continue

        return value


def prompt_email(label: str, max_length: int) -> str:
    while True:
        value = prompt_required(label, max_length).lower()

        if "@" not in value or value.startswith("@") or value.endswith("@"):
            print("Enter a valid email address.")
            continue

        return value


def prompt_optional(label: str, max_length: int) -> str | None:
    value = input(f"{label} (optional): ").strip()

    if len(value) > max_length:
        raise ValueError(f"{label} exceeds {max_length} characters.")

    return value or None


def collect_setup_details() -> dict[str, str | None]:
    print("\n=== Organization ===")
    organization_name = prompt_required("Organization name", 255)
    organization_email = prompt_email("Organization email", 100)
    organization_phone = prompt_required("Organization phone", 30)
    organization_address = prompt_optional("Organization address", 10000)

    print("\n=== First Branch ===")
    branch_name = prompt_required("Branch name", 255)
    branch_address = prompt_optional("Branch address", 10000)
    branch_phone = prompt_optional("Branch phone", 30)

    print("\n=== First Hotel ===")
    hotel_name = prompt_required("Hotel name", 255)
    hotel_address = prompt_optional("Hotel address", 10000)

    print("\n=== Initial Owner Account ===")
    username = prompt_required("Owner username", 100).lower()
    owner_email = prompt_email("Owner email", 255)
    first_name = prompt_required("First name", 125)
    last_name = prompt_required("Last name", 125)

    while True:
        password = getpass("Owner password (minimum 12 characters): ")

        if len(password) < 12:
            print("Use at least 12 characters.")
            continue

        if len(password) > 1024:
            print("Password is too long.")
            continue

        confirmation = getpass("Confirm owner password: ")

        if password != confirmation:
            print("Passwords do not match.")
            continue

        break

    return {
        "organization_name": organization_name,
        "organization_email": organization_email,
        "organization_phone": organization_phone,
        "organization_address": organization_address,
        "branch_name": branch_name,
        "branch_address": branch_address,
        "branch_phone": branch_phone,
        "hotel_name": hotel_name,
        "hotel_address": hotel_address,
        "username": username,
        "owner_email": owner_email,
        "first_name": first_name,
        "last_name": last_name,
        "password": password,
    }


def bootstrap() -> None:
    details = collect_setup_details()
    schema = f'"{settings.DB_SCHEMA}"'

    password_hash = PASSWORD_HASHER.hash(details["password"])

    # Do not keep the plaintext password in the setup dictionary.
    details["password"] = None

    with engine.begin() as connection:
        # Serialize bootstrap attempts, including simultaneous CLI executions.
        connection.execute(
            text("SELECT pg_advisory_xact_lock(73421, 2)")
        )

        existing_organizations = connection.execute(
            text(f"SELECT EXISTS (SELECT 1 FROM {schema}.organizations)")
        ).scalar_one()

        existing_users = connection.execute(
            text(f"SELECT EXISTS (SELECT 1 FROM {schema}.users)")
        ).scalar_one()

        if existing_organizations or existing_users:
            raise RuntimeError(
                "Bootstrap refused: an organization or user already exists."
            )

        organization_id = connection.execute(
            text(
                f"""
                INSERT INTO {schema}.organizations (
                    name,
                    email,
                    phone,
                    address
                )
                VALUES (
                    :name,
                    :email,
                    :phone,
                    :address
                )
                RETURNING id
                """
            ),
            {
                "name": details["organization_name"],
                "email": details["organization_email"],
                "phone": details["organization_phone"],
                "address": details["organization_address"],
            },
        ).scalar_one()

        branch_id = connection.execute(
            text(
                f"""
                INSERT INTO {schema}.branches (
                    organization_id,
                    name,
                    address,
                    phone
                )
                VALUES (
                    :organization_id,
                    :name,
                    :address,
                    :phone
                )
                RETURNING id
                """
            ),
            {
                "organization_id": organization_id,
                "name": details["branch_name"],
                "address": details["branch_address"],
                "phone": details["branch_phone"],
            },
        ).scalar_one()

        connection.execute(
            text(
                f"""
                INSERT INTO {schema}.hotels (
                    organization_id,
                    branch_id,
                    name,
                    address
                )
                VALUES (
                    :organization_id,
                    :branch_id,
                    :name,
                    :address
                )
                """
            ),
            {
                "organization_id": organization_id,
                "branch_id": branch_id,
                "name": details["hotel_name"],
                "address": details["hotel_address"],
            },
        )

        user_id = connection.execute(
            text(
                f"""
                INSERT INTO {schema}.users (
                    username,
                    password_hash,
                    email,
                    first_name,
                    last_name
                )
                VALUES (
                    :username,
                    :password_hash,
                    :email,
                    :first_name,
                    :last_name
                )
                RETURNING id
                """
            ),
            {
                "username": details["username"],
                "password_hash": password_hash,
                "email": details["owner_email"],
                "first_name": details["first_name"],
                "last_name": details["last_name"],
            },
        ).scalar_one()

        permission_codes = set(
            connection.execute(
                text(f"SELECT code FROM {schema}.permissions")
            ).scalars().all()
        )

        assigned_codes = set().union(*ROLE_PERMISSIONS.values())

        missing_permissions = assigned_codes - permission_codes

        if missing_permissions:
            raise RuntimeError(
                "Permission catalog is missing required permissions: "
                + ", ".join(sorted(missing_permissions))
            )

        role_ids: dict[str, object] = {}

        for role_code, role_name in ROLES.items():
            role_id = connection.execute(
                text(
                    f"""
                    INSERT INTO {schema}.roles (
                        organization_id,
                        role_code,
                        name,
                        is_system
                    )
                    VALUES (
                        :organization_id,
                        :role_code,
                        :name,
                        TRUE
                    )
                    RETURNING id
                    """
                ),
                {
                    "organization_id": organization_id,
                    "role_code": role_code,
                    "name": role_name,
                },
            ).scalar_one()

            role_ids[role_code] = role_id

        owner_permissions = permission_codes
        admin_permissions = permission_codes - {"security.manage"}

        assignments = []

        for role_code, permissions in {
            "owner": owner_permissions,
            "organization_admin": admin_permissions,
            **ROLE_PERMISSIONS,
        }.items():
            for permission_code in permissions:
                assignments.append(
                    {
                        "organization_id": organization_id,
                        "role_id": role_ids[role_code],
                        "permission_code": permission_code,
                    }
                )

        connection.execute(
            text(
                f"""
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
                """
            ),
            assignments,
        )

        connection.execute(
            text(
                f"""
                INSERT INTO {schema}.memberships (
                    organization_id,
                    user_id,
                    branch_id,
                    role_id,
                    is_active
                )
                VALUES (
                    :organization_id,
                    :user_id,
                    NULL,
                    :role_id,
                    TRUE
                )
                """
            ),
            {
                "organization_id": organization_id,
                "user_id": user_id,
                "role_id": role_ids["owner"],
            },
        )

    print("\nBootstrap completed successfully.")
    print("Organization, branch, hotel, owner, roles, and permissions created.")
    print("The owner has an organization-wide membership.")
    print("You can now implement and use the login flow.")


def main() -> None:
    try:
        print("Hotelix Hotel Management System - Initial Setup")
        print("-----------------------------------------------")

        confirmation = input(
            "\nThis creates the first organization and owner. Continue? (yes/no): "
        ).strip().lower()

        if confirmation != "yes":
            print("Bootstrap cancelled.")
            return

        bootstrap()

    except KeyboardInterrupt:
        print("\nBootstrap cancelled.")

    except (SQLAlchemyError, RuntimeError, ValueError) as exc:
        print(
            "\nBootstrap failed. The database transaction was rolled back. "
            f"Error type: {type(exc).__name__}."
    )

    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
