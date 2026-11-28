import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.account_change_challenge import AccountChangeChallenge


class AccountChangeService:
    EXPIRY_MINUTES = 5
    MAX_ATTEMPTS = 5

    @staticmethod
    def _hash(user_id: UUID, challenge_id: UUID, kind: str, value: str, code: str) -> bytes:
        message = f"account-change:{user_id}:{challenge_id}:{kind}:{value}:{code}".encode()
        return hmac.new(settings.AUTH_OTP_HASH_KEY.encode(), message, hashlib.sha256).digest()

    @classmethod
    def create(cls, db: Session, *, user_id: UUID, change_type: str, new_value: str, requested_ip: str | None):
        if change_type not in {"username", "phone"}:
            raise ValueError("Unsupported account change type.")
        now = datetime.now(UTC)
        recent_count = db.scalar(select(func.count(AccountChangeChallenge.id)).where(
            AccountChangeChallenge.user_id == user_id,
            AccountChangeChallenge.change_type == change_type,
            AccountChangeChallenge.created_at >= now - timedelta(hours=1),
        )) or 0
        latest = db.scalar(select(AccountChangeChallenge.created_at).where(
            AccountChangeChallenge.user_id == user_id,
            AccountChangeChallenge.change_type == change_type,
        ).order_by(AccountChangeChallenge.created_at.desc()).limit(1))
        if recent_count >= 5 or (latest is not None and latest > now - timedelta(seconds=60)):
            raise ValueError("Please wait before requesting another verification code.")
        code = f"{secrets.randbelow(1_000_000):06d}"
        challenge = AccountChangeChallenge(
            user_id=user_id, change_type=change_type, new_value=new_value,
            code_hash=b"\x00" * 32, created_at=now,
            expires_at=now + timedelta(minutes=cls.EXPIRY_MINUTES), requested_ip=requested_ip,
        )
        db.add(challenge)
        db.flush()
        challenge.code_hash = cls._hash(user_id, challenge.id, change_type, new_value, code)
        db.execute(update(AccountChangeChallenge).where(
            AccountChangeChallenge.user_id == user_id,
            AccountChangeChallenge.change_type == change_type,
            AccountChangeChallenge.id != challenge.id,
            AccountChangeChallenge.consumed_at.is_(None),
        ).values(consumed_at=now))
        db.flush()
        return challenge, code

    @classmethod
    def verify(cls, db: Session, *, challenge_id: UUID, user_id: UUID, code: str):
        challenge = db.scalar(select(AccountChangeChallenge).where(
            AccountChangeChallenge.id == challenge_id,
            AccountChangeChallenge.user_id == user_id,
        ).with_for_update())
        if challenge is None:
            return None
        now = datetime.now(UTC)
        if challenge.consumed_at is not None or challenge.expires_at <= now or challenge.failed_attempts >= cls.MAX_ATTEMPTS:
            return None
        expected = cls._hash(user_id, challenge.id, challenge.change_type, challenge.new_value, code)
        if not hmac.compare_digest(challenge.code_hash, expected):
            challenge.failed_attempts += 1
            if challenge.failed_attempts >= cls.MAX_ATTEMPTS:
                challenge.consumed_at = now
            db.flush()
            return None
        challenge.consumed_at = now
        db.flush()
        return challenge
