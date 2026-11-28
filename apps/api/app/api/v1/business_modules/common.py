from datetime import date

from fastapi import HTTPException, status
from psycopg.errors import InsufficientPrivilege
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, ProgrammingError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.dependencies.tenant import TenantContext
from app.core.config import settings

SCHEMA = f'"{settings.DB_SCHEMA}"'


def _is_privilege_error(exc: Exception) -> bool:
    if isinstance(exc, ProgrammingError):
        orig = getattr(exc, "orig", None)
        return (
            isinstance(orig, InsufficientPrivilege)
            or getattr(orig, "sqlstate", None) == "42501"
        )
    return False


def _raise_privilege_error() -> None:
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=(
            "Database privileges for this module have not been granted yet. "
            "Check the database grants for the application database user."
        ),
    )


def _commit(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The operation conflicts with existing data.",
        ) from exc
    except ProgrammingError as exc:
        db.rollback()
        if _is_privilege_error(exc):
            _raise_privilege_error()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="The database operation failed.",
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="The database operation failed.",
        ) from exc


def _require_hotel(
    db: Session,
    tenant: TenantContext,
    hotel_id,
) -> dict:
    conditions = [
        "id = :hotel_id",
        "organization_id = :organization_id",
        "is_active = TRUE",
    ]
    params = {
        "hotel_id": hotel_id,
        "organization_id": tenant.organization_id,
    }

    if tenant.branch_id is not None:
        conditions.append("branch_id = :branch_id")
        params["branch_id"] = tenant.branch_id

    row = db.execute(
        text(f"""
            SELECT id, organization_id, branch_id, name, address, star_rating
            FROM {SCHEMA}.hotels
            WHERE {" AND ".join(conditions)}
            LIMIT 1
        """),
        params,
    ).mappings().first()

    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hotel not found.",
        )

    return dict(row)


def _hotel_scope(hotel: dict) -> dict:
    return {
        "organization_id": hotel["organization_id"],
        "branch_id": hotel["branch_id"],
        "hotel_id": hotel["id"],
    }


def _record_not_found(message: str = "Record not found.") -> None:
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=message,
    )


def _exec_safe(db: Session, query: str, params: dict):
    try:
        return db.execute(text(query), params)
    except ProgrammingError as exc:
        db.rollback()
        if _is_privilege_error(exc):
            _raise_privilege_error()
        raise


def _resolve_period(
    date_from: date | None,
    date_to: date | None,
) -> tuple[date, date]:
    end = date_to or date.today()
    start = date_from or end.replace(day=1)

    if start > end:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The start date must not be after the end date.",
        )

    return start, end
