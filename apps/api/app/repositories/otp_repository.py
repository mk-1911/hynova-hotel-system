
import hashlib
import hmac
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select, text, update
from sqlalchemy.orm import Session

from app.models.login_otp_challenge import LoginOTPChallenge
from app.models.user import User


class OTPRepository:
    SEND_COOLDOWN_SECONDS = 60
    MAX_USER_SENDS_PER_HOUR = 5
    MAX_IP_SENDS_PER_HOUR = 20

    @staticmethod
    def _lock_ip_rate_limit(
        db: Session,
        ip_address: str | None,
    ) -> None:
        if not ip_address:
            return

        digest = hashlib.sha256(
            b"otp-ip-rate-limit:" + ip_address.encode("utf-8")
        ).digest()

        lock_key = int.from_bytes(
            digest[:8],
            byteorder="big",
            signed=True,
        )

        db.execute(
            text("SELECT pg_advisory_xact_lock(:lock_key)"),
            {"lock_key": lock_key},
        )

    @staticmethod
    def create(
        db: Session,
        *,
        challenge_id: UUID,
        user_id: UUID,
        code_hash: bytes,
        expires_at: datetime,
        requested_ip: str | None,
    ) -> LoginOTPChallenge:
        if len(code_hash) != 32:
            raise ValueError("OTP hash must be exactly 32 bytes.")
        if expires_at <= datetime.now(UTC):
            raise ValueError("OTP expiration must be in the future.")
        if requested_ip is not None and len(requested_ip) > 45:
            raise ValueError("IP address exceeds the database column limit.")

        # Serialize requests for the same user.
        locked_user_id = db.scalar(
            select(User.id)
            .where(User.id == user_id)
            .with_for_update()
        )

        if locked_user_id is None:
            raise ValueError("OTP_USER_NOT_FOUND")

        now = datetime.now(UTC)
        hour_ago = now - timedelta(hours=1)
        cooldown_start = now - timedelta(
            seconds=OTPRepository.SEND_COOLDOWN_SECONDS
        )

        # Serialize requests sharing the same IP.
        # This is a transaction-level lock.
        OTPRepository._lock_ip_rate_limit(db, requested_ip)

        # Enforce the per-user cooldown.
        latest_user_challenge = db.scalar(
            select(LoginOTPChallenge.created_at)
            .where(LoginOTPChallenge.user_id == user_id)
            .order_by(LoginOTPChallenge.created_at.desc())
            .limit(1)
        )

        if (
            latest_user_challenge is not None
            and latest_user_challenge > cooldown_start
        ):
            raise ValueError("OTP_RATE_LIMITED")

        # Enforce the per-user hourly limit.
        user_sends = db.scalar(
            select(func.count(LoginOTPChallenge.id)).where(
                LoginOTPChallenge.user_id == user_id,
                LoginOTPChallenge.created_at >= hour_ago,
            )
        )

        if user_sends >= OTPRepository.MAX_USER_SENDS_PER_HOUR:
            raise ValueError("OTP_RATE_LIMITED")

        # Enforce the per-IP hourly limit.
        if requested_ip:
            ip_sends = db.scalar(
                select(func.count(LoginOTPChallenge.id)).where(
                    LoginOTPChallenge.requested_ip == requested_ip,
                    LoginOTPChallenge.created_at >= hour_ago,
                )
            )

            if ip_sends >= OTPRepository.MAX_IP_SENDS_PER_HOUR:
                raise ValueError("OTP_RATE_LIMITED")

        # Only invalidate previous challenges after all limits pass.
        db.execute(
            update(LoginOTPChallenge)
            .where(
                LoginOTPChallenge.user_id == user_id,
                LoginOTPChallenge.consumed_at.is_(None),
            )
            .values(consumed_at=now)
        )

        challenge = LoginOTPChallenge(
            id=challenge_id,
            user_id=user_id,
            code_hash=code_hash,
            expires_at=expires_at,
            requested_ip=requested_ip,
        )

        db.add(challenge)
        db.flush()

        return challenge

    @staticmethod
    def verify(
        db: Session,
        *,
        challenge_id: UUID,
        expected_hash: bytes,
    ) -> UUID | None:
        if len(expected_hash) != 32:
            return None
        challenge = db.scalar(
            select(LoginOTPChallenge)
            .where(LoginOTPChallenge.id == challenge_id)
            .with_for_update()
        )

        if challenge is None:
            return None

        now = datetime.now(UTC)

        if (
            challenge.consumed_at is not None
            or challenge.expires_at <= now
            or challenge.failed_attempts >= 5
        ):
            return None

        if not hmac.compare_digest(
            challenge.code_hash,
            expected_hash,
        ):
            challenge.failed_attempts += 1

            if challenge.failed_attempts >= 5:
                challenge.consumed_at = now

            return None

        challenge.consumed_at = now
        return challenge.user_id

    @staticmethod
    def cancel(
        db: Session,
        challenge_id: UUID,
    ) -> None:
        db.execute(
            update(LoginOTPChallenge)
            .where(
                LoginOTPChallenge.id == challenge_id,
                LoginOTPChallenge.consumed_at.is_(None),
            )
            .values(consumed_at=datetime.now(UTC))
        )
