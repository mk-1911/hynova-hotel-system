import json
import logging
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_current_user
from app.api.dependencies.permissions import require_permission
from app.api.dependencies.tenant import TenantContext
from app.db.session import get_db
from app.models.user import User

from .common import (
    SCHEMA,
    _commit,
    _exec_safe,
    _hotel_scope,
    _is_privilege_error,
    _require_hotel,
)

router = APIRouter()
logger = logging.getLogger(__name__)


class SettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    settings: dict[str, object] = Field(max_length=100)


class ReceptionistPermissionsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    permissions: list[str] = Field(max_length=5)


ALLOWED_SETTING_KEYS = {
    "hotel_name",
    "legal_name",
    "email",
    "phone",
    "address",
    "city",
    "country",
    "currency",
    "timezone",
    "language",
    "date_format",
    "tax_number",
    "tax_rate",
    "check_in_time",
    "check_out_time",
    "allow_overbooking",
    "auto_confirm_reservations",
    "low_stock_alerts",
    "arrival_reminders",
    "payment_reminders",
    "default_payment_method",
}


@router.get("/hotels/{hotel_id}/settings")
def get_hotel_settings(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("settings.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    defaults: dict[str, object] = {
        "hotel_name": hotel["name"],
        "address": hotel["address"] or "",
        "country": "Egypt",
        "currency": "EGP",
        "timezone": "Africa/Cairo",
        "language": "en",
        "date_format": "DD/MM/YYYY",
        "tax_rate": 0,
        "check_in_time": "14:00",
        "check_out_time": "12:00",
        "allow_overbooking": False,
        "auto_confirm_reservations": False,
        "low_stock_alerts": True,
        "arrival_reminders": True,
        "payment_reminders": True,
        "default_payment_method": "Cash",
    }

    rows = []
    persistence_ready = True

    try:
        with db.begin_nested():
            rows = db.execute(
                text(f"""
                    SELECT setting_key, setting_value, updated_at
                    FROM {SCHEMA}.hotel_settings
                    WHERE organization_id = :organization_id
                      AND branch_id IS NOT DISTINCT FROM :branch_id
                      AND hotel_id = :hotel_id
                    ORDER BY setting_key
                """),
                scope,
            ).mappings().all()
    except ProgrammingError as exc:
        if _is_privilege_error(exc):
            persistence_ready = False
            logger.warning(
                "hotel_settings privilege missing on GET settings"
            )
        else:
            raise

    merged = {
        **defaults,
        **{row["setting_key"]: row["setting_value"] for row in rows},
    }

    return {
        "hotel_id": hotel_id,
        "settings": merged,
        "updated_at": {
            row["setting_key"]: row["updated_at"]
            for row in rows
        },
        "persistence_ready": persistence_ready,
    }


@router.put("/hotels/{hotel_id}/settings")
def update_hotel_settings(
    hotel_id: UUID,
    payload: SettingsUpdate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("settings.manage")),
    ],
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    unknown_keys = set(payload.settings) - ALLOWED_SETTING_KEYS
    if unknown_keys:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "Unsupported settings keys: "
                f"{', '.join(sorted(unknown_keys))}"
            ),
        )

    hotel_name = payload.settings.get("hotel_name")
    hotel_address = payload.settings.get("address")

    if isinstance(hotel_name, str) and hotel_name.strip():
        db.execute(
            text(f"""
                UPDATE {SCHEMA}.hotels
                SET name = :name,
                    address = COALESCE(:address, address),
                    updated_at = NOW()
                WHERE id = :hotel_id
                  AND organization_id = :organization_id
            """),
            {
                "name": hotel_name.strip()[:255],
                "address": (
                    hotel_address.strip()
                    if isinstance(hotel_address, str)
                    else None
                ),
                "hotel_id": hotel_id,
                "organization_id": tenant.organization_id,
            },
        )

    for key, value in payload.settings.items():
        _exec_safe(
            db,
            f"""
                INSERT INTO {SCHEMA}.hotel_settings (
                    organization_id,
                    branch_id,
                    hotel_id,
                    setting_key,
                    setting_value,
                    updated_by,
                    updated_at
                )
                VALUES (
                    :organization_id,
                    :branch_id,
                    :hotel_id,
                    :setting_key,
                    CAST(:setting_value AS jsonb),
                    :updated_by,
                    NOW()
                )
                ON CONFLICT (hotel_id, setting_key)
                DO UPDATE SET
                    setting_value = EXCLUDED.setting_value,
                    updated_by = EXCLUDED.updated_by,
                    updated_at = NOW()
            """,
            {
                **scope,
                "setting_key": key,
                "setting_value": json.dumps(value),
                "updated_by": current_user.id,
            },
        )

    _commit(db)

    return get_hotel_settings(
        hotel_id=hotel_id,
        tenant=tenant,
        db=db,
    )


