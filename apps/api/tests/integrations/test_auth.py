from sqlalchemy import select, text

from app.core.config import settings
from app.core.passwords import hash_password
from app.models.login_otp_challenge import LoginOTPChallenge
from app.models.user import User
from app.services.auth_service import AuthService
from app.services.otp_service import OTPService


def _prepare_user(db_session, user_id, password):
    user = db_session.get(User, user_id)
    user.password_hash = hash_password(password)
    db_session.flush()
    return user


def test_valid_credentials_issue_and_consume_one_time_otp(
    db_session,
    test_user,
):
    user_id = getattr(test_user, "id", test_user)
    password = "Correct-Integration-Password-2026!"
    user = _prepare_user(db_session, user_id, password)

    result = AuthService.authenticate(
        db_session,
        identifier=user.username,
        password=password,
        ip_address="192.0.2.40",
        user_agent="integration-test",
    )

    assert result.rate_limited is False
    assert result.challenge_id is not None
    assert result.email == user.email
    assert result.otp_code is not None
    assert len(result.otp_code) == 6
    assert result.otp_code.isdigit()

    challenge = db_session.scalar(
        select(LoginOTPChallenge).where(
            LoginOTPChallenge.id == result.challenge_id
        )
    )
    assert challenge is not None
    assert challenge.user_id == user_id
    assert challenge.consumed_at is None
    assert challenge.failed_attempts == 0
    assert challenge.code_hash != result.otp_code.encode("ascii")

    verified_user_id = OTPService.verify(
        db_session,
        challenge_id=result.challenge_id,
        user_id=user_id,
        code=result.otp_code,
    )
    assert verified_user_id == user_id

    # The challenge has been consumed; replaying the same code is rejected.
    replayed_user_id = OTPService.verify(
        db_session,
        challenge_id=result.challenge_id,
        user_id=user_id,
        code=result.otp_code,
    )
    assert replayed_user_id is None


def test_wrong_password_is_recorded_without_creating_otp(
    db_session,
    test_user,
):
    user_id = getattr(test_user, "id", test_user)
    user = _prepare_user(
        db_session,
        user_id,
        "Correct-Integration-Password-2026!",
    )

    result = AuthService.authenticate(
        db_session,
        identifier=user.username,
        password="incorrect-password",
        ip_address="192.0.2.41",
        user_agent="integration-test",
    )

    assert result.rate_limited is False
    assert result.challenge_id is None
    assert result.otp_code is None

    attempts = db_session.execute(
        text(
            f"""
            SELECT was_successful, failure_reason
            FROM {settings.DB_SCHEMA}.login_attempts
            WHERE identifier_hash = :identifier_hash
            """
        ),
        {
            "identifier_hash": AuthService._hash_identifier(
                user.username.strip().lower()
            )
        },
    ).all()

    assert len(attempts) == 1
    assert attempts[0].was_successful is False
    assert attempts[0].failure_reason == "invalid_credentials"

    challenge_count = db_session.scalar(
        select(LoginOTPChallenge.id).where(
            LoginOTPChallenge.user_id == user_id
        )
    )
    assert challenge_count is None


def test_login_failure_limit_blocks_subsequent_correct_password(
    db_session,
    test_user,
):
    user_id = getattr(test_user, "id", test_user)
    user = _prepare_user(
        db_session,
        user_id,
        "Correct-Integration-Password-2026!",
    )
    identifier = user.username

    for _ in range(settings.AUTH_LOGIN_MAX_ATTEMPTS):
        failed_result = AuthService.authenticate(
            db_session,
            identifier=identifier,
            password="wrong-password",
            ip_address=None,
            user_agent=None,
        )
        assert failed_result.rate_limited is False
        assert failed_result.challenge_id is None

    blocked_result = AuthService.authenticate(
        db_session,
        identifier=identifier,
        password="Correct-Integration-Password-2026!",
        ip_address=None,
        user_agent=None,
    )

    assert blocked_result.rate_limited is True
    assert blocked_result.challenge_id is None


def test_five_incorrect_otp_attempts_consume_the_challenge(
    db_session,
    test_user,
):
    user_id = getattr(test_user, "id", test_user)
    password = "Correct-Integration-Password-2026!"
    user = _prepare_user(db_session, user_id, password)

    result = AuthService.authenticate(
        db_session,
        identifier=user.username,
        password=password,
        ip_address=None,
        user_agent=None,
    )
    assert result.challenge_id is not None

    for _ in range(5):
        verified_user_id = OTPService.verify(
            db_session,
            challenge_id=result.challenge_id,
            user_id=user_id,
            code="000000" if result.otp_code != "000000" else "000001",
        )
        assert verified_user_id is None

    challenge = db_session.get(LoginOTPChallenge, result.challenge_id)
    assert challenge is not None
    assert challenge.failed_attempts == 5
    assert challenge.consumed_at is not None

    correct_code_after_lockout = OTPService.verify(
        db_session,
        challenge_id=result.challenge_id,
        user_id=user_id,
        code=result.otp_code,
    )
    assert correct_code_after_lockout is None


def test_ip_failure_limit_applies_across_different_identifiers(
    db_session,
    test_user,
):
    user_id = getattr(test_user, "id", test_user)
    user = _prepare_user(
        db_session,
        user_id,
        "Correct-Integration-Password-2026!",
    )
    shared_ip = "192.0.2.99"

    for index in range(settings.AUTH_LOGIN_MAX_ATTEMPTS):
        result = AuthService.authenticate(
            db_session,
            identifier=f"unknown-account-{index}@example.test",
            password="wrong-password",
            ip_address=shared_ip,
            user_agent=None,
        )
        assert result.rate_limited is False
        assert result.challenge_id is None

    blocked_result = AuthService.authenticate(
        db_session,
        identifier=user.username,
        password="Correct-Integration-Password-2026!",
        ip_address=shared_ip,
        user_agent=None,
    )

    assert blocked_result.rate_limited is True
    assert blocked_result.challenge_id is None
