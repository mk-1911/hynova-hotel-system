import hashlib
import ipaddress
import re
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.user_session import UserSession
from app.repositories.session_repository import SessionRepository


@dataclass(frozen=True, slots=True)
class SessionCredentials:
    token: str
    session: UserSession

    @property
    def session_id(self) -> UUID:
        return self.session.id


class SessionService:

    @staticmethod
    def _validate_ip_address(
        ip_address: str | None,
    ) -> str | None:
        if ip_address is None:
            return None

        try:
            ipaddress.ip_address(ip_address)
        except ValueError as exc:
            raise ValueError("Invalid IP address.") from exc

        return ip_address

    @staticmethod
    def _validate_token(token: str | None) -> bool:
        if not isinstance(token, str):
            return False

        return re.fullmatch(
            r"[A-Za-z0-9_-]{1,128}",
            token,
        ) is not None

    @staticmethod
    def create_session(
        db: Session,
        *,
        user_id: UUID,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> SessionCredentials:
        validated_ip = SessionService._validate_ip_address(
            ip_address
        )

        token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(
            token.encode("utf-8")
        ).digest()

        session = SessionRepository.create(
            db,
            user_id=user_id,
            token_hash=token_hash,
            expires_at=(
                datetime.now(UTC)
                + timedelta(
                    hours=settings.SESSION_ABSOLUTE_TIMEOUT_HOURS
                )
            ),
            ip_address=validated_ip,
            user_agent=user_agent,
        )

        return SessionCredentials(
            token=token,
            session=session,
        )

    @staticmethod
    def validate_session(
        db: Session,
        token: str | None,
    ) -> UserSession | None:
        if not SessionService._validate_token(token):
            return None

        token_hash = hashlib.sha256(
            token.encode("utf-8")
        ).digest()

        session = SessionRepository.get_by_token_hash(
            db,
            token_hash,
        )

        if session is None:
            return None

        now = datetime.now(UTC)

        idle_timeout = timedelta(
            minutes=settings.SESSION_IDLE_TIMEOUT_MINUTES
        )

        if (
            session.revoked_at is not None
            or session.expires_at <= now
            or session.last_seen_at <= now - idle_timeout
        ):
            SessionRepository.revoke(
                db,
                session_id=session.id,
                user_id=session.user_id,
            )
            return None

        updated = SessionRepository.update_last_seen(
            db,
            session.id,
            update_interval=timedelta(
                minutes=settings.SESSION_ACTIVITY_UPDATE_INTERVAL_MINUTES
            ),
            idle_timeout=idle_timeout,
        )

        if not updated:
            return None
        db.expire(session, ["last_seen_at"])

        return session

    @staticmethod
    def revoke_session(
        db: Session,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> bool:
        return SessionRepository.revoke(
            db,
            session_id=session_id,
            user_id=user_id,
        )

    @staticmethod
    def revoke_all_sessions(
        db: Session,
        *,
        user_id: UUID,
    ) -> int:
        return SessionRepository.revoke_all_for_user(
            db,
            user_id=user_id,
        )
