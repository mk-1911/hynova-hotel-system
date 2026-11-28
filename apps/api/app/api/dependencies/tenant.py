
from dataclasses import dataclass
from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_current_user
from app.core.config import settings
from app.db.rls import set_rls_context
from app.db.session import get_db
from app.models.user import User


@dataclass(frozen=True, slots=True)
class TenantContext:
    organization_id: UUID
    branch_id: UUID | None
    role_id: UUID
    role_code: str
    role_name: str
    permissions: frozenset[str]


def _parse_uuid(value: str | None, header_name: str) -> UUID | None:
    if value is None:
        return None

    try:
        return UUID(value)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid {header_name} header.",
        ) from exc


def get_tenant_context(
    request: Request,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> TenantContext:
    schema = f'"{settings.DB_SCHEMA}"'

    requested_organization = _parse_uuid(
        request.headers.get("X-Organization-ID"),
        "X-Organization-ID",
    )

    requested_branch = _parse_uuid(
        request.headers.get("X-Branch-ID"),
        "X-Branch-ID",
    )

    set_rls_context(db, user_id=current_user.id)

    memberships = (
        db.execute(
            text(
                f"""
                SELECT
                    m.organization_id,
                    m.branch_id,
                    r.id AS role_id,
                    r.role_code,
                    r.name AS role_name
                FROM {schema}.memberships AS m
                JOIN {schema}.roles AS r
                    ON r.id = m.role_id
                    AND r.organization_id = m.organization_id
                JOIN {schema}.organizations AS o
                    ON o.id = m.organization_id
                LEFT JOIN {schema}.branches AS b
                    ON b.id = m.branch_id
                    AND b.organization_id = m.organization_id
                WHERE m.user_id = :user_id
                  AND m.is_active = TRUE
                  AND o.is_active = TRUE
                  AND (
                      m.branch_id IS NULL
                      OR b.is_active = TRUE
                  )
                ORDER BY m.organization_id, m.branch_id NULLS FIRST
                """
            ),
            {"user_id": current_user.id},
        )
        .mappings()
        .all()
    )

    if not memberships:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No active organization membership.",
        )

    organization_ids = {
        membership["organization_id"]
        for membership in memberships
    }

    if requested_organization is None:
        if len(organization_ids) == 1:
            organization_id = next(iter(organization_ids))
        else:
            # A user may hold several active memberships. Instead of failing,
            # automatically resolve within the assigned organizations using a
            # deterministic preference (organization-wide membership first).
            preferred_membership = next(
                (
                    membership
                    for membership in memberships
                    if membership["branch_id"] is None
                ),
                None,
            )

            organization_id = (
                preferred_membership["organization_id"]
                if preferred_membership is not None
                else sorted(organization_ids)[0]
            )

    else:
        organization_id = requested_organization

    organization_memberships = [
        membership
        for membership in memberships
        if membership["organization_id"] == organization_id
    ]

    if not organization_memberships:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this organization.",
        )

    organization_wide = [
        membership
        for membership in organization_memberships
        if membership["branch_id"] is None
    ]

    branch_memberships = [
        membership
        for membership in organization_memberships
        if membership["branch_id"] is not None
    ]

    if organization_wide and branch_memberships:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid membership configuration.",
        )

    set_rls_context(
        db,
        user_id=current_user.id,
        organization_id=organization_id,
    )

    if requested_branch is not None:
        if organization_wide:
            branch_exists = db.execute(
                text(
                    f"""
                    SELECT EXISTS (
                        SELECT 1
                        FROM {schema}.branches
                        WHERE id = :branch_id
                          AND organization_id = :organization_id
                          AND is_active = TRUE
                    )
                    """
                ),
                {
                    "branch_id": requested_branch,
                    "organization_id": organization_id,
                },
            ).scalar_one()

            if not branch_exists:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You do not have access to this branch.",
                )

            selected_membership = organization_wide[0]

        else:
            matching_memberships = [
                membership
                for membership in branch_memberships
                if membership["branch_id"] == requested_branch
            ]

            if not matching_memberships:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You do not have access to this branch.",
                )

            selected_membership = matching_memberships[0]

        branch_id = requested_branch

    elif organization_wide:
        selected_membership = organization_wide[0]
        branch_id = None

    else:
        available_branches = sorted(
            {
                membership["branch_id"]
                for membership in branch_memberships
            }
        )

        branch_id = (
            available_branches[0]
            if available_branches
            else None
        )

        selected_membership = next(
            membership
            for membership in branch_memberships
            if membership["branch_id"] == branch_id
        )

    set_rls_context(
        db,
        user_id=current_user.id,
        organization_id=organization_id,
        branch_id=branch_id,
    )

    permission_codes = db.execute(
        text(
            f"""
            SELECT permission_code
            FROM {schema}.role_permissions
            WHERE organization_id = :organization_id
              AND role_id = :role_id
            """
        ),
        {
            "organization_id": organization_id,
            "role_id": selected_membership["role_id"],
        },
    ).scalars().all()

    return TenantContext(
        organization_id=organization_id,
        branch_id=branch_id,
        role_id=selected_membership["role_id"],
        role_code=selected_membership["role_code"],
        role_name=selected_membership["role_name"],
        permissions=frozenset(permission_codes),
    )
