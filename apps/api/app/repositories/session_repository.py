from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import case, select, update
from sqlalchemy.orm import Session

from app.models.user_session import UserSession


class SessionRepository:

    @staticmethod
    def create(
        db: Session,
        *,
        user_id: UUID,
        token_hash: bytes,
        expires_at: datetime,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> UserSession:
        if len(token_hash) != 32:
            raise ValueError("Session token hash must be exactly 32 bytes.")
        if expires_at <= datetime.now(UTC):
            raise ValueError("Session expiration must be in the future.")
        if ip_address is not None and len(ip_address) > 45:
            raise ValueError("IP address exceeds the database column limit.")
        session = UserSession(
            user_id=user_id,
            token_hash=token_hash,
            expires_at=expires_at,
            ip_address=ip_address,
            user_agent=user_agent[:512] if user_agent else None,
        )

        db.add(session)
        db.flush()

        return session

    @staticmethod
    def get_by_token_hash(
        db: Session,
        token_hash: bytes,
    ) -> UserSession | None:
        if len(token_hash) != 32:
            return None
        now = datetime.now(UTC)
        statement = select(UserSession).where(
            UserSession.token_hash == token_hash,
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > now,
        )

        return db.scalar(statement)

    @staticmethod
    def update_last_seen(
        db: Session,
        session_id: UUID,
        *,
        update_interval: timedelta,
        idle_timeout: timedelta,
    ) -> bool:
        if update_interval.total_seconds() <= 0 or idle_timeout.total_seconds() <= 0:
            raise ValueError("Session update intervals must be positive.")
        now = datetime.now(UTC)

        statement = (
            update(UserSession)
            .where(
                UserSession.id == session_id,
                UserSession.revoked_at.is_(None),
                UserSession.expires_at > now,
                UserSession.last_seen_at > now - idle_timeout,
            )
            .values(
                last_seen_at=case(
                    (
                        UserSession.last_seen_at
                        <= now - update_interval,
                        now,
                    ),
                    else_=UserSession.last_seen_at,
                )
            )
            .returning(UserSession.id)
        )

        return db.scalar(statement) is not None

    @staticmethod
    def revoke(
        db: Session,
        *,
        session_id: UUID,
        user_id: UUID,
    ) -> bool:
        now = datetime.now(UTC)

        statement = (
            update(UserSession)
            .where(
                UserSession.id == session_id,
                UserSession.user_id == user_id,
                UserSession.revoked_at.is_(None),
            )
            .values(revoked_at=now)
            .returning(UserSession.id)
        )

        return db.scalar(statement) is not None

    @staticmethod
    def revoke_all_for_user(
        db: Session,
        *,
        user_id: UUID,
    ) -> int:
        now = datetime.now(UTC)

        statement = (
            update(UserSession)
            .where(
                UserSession.user_id == user_id,
                UserSession.revoked_at.is_(None),
            )
            .values(revoked_at=now)
            .returning(UserSession.id)
        )

        return len(db.scalars(statement).all())
