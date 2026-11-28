from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, HTTPException, status

from app.api.dependencies.tenant import (
    TenantContext,
    get_tenant_context,
)


def require_permission(
    *permission_codes: str,
) -> Callable[..., TenantContext]:
    if not permission_codes or any(
        not code or not code.strip()
        for code in permission_codes
    ):
        raise ValueError("At least one valid permission code is required.")

    required_permissions = frozenset(permission_codes)

    def permission_dependency(
        tenant: Annotated[
            TenantContext,
            Depends(get_tenant_context),
        ],
    ) -> TenantContext:
        if not required_permissions.issubset(tenant.permissions):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action.",
            )

        return tenant

    return permission_dependency


def require_any_permission(
    *permission_codes: str,
) -> Callable[..., TenantContext]:
    if not permission_codes or any(
        not code or not code.strip()
        for code in permission_codes
    ):
        raise ValueError("At least one valid permission code is required.")

    accepted_permissions = frozenset(permission_codes)

    def permission_dependency(
        tenant: Annotated[
            TenantContext,
            Depends(get_tenant_context),
        ],
    ) -> TenantContext:
        if not tenant.permissions.intersection(accepted_permissions):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action.",
            )

        return tenant

    return permission_dependency
