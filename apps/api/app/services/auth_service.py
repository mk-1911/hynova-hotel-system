
import hashlib
import hmac
import ipaddress
from dataclasses import dataclass
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.passwords import (
    hash_password,
    password_hash_needs_rehash,
    verify_password,
)
from app.repositories.auth_repository import AuthRepository
from app.services.otp_service import OTPService


# A valid Argon2id hash keeps the unknown-user path close to the normal
# password-verification path and reduces account-enumeration timing signals.
_DUMMY_HASH = hash_password("dummy-password-never-used")


_OTP_RATE_LIMIT_ERRORS = {
    "OTP_RATE_LIMITED",
    "OTP_COOLDOWN",
    "OTP_USER_HOURLY_LIMIT",
    "OTP_IP_HOURLY_LIMIT",
}


@dataclass(frozen=True, slots=True)
class AuthResult:
    rate_limited: bool
    challenge_id: UUID | None = None
    email: str | None = None
    otp_code: str | None = None


class AuthService:
    @staticmethod
    def _hash_identifier(identifier: str) -> bytes:
        return hmac.new(
            settings.AUTH_IDENTIFIER_HASH_KEY.encode("utf-8"),
            identifier.encode("utf-8"),
            hashlib.sha256,
        ).digest()

    @staticmethod
    def _normalize_ip_address(ip_address: str | None) -> str | None:
        if ip_address is None:
            return None

        try:
            return str(ipaddress.ip_address(ip_address))
        except ValueError as exc:
            raise ValueError("Invalid IP address.") from exc

    @staticmethod
    def authenticate(
        db: Session,
        *,
        identifier: str,
        password: str,
        ip_address: str | None,
        user_agent: str | None,
    ) -> AuthResult:
        normalized_identifier = identifier.strip().lower()
        normalized_ip = AuthService._normalize_ip_address(ip_address)
        identifier_hash = AuthService._hash_identifier(
            normalized_identifier
        )

        if AuthRepository.is_rate_limited(
            db,
            identifier_hash=identifier_hash,
            ip_address=normalized_ip,
        ):
            return AuthResult(rate_limited=True)

        user = AuthRepository.get_user_by_identifier(
            db,
            normalized_identifier,
        )

        encoded_hash = (
            user.password_hash if user is not None else _DUMMY_HASH
        )
        password_valid = verify_password(password, encoded_hash)

        if user is None or not password_valid or not user.is_active:
            AuthRepository.record_attempt(
                db,
                identifier_hash=identifier_hash,
                ip_address=normalized_ip,
                was_successful=False,
                failure_reason="invalid_credentials",
            )
            return AuthResult(rate_limited=False)

        if not user.email:
            AuthRepository.record_attempt(
                db,
                identifier_hash=identifier_hash,
                ip_address=normalized_ip,
                was_successful=False,
                failure_reason="missing_email",
            )
            return AuthResult(rate_limited=False)

        if password_hash_needs_rehash(user.password_hash):
            user.password_hash = hash_password(password)

        try:
            challenge = OTPService.issue(
                db,
                user_id=user.id,
                requested_ip=normalized_ip,
            )
        except ValueError as exc:
            if str(exc) in _OTP_RATE_LIMIT_ERRORS:
                return AuthResult(rate_limited=True)
            raise

        AuthRepository.record_attempt(
            db,
            identifier_hash=identifier_hash,
            ip_address=normalized_ip,
            was_successful=True,
        )

        return AuthResult(
            rate_limited=False,
            challenge_id=challenge.challenge_id,
            email=user.email,
            otp_code=challenge.code,
        )