RECEPTIONIST_PERMISSION_MAP = {
    "finance": "accounting.view",
    "reports": "reports.view",
    "settings": "settings.view",
    "tours": "tours.view",
    "inventory": "inventory.view",
}


@router.get("/hotels/{hotel_id}/settings/receptionist-permissions")
def get_receptionist_permissions(
    hotel_id: UUID,
    tenant: Annotated[TenantContext, Depends(require_permission("roles.manage"))],
    db: Annotated[Session, Depends(get_db)],
):
    _require_hotel(db, tenant, hotel_id)
    role = db.execute(text(f"""
        SELECT id FROM {SCHEMA}.roles
        WHERE organization_id = :organization_id
          AND role_code IN ('receptionist', 'front_desk')
        ORDER BY CASE role_code WHEN 'receptionist' THEN 0 ELSE 1 END
        LIMIT 1
    """), {"organization_id": tenant.organization_id}).scalar_one_or_none()
    if role is None:
        raise HTTPException(status_code=404, detail="No receptionist role is configured for this organization.")
    granted = db.execute(text(f"""
        SELECT permission_code FROM {SCHEMA}.role_permissions
        WHERE organization_id = :organization_id AND role_id = :role_id
    """), {"organization_id": tenant.organization_id, "role_id": role}).scalars().all()
    reverse = {value: key for key, value in RECEPTIONIST_PERMISSION_MAP.items()}
    return {"permissions": sorted(reverse[value] for value in granted if value in reverse)}


@router.put("/hotels/{hotel_id}/settings/receptionist-permissions")
def update_receptionist_permissions(
    hotel_id: UUID,
    payload: ReceptionistPermissionsUpdate,
    tenant: Annotated[TenantContext, Depends(require_permission("roles.manage"))],
    db: Annotated[Session, Depends(get_db)],
):
    _require_hotel(db, tenant, hotel_id)
    requested = set(payload.permissions)
    unknown = requested - set(RECEPTIONIST_PERMISSION_MAP)
    if unknown:
        raise HTTPException(status_code=422, detail=f"Unsupported permissions: {', '.join(sorted(unknown))}")
    role = db.execute(text(f"""
        SELECT id FROM {SCHEMA}.roles
        WHERE organization_id = :organization_id
          AND role_code IN ('receptionist', 'front_desk')
        ORDER BY CASE role_code WHEN 'receptionist' THEN 0 ELSE 1 END
        LIMIT 1 FOR UPDATE
    """), {"organization_id": tenant.organization_id}).scalar_one_or_none()
    if role is None:
        raise HTTPException(status_code=404, detail="No receptionist role is configured for this organization.")
    permission_codes = tuple(RECEPTIONIST_PERMISSION_MAP.values())
    db.execute(text(f"""
        DELETE FROM {SCHEMA}.role_permissions
        WHERE organization_id = :organization_id
          AND role_id = :role_id
          AND permission_code = ANY(:permission_codes)
    """), {"organization_id": tenant.organization_id, "role_id": role, "permission_codes": list(permission_codes)})
    for key in requested:
        db.execute(text(f"""
            INSERT INTO {SCHEMA}.role_permissions (organization_id, role_id, permission_code)
            SELECT :organization_id, :role_id, :permission_code
            WHERE NOT EXISTS (
                SELECT 1 FROM {SCHEMA}.role_permissions
                WHERE organization_id = :organization_id
                  AND role_id = :role_id
                  AND permission_code = :permission_code
            )
        """), {"organization_id": tenant.organization_id, "role_id": role, "permission_code": RECEPTIONIST_PERMISSION_MAP[key]})
    _commit(db)
    return {"permissions": sorted(requested)}
