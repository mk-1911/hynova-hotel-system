import hashlib
import re
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, or_, select, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.user import User

_SCHEMA_NAME = settings.DB_SCHEMA
if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", _SCHEMA_NAME):
    raise ValueError("Invalid database schema identifier.")
SCHEMA = f'"{_SCHEMA_NAME}"'


class AuthRepository:
    PASSWORD_RESET_REASON = "password_reset_request"


    @staticmethod
    def _lock_rate_limit_keys(
        db: Session,
        *,
        identifier_hash: bytes,
        ip_address: str | None,
    ) -> None:
        if len(identifier_hash) != 32:
            raise ValueError("Identifier hash must be exactly 32 bytes.")

        keys = AuthRepository._login_lock_keys(
            identifier_hash,
            ip_address,
        )
        AuthRepository._acquire_locks(db, keys)

    @staticmethod
    def get_user_by_identifier(
        db: Session,
        identifier: str,
    ) -> User | None:
        normalized = identifier.strip().lower()
        if not normalized:
            return None
        statement = (
            select(User)
            .where(
                or_(
                    func.lower(User.username) == normalized,
                    func.lower(User.email) == normalized,
                )
            )
            .limit(2)
        )
        matches = db.scalars(statement).all()
        return matches[0] if len(matches) == 1 else None

    @staticmethod
    def _rate_limit_lock_key(namespace: bytes, value: bytes) -> int:
        digest = hashlib.sha256(namespace + b":" + value).digest()
        return int.from_bytes(digest[:8], byteorder="big", signed=True)

    @staticmethod
    def _acquire_locks(db: Session, keys: set[int]) -> None:
        for key in sorted(keys):
            db.execute(
                text("SELECT pg_advisory_xact_lock(:lock_key)"),
                {"lock_key": key},
            )

    @staticmethod
    def _login_lock_keys(
        identifier_hash: bytes,
        ip_address: str | None,
    ) -> set[int]:
        keys = {
            AuthRepository._rate_limit_lock_key(
                b"login-identifier",
                identifier_hash,
            )
        }
        if ip_address is not None:
            keys.add(
                AuthRepository._rate_limit_lock_key(
                    b"login-ip",
                    ip_address.encode("utf-8"),
                )
            )
        return keys

    @staticmethod
    def is_rate_limited(
        db: Session,
        *,
        identifier_hash: bytes,
        ip_address: str | None,
    ) -> bool:
        AuthRepository._lock_rate_limit_keys(
            db,
            identifier_hash=identifier_hash,
            ip_address=ip_address,
        )

        window_minutes = max(
            settings.AUTH_LOGIN_WINDOW_MINUTES,
            settings.AUTH_LOGIN_BLOCK_MINUTES,
        )
        since = datetime.now(UTC) - timedelta(minutes=window_minutes)
        schema = SCHEMA

        identifier_failures = db.execute(
            text(
                f"""
                SELECT COUNT(*)
                FROM {schema}.login_attempts
                WHERE identifier_hash = :identifier_hash
                  AND was_successful = FALSE
                  AND (failure_reason IS NULL OR failure_reason <> :reset_reason)
                  AND attempted_at >= :since
                """
            ),
            {
                "identifier_hash": identifier_hash,
                "reset_reason": AuthRepository.PASSWORD_RESET_REASON,
                "since": since,
            },
        ).scalar_one()

        if identifier_failures >= settings.AUTH_LOGIN_MAX_ATTEMPTS:
            return True

        if ip_address is not None:
            ip_failures = db.execute(
                text(
                    f"""
                    SELECT COUNT(*)
                    FROM {schema}.login_attempts
                    WHERE ip_address = :ip_address
                      AND was_successful = FALSE
                      AND (failure_reason IS NULL OR failure_reason <> :reset_reason)
                      AND attempted_at >= :since
                    """
                ),
                {
                    "ip_address": ip_address,
                    "reset_reason": AuthRepository.PASSWORD_RESET_REASON,
                    "since": since,
                },
            ).scalar_one()

            if ip_failures >= settings.AUTH_LOGIN_MAX_ATTEMPTS * 3:
                return True

        return False

    @staticmethod
    def record_attempt(
        db: Session,
        *,
        identifier_hash: bytes,
        ip_address: str | None,
        was_successful: bool,
        failure_reason: str | None = None,
    ) -> None:
        if len(identifier_hash) != 32:
            raise ValueError("Identifier hash must be exactly 32 bytes.")
        if ip_address is not None and len(ip_address) > 45:
            raise ValueError("IP address exceeds the database column limit.")

        db.execute(
            text(
                f"""
                INSERT INTO {SCHEMA}.login_attempts (
                    identifier_hash,
                    ip_address,
                    was_successful,
                    failure_reason
                )
                VALUES (
                    :identifier_hash,
                    :ip_address,
                    :was_successful,
                    :failure_reason
                )
                """
            ),
            {
                "identifier_hash": identifier_hash,
                "ip_address": ip_address,
                "was_successful": was_successful,
                "failure_reason": failure_reason,
            },
        )

    @staticmethod
    def record_password_reset_request(
        db: Session,
        *,
        identifier_hash: bytes,
        ip_address: str | None,
    ) -> bool:
        if len(identifier_hash) != 32:
            raise ValueError("Identifier hash must be exactly 32 bytes.")
        if ip_address is not None and len(ip_address) > 45:
            raise ValueError("IP address exceeds the database column limit.")

        lock_keys = {
            AuthRepository._rate_limit_lock_key(
                b"password-reset-email",
                identifier_hash,
            )
        }
        if ip_address is not None:
            lock_keys.add(
                AuthRepository._rate_limit_lock_key(
                    b"password-reset-ip",
                    ip_address.encode("utf-8"),
                )
            )

        AuthRepository._acquire_locks(db, lock_keys)

        since = datetime.now(UTC) - timedelta(hours=1)

        email_count = db.execute(
            text(
                f"""
                SELECT COUNT(*)
                FROM {SCHEMA}.login_attempts
                WHERE identifier_hash = :identifier_hash
                  AND failure_reason = :reason
                  AND attempted_at >= :since
                """
            ),
            {
                "identifier_hash": identifier_hash,
                "reason": AuthRepository.PASSWORD_RESET_REASON,
                "since": since,
            },
        ).scalar_one()

        if email_count >= settings.AUTH_PASSWORD_RESET_MAX_PER_HOUR:
            return False

        if ip_address is not None:
            ip_count = db.execute(
                text(
                    f"""
                    SELECT COUNT(*)
                    FROM {SCHEMA}.login_attempts
                    WHERE ip_address = :ip_address
                      AND failure_reason = :reason
                      AND attempted_at >= :since
                    """
                ),
                {
                    "ip_address": ip_address,
                    "reason": AuthRepository.PASSWORD_RESET_REASON,
                    "since": since,
                },
            ).scalar_one()

            if ip_count >= settings.AUTH_PASSWORD_RESET_MAX_PER_IP_PER_HOUR:
                return False

        AuthRepository.record_attempt(
            db,
            identifier_hash=identifier_hash,
            ip_address=ip_address,
            was_successful=False,
            failure_reason=AuthRepository.PASSWORD_RESET_REASON,
        )
        return True
