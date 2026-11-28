import hashlib
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.passwords import hash_password
from app.models.user import User
from app.repositories.password_reset_repository import (
    PasswordResetRepository,
)
from app.repositories.session_repository import SessionRepository


@dataclass(frozen=True, slots=True)
class PasswordResetRequest:
    token: str


class PasswordResetService:
    TOKEN_LIFETIME_MINUTES = 30

    @staticmethod
    def _hash_token(token: str) -> bytes:
        return hashlib.sha256(token.encode("utf-8")).digest()

    @classmethod
    def issue(
        cls,
        db: Session,
        *,
        user: User,
        requested_ip: str | None,
    ) -> PasswordResetRequest:
        now = datetime.now(UTC)
        since = now - timedelta(hours=1)

        user_count = PasswordResetRepository.count_recent_for_user(
            db,
            user_id=user.id,
            since=since,
        )

        if user_count >= settings.AUTH_PASSWORD_RESET_MAX_PER_HOUR:
            raise ValueError("PASSWORD_RESET_USER_LIMIT")

        if requested_ip:
            ip_count = PasswordResetRepository.count_recent_for_ip(
                db,
                requested_ip=requested_ip,
                since=since,
            )
            if ip_count >= settings.AUTH_PASSWORD_RESET_MAX_PER_IP_PER_HOUR:
                raise ValueError("PASSWORD_RESET_IP_LIMIT")

        raw_token = secrets.token_urlsafe(32)

        PasswordResetRepository.invalidate_pending(
            db,
            user_id=user.id,
        )

        PasswordResetRepository.create(
            db,
            user_id=user.id,
            token_hash=cls._hash_token(raw_token),
            expires_at=now + timedelta(
                minutes=cls.TOKEN_LIFETIME_MINUTES
            ),
            requested_ip=requested_ip,
        )

        return PasswordResetRequest(token=raw_token)

    @classmethod
    def complete(
        cls,
        db: Session,
        *,
        raw_token: str,
        new_password: str,
    ) -> bool:
        token = PasswordResetRepository.get_by_hash_for_update(
            db,
            cls._hash_token(raw_token),
        )

        now = datetime.now(UTC)

        if (
            token is None
            or token.used_at is not None
            or token.expires_at <= now
        ):
            return False

        user = db.scalar(
            select(User)
            .where(User.id == token.user_id)
            .with_for_update()
        )

        if user is None or not user.is_active:
            return False

        user.password_hash = hash_password(new_password)
        token.used_at = now

        SessionRepository.revoke_all_for_user(
            db,
            user_id=user.id,
        )

        return True
