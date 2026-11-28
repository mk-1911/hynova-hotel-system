
import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from sqlalchemy.orm import Session

from app.core.config import settings
from app.repositories.otp_repository import OTPRepository


@dataclass(frozen=True, slots=True)
class OTPChallenge:
    challenge_id: UUID
    code: str


class OTPService:
    @staticmethod
    def _hash_code(
        *,
        challenge_id: UUID,
        user_id: UUID,
        code: str,
    ) -> bytes:
        message = f"{challenge_id}:{user_id}:{code}".encode()

        return hmac.new(
            settings.AUTH_OTP_HASH_KEY.encode("utf-8"),
            message,
            hashlib.sha256,
        ).digest()

    @staticmethod
    def issue(
        db: Session,
        *,
        user_id: UUID,
        requested_ip: str | None,
    ) -> OTPChallenge:
        code = f"{secrets.randbelow(1_000_000):06d}"
        challenge_id = uuid4()

        code_hash = OTPService._hash_code(
            challenge_id=challenge_id,
            user_id=user_id,
            code=code,
        )

        OTPRepository.create(
            db,
            challenge_id=challenge_id,
            user_id=user_id,
            code_hash=code_hash,
            expires_at=datetime.now(UTC) + timedelta(minutes=5),
            requested_ip=requested_ip,
        )

        return OTPChallenge(
            challenge_id=challenge_id,
            code=code,
        )

    @staticmethod
    def verify(
        db: Session,
        *,
        challenge_id: UUID,
        user_id: UUID,
        code: str,
    ) -> UUID | None:
        expected_hash = OTPService._hash_code(
            challenge_id=challenge_id,
            user_id=user_id,
            code=code,
        )

        verified_user_id = OTPRepository.verify(
            db,
            challenge_id=challenge_id,
            expected_hash=expected_hash,
        )

        if verified_user_id != user_id:
            return None

        return verified_user_id

    @staticmethod
    def cancel(
        db: Session,
        challenge_id: UUID,
    ) -> None:
        OTPRepository.cancel(db, challenge_id)
