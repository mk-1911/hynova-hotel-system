from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.password_reset_token import PasswordResetToken


class PasswordResetRepository:

    @staticmethod
    def invalidate_pending(db: Session, *, user_id: UUID) -> None:
        db.execute(
            update(PasswordResetToken)
            .where(
                PasswordResetToken.user_id == user_id,
                PasswordResetToken.used_at.is_(None),
            )
            .values(used_at=datetime.now(UTC))
        )

    @staticmethod
    def create(
        db: Session,
        *,
        user_id: UUID,
        token_hash: bytes,
        expires_at: datetime,
        requested_ip: str | None,
    ) -> PasswordResetToken:
        if len(token_hash) != 32:
            raise ValueError("Password reset token hash must be exactly 32 bytes.")
        if expires_at <= datetime.now(UTC):
            raise ValueError("Password reset token expiration must be in the future.")
        if requested_ip is not None and len(requested_ip) > 45:
            raise ValueError("IP address exceeds the database column limit.")
        token = PasswordResetToken(
            user_id=user_id,
            token_hash=token_hash,
            expires_at=expires_at,
            requested_ip=requested_ip,
        )
        db.add(token)
        db.flush()
        return token

    @staticmethod
    def get_by_hash_for_update(
        db: Session,
        token_hash: bytes,
    ) -> PasswordResetToken | None:
        if len(token_hash) != 32:
            return None
        return db.scalar(
            select(PasswordResetToken)
            .where(PasswordResetToken.token_hash == token_hash)
            .with_for_update()
        )

    @staticmethod
    def count_recent_for_user(
        db: Session,
        *,
        user_id: UUID,
        since: datetime,
    ) -> int:
        return db.scalar(
            select(func.count())
            .select_from(PasswordResetToken)
            .where(
                PasswordResetToken.user_id == user_id,
                PasswordResetToken.created_at >= since,
            )
        ) or 0

    @staticmethod
    def count_recent_for_ip(
        db: Session,
        *,
        requested_ip: str,
        since: datetime,
    ) -> int:
        return db.scalar(
            select(func.count())
            .select_from(PasswordResetToken)
            .where(
                PasswordResetToken.requested_ip == requested_ip,
                PasswordResetToken.created_at >= since,
            )
        ) or 0
