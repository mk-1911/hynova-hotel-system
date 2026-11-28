
import hashlib
import hmac
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings


def set_rls_context(
    db: Session,
    *,
    user_id: UUID,
    organization_id: UUID | None = None,
    branch_id: UUID | None = None,
) -> None:
    """
    Set transaction-local, cryptographically signed tenant context.

    PostgreSQL verifies the signature before trusting these values
    in RLS policies.
    """
    user_value = str(user_id)
    organization_value = (
        str(organization_id)
        if organization_id is not None
        else ""
    )
    branch_value = (
        str(branch_id)
        if branch_id is not None
        else ""
    )

    payload = (
        f"{user_value}|"
        f"{organization_value}|"
        f"{branch_value}"
    )

    secret = bytes.fromhex(settings.TENANT_CONTEXT_SECRET)

    signature = hmac.new(
        secret,
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    db.execute(
        text(
            """
            SELECT
                set_config('app.user_id', :user_id, TRUE),
                set_config(
                    'app.organization_id',
                    :organization_id,
                    TRUE
                ),
                set_config(
                    'app.branch_id',
                    :branch_id,
                    TRUE
                ),
                set_config(
                    'app.context_signature',
                    :signature,
                    TRUE
                )
            """
        ),
        {
            "user_id": user_value,
            "organization_id": organization_value,
            "branch_id": branch_value,
            "signature": signature,
        },
    )
