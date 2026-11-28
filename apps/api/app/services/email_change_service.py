import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.email_change_challenge import EmailChangeChallenge


class EmailChangeService:
    EXPIRY_MINUTES = 5
    MAX_ATTEMPTS = 5

    @staticmethod
    def _hash_code(
        user_id: UUID,
        challenge_id: UUID,
        email: str,
        code: str,
    ) -> bytes:
        message = (
            f"email-change:{user_id}:{challenge_id}:{email}:{code}"
        ).encode("utf-8")

        return hmac.new(
            settings.AUTH_OTP_HASH_KEY.encode("utf-8"),
            message,
            hashlib.sha256,
        ).digest()

    @classmethod
    def create(
        cls,
        db: Session,
        user_id: UUID,
        new_email: str,
        requested_ip: str | None,
    ) -> tuple[EmailChangeChallenge, str]:
        now = datetime.now(UTC)
        recent_count = db.scalar(
            select(func.count(EmailChangeChallenge.id)).where(
                EmailChangeChallenge.user_id == user_id,
                EmailChangeChallenge.created_at >= now - timedelta(hours=1),
            )
        ) or 0
        latest = db.scalar(
            select(EmailChangeChallenge.created_at)
            .where(EmailChangeChallenge.user_id == user_id)
            .order_by(EmailChangeChallenge.created_at.desc())
            .limit(1)
        )
        if recent_count >= 5 or (latest is not None and latest > now - timedelta(seconds=60)):
            raise ValueError("Please wait before requesting another verification code.")
        code = f"{secrets.randbelow(1_000_000):06d}"

        challenge = EmailChangeChallenge(
            user_id=user_id,
            new_email=new_email.strip().lower(),
            code_hash=b"\x00" * 32,
            created_at=now,
            expires_at=now + timedelta(minutes=cls.EXPIRY_MINUTES),
            requested_ip=requested_ip,
        )

        db.add(challenge)
        db.flush()

        challenge.code_hash = cls._hash_code(
            user_id,
            challenge.id,
            challenge.new_email,
            code,
        )

        # Invalidate any previous pending email-change challenges.
        db.execute(
            update(EmailChangeChallenge)
            .where(
                EmailChangeChallenge.user_id == user_id,
                EmailChangeChallenge.id != challenge.id,
                EmailChangeChallenge.consumed_at.is_(None),
            )
            .values(consumed_at=now)
        )

        db.flush()
        return challenge, code

    @classmethod
    def verify(
        cls,
        db: Session,
        challenge_id: UUID,
        user_id: UUID,
        code: str,
    ) -> EmailChangeChallenge | None:
        challenge = db.execute(
            select(EmailChangeChallenge)
            .where(
                EmailChangeChallenge.id == challenge_id,
                EmailChangeChallenge.user_id == user_id,
            )
            .with_for_update()
        ).scalar_one_or_none()

        if challenge is None:
            return None

        now = datetime.now(UTC)

        if (
            challenge.consumed_at is not None
            or challenge.expires_at <= now
            or challenge.failed_attempts >= cls.MAX_ATTEMPTS
        ):
            return None

        expected_hash = cls._hash_code(
            user_id,
            challenge.id,
            challenge.new_email,
            code,
        )

        if not hmac.compare_digest(
            challenge.code_hash,
            expected_hash,
        ):
            challenge.failed_attempts += 1

            if challenge.failed_attempts >= cls.MAX_ATTEMPTS:
                challenge.consumed_at = now

            db.flush()
            return None

        challenge.consumed_at = now
        db.flush()
        return challenge
