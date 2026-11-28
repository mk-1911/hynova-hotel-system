from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from app.repositories.auth_repository import AuthRepository
from app.services.auth_service import AuthResult, AuthService
from app.services.otp_service import OTPChallenge


@pytest.fixture
def db():
    return MagicMock()


@pytest.fixture
def active_user():
    return SimpleNamespace(
        id=uuid4(),
        username="operator@example.test",
        email="operator@example.test",
        password_hash="argon2id-hash",
        is_active=True,
    )


def _allow_login(monkeypatch):
    monkeypatch.setattr(
        AuthRepository,
        "is_rate_limited",
        lambda *_args, **_kwargs: False,
    )


def test_authenticate_normalizes_identifier_and_issues_otp(
    db,
    active_user,
    monkeypatch,
):
    _allow_login(monkeypatch)
    challenge = OTPChallenge(uuid4(), "042731")
    looked_up = {}
    recorded = {}

    def get_user(_db, identifier):
        looked_up["identifier"] = identifier
        return active_user

    monkeypatch.setattr(AuthRepository, "get_user_by_identifier", get_user)
    monkeypatch.setattr(
        AuthRepository,
        "record_attempt",
        lambda _db, **kwargs: recorded.update(kwargs),
    )
    monkeypatch.setattr(
        "app.services.auth_service.verify_password",
        lambda password, encoded_hash: (
            password == "correct-password"
            and encoded_hash == active_user.password_hash
        ),
    )
    monkeypatch.setattr(
        "app.services.auth_service.password_hash_needs_rehash",
        lambda _encoded_hash: False,
    )
    monkeypatch.setattr(
        "app.services.auth_service.OTPService.issue",
        lambda *_args, **_kwargs: challenge,
    )

    result = AuthService.authenticate(
        db,
        identifier="  OPERATOR@EXAMPLE.TEST ",
        password="correct-password",
        ip_address="192.0.2.10",
        user_agent="unit-test",
    )

    assert result == AuthResult(
        rate_limited=False,
        challenge_id=challenge.challenge_id,
        email=active_user.email,
        otp_code="042731",
    )
    assert looked_up["identifier"] == "operator@example.test"
    assert recorded["was_successful"] is True
    assert recorded.get("failure_reason") is None
    assert recorded["ip_address"] == "192.0.2.10"


def test_rate_limited_login_stops_before_user_lookup_or_password_check(
    db,
    monkeypatch,
):
    monkeypatch.setattr(
        AuthRepository,
        "is_rate_limited",
        lambda *_args, **_kwargs: True,
    )
    lookup = MagicMock()
    verify = MagicMock()
    monkeypatch.setattr(AuthRepository, "get_user_by_identifier", lookup)
    monkeypatch.setattr(
        "app.services.auth_service.verify_password",
        verify,
    )

    result = AuthService.authenticate(
        db,
        identifier="operator",
        password="password",
        ip_address=None,
        user_agent=None,
    )

    assert result == AuthResult(rate_limited=True)
    lookup.assert_not_called()
    verify.assert_not_called()


def test_unknown_user_uses_dummy_hash_and_records_generic_failure(
    db,
    monkeypatch,
):
    _allow_login(monkeypatch)
    recorded = {}
    verified_hashes = []

    monkeypatch.setattr(
        AuthRepository,
        "get_user_by_identifier",
        lambda *_args, **_kwargs: None,
    )
    monkeypatch.setattr(
        "app.services.auth_service.verify_password",
        lambda _password, encoded_hash: (
            verified_hashes.append(encoded_hash) or False
        ),
    )
    monkeypatch.setattr(
        AuthRepository,
        "record_attempt",
        lambda _db, **kwargs: recorded.update(kwargs),
    )

    result = AuthService.authenticate(
        db,
        identifier="missing-user",
        password="wrong-password",
        ip_address=None,
        user_agent=None,
    )

    assert result == AuthResult(rate_limited=False)
    assert len(verified_hashes) == 1
    assert verified_hashes[0]
    assert recorded["was_successful"] is False
    assert recorded["failure_reason"] == "invalid_credentials"


def test_inactive_user_is_rejected_even_with_correct_password(
    db,
    active_user,
    monkeypatch,
):
    _allow_login(monkeypatch)
    active_user.is_active = False
    recorded = {}
    issue = MagicMock()

    monkeypatch.setattr(
        AuthRepository,
        "get_user_by_identifier",
        lambda *_args, **_kwargs: active_user,
    )
    monkeypatch.setattr(
        "app.services.auth_service.verify_password",
        lambda *_args, **_kwargs: True,
    )
    monkeypatch.setattr(
        AuthRepository,
        "record_attempt",
        lambda _db, **kwargs: recorded.update(kwargs),
    )
    monkeypatch.setattr("app.services.auth_service.OTPService.issue", issue)

    result = AuthService.authenticate(
        db,
        identifier="operator",
        password="correct-password",
        ip_address=None,
        user_agent=None,
    )

    assert result == AuthResult(rate_limited=False)
    assert recorded["failure_reason"] == "invalid_credentials"
    issue.assert_not_called()


def test_user_without_email_cannot_start_password_only_login(
    db,
    active_user,
    monkeypatch,
):
    _allow_login(monkeypatch)
    active_user.email = None
    recorded = {}
    issue = MagicMock()

    monkeypatch.setattr(
        AuthRepository,
        "get_user_by_identifier",
        lambda *_args, **_kwargs: active_user,
    )
    monkeypatch.setattr(
        "app.services.auth_service.verify_password",
        lambda *_args, **_kwargs: True,
    )
    monkeypatch.setattr(
        "app.services.auth_service.password_hash_needs_rehash",
        lambda _encoded_hash: False,
    )
    monkeypatch.setattr(
        AuthRepository,
        "record_attempt",
        lambda _db, **kwargs: recorded.update(kwargs),
    )
    monkeypatch.setattr("app.services.auth_service.OTPService.issue", issue)

    result = AuthService.authenticate(
        db,
        identifier="operator",
        password="correct-password",
        ip_address=None,
        user_agent=None,
    )

    assert result == AuthResult(rate_limited=False)
    assert recorded["failure_reason"] == "missing_email"
    issue.assert_not_called()


@pytest.mark.parametrize(
    "limit_code",
    [
        "OTP_COOLDOWN",
        "OTP_USER_HOURLY_LIMIT",
        "OTP_IP_HOURLY_LIMIT",
    ],
)
def test_otp_send_limits_are_reported_as_rate_limited(
    db,
    active_user,
    monkeypatch,
    limit_code,
):
    _allow_login(monkeypatch)
    monkeypatch.setattr(
        AuthRepository,
        "get_user_by_identifier",
        lambda *_args, **_kwargs: active_user,
    )
    monkeypatch.setattr(
        "app.services.auth_service.verify_password",
        lambda *_args, **_kwargs: True,
    )
    monkeypatch.setattr(
        "app.services.auth_service.password_hash_needs_rehash",
        lambda _encoded_hash: False,
    )

    def raise_limit(*_args, **_kwargs):
        raise ValueError(limit_code)

    monkeypatch.setattr(
        "app.services.auth_service.OTPService.issue",
        raise_limit,
    )

    result = AuthService.authenticate(
        db,
        identifier="operator",
        password="correct-password",
        ip_address=None,
        user_agent=None,
    )

    assert result == AuthResult(rate_limited=True)


def test_authenticate_rejects_malformed_ip_before_database_access(db):
    with pytest.raises(ValueError, match="Invalid IP address"):
        AuthService.authenticate(
            db,
            identifier="operator",
            password="password",
            ip_address="not-an-ip-address",
            user_agent=None,
        )

    db.execute.assert_not_called()


def test_identifier_hash_is_fixed_length_and_not_plaintext():
    raw_identifier = "operator@example.test"
    digest = AuthService._hash_identifier(raw_identifier)

    assert len(digest) == 32
    assert digest != raw_identifier.encode("utf-8")


def test_rate_limit_lock_keys_are_acquired_in_stable_order(db, monkeypatch):
    generated_keys = iter([20, -10])
    monkeypatch.setattr(
        AuthRepository,
        "_rate_limit_lock_key",
        lambda *_args, **_kwargs: next(generated_keys),
    )

    AuthRepository._lock_rate_limit_keys(
        db,
        identifier_hash=b"i" * 32,
        ip_address="192.0.2.20",
    )

    assert [
        call.args[1]["lock_key"] for call in db.execute.call_args_list
    ] == [-10, 20]


def _load_auth_modules(monkeypatch):
    import sys
    import types

    # These unit tests call route functions directly; no database engine is
    # needed. Stub only the dependency module's get_db import to avoid opening
    # a real PostgreSQL driver/connection during unit-test collection.
    db_module = types.ModuleType("app.db.session")
    db_module.get_db = lambda: None
    monkeypatch.setitem(sys.modules, "app.db.session", db_module)

    from app.api.dependencies import auth as dependency_module
    from app.api.v1 import auth as auth_module

    return auth_module, dependency_module


def _request(client_host="192.0.2.55"):
    from starlette.requests import Request

    return Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/api/v1/auth/login",
            "headers": [(b"user-agent", b"auth-unit-test")],
            "client": (client_host, 12345),
            "server": ("testserver", 80),
            "scheme": "http",
            "query_string": b"",
        }
    )


def test_login_endpoint_sends_otp_only_after_authentication(
    db,
    monkeypatch,
):
    auth_module, _ = _load_auth_modules(monkeypatch)
    login = auth_module.login
    from app.schemas.auth import LoginRequest

    challenge_id = uuid4()
    auth_result = AuthResult(
        rate_limited=False,
        challenge_id=challenge_id,
        email="operator@example.test",
        otp_code="123456",
    )
    monkeypatch.setattr(
        "app.api.v1.auth.AuthService.authenticate",
        lambda *_args, **_kwargs: auth_result,
    )
    send_email = MagicMock()
    monkeypatch.setattr(
        "app.api.v1.auth.EmailService.send_login_otp",
        send_email,
    )

    response = login(
        LoginRequest(
            identifier="operator",
            password="correct-password",
        ),
        _request(),
        db,
    )

    assert response.challenge_id == challenge_id
    assert response.authenticated is False
    db.commit.assert_called_once()
    send_email.assert_called_once_with(
        recipient="operator@example.test",
        code="123456",
    )


def test_login_endpoint_does_not_send_email_when_credentials_fail(
    db,
    monkeypatch,
):
    from fastapi import HTTPException

    auth_module, _ = _load_auth_modules(monkeypatch)
    login = auth_module.login
    from app.schemas.auth import LoginRequest

    monkeypatch.setattr(
        "app.api.v1.auth.AuthService.authenticate",
        lambda *_args, **_kwargs: AuthResult(rate_limited=False),
    )
    send_email = MagicMock()
    monkeypatch.setattr(
        "app.api.v1.auth.EmailService.send_login_otp",
        send_email,
    )

    with pytest.raises(HTTPException) as error:
        login(
            LoginRequest(identifier="operator", password="wrong"),
            _request(),
            db,
        )

    assert error.value.status_code == 401
    db.commit.assert_called_once()
    send_email.assert_not_called()


def test_login_endpoint_cancels_challenge_when_email_delivery_fails(
    db,
    monkeypatch,
):
    from fastapi import HTTPException

    auth_module, _ = _load_auth_modules(monkeypatch)
    login = auth_module.login
    from app.schemas.auth import LoginRequest
    from app.services.email_service import EmailDeliveryError

    challenge_id = uuid4()
    monkeypatch.setattr(
        "app.api.v1.auth.AuthService.authenticate",
        lambda *_args, **_kwargs: AuthResult(
            rate_limited=False,
            challenge_id=challenge_id,
            email="operator@example.test",
            otp_code="123456",
        ),
    )
    monkeypatch.setattr(
        "app.api.v1.auth.EmailService.send_login_otp",
        MagicMock(side_effect=EmailDeliveryError("provider unavailable")),
    )
    cancel = MagicMock()
    monkeypatch.setattr("app.api.v1.auth.OTPService.cancel", cancel)

    with pytest.raises(HTTPException) as error:
        login(
            LoginRequest(identifier="operator", password="correct-password"),
            _request(),
            db,
        )

    assert error.value.status_code == 503
    cancel.assert_called_once_with(db, challenge_id)
    assert db.commit.call_count == 2


def test_verify_otp_creates_session_and_sets_http_only_cookie(
    db,
    monkeypatch,
):
    from types import SimpleNamespace

    from fastapi import Response

    auth_module, _ = _load_auth_modules(monkeypatch)
    verify_otp = auth_module.verify_otp
    from app.schemas.auth import OTPVerifyRequest

    user_id = uuid4()
    challenge = SimpleNamespace(user_id=user_id)
    user = SimpleNamespace(id=user_id, is_active=True)
    credentials = SimpleNamespace(token="a" * 43)
    db.scalar.side_effect = [challenge, user]
    monkeypatch.setattr(
        "app.api.v1.auth.OTPService.verify",
        lambda *_args, **_kwargs: user_id,
    )
    create_session = MagicMock(return_value=credentials)
    monkeypatch.setattr(
        "app.api.v1.auth.SessionService.create_session",
        create_session,
    )
    response = Response()

    result = verify_otp(
        OTPVerifyRequest(challenge_id=uuid4(), code="123456"),
        _request(),
        response,
        db,
    )

    assert result.authenticated is True
    create_session.assert_called_once()
    assert db.commit.call_count == 1
    cookie = response.headers["set-cookie"]
    assert "hotel_session=" in cookie
    assert "HttpOnly" in cookie
    from app.core.config import settings
    if settings.DEBUG:
        assert "SameSite=lax" in cookie
    else:
        # The Vercel frontend and API are cross-site in production; None+Secure
        # is required for the existing HTTP-only session cookie to be sent.
        assert "SameSite=none" in cookie
        assert "Secure" in cookie
    assert "Path=/api/v1" in cookie


def test_invalid_otp_attempt_is_committed_and_never_creates_session(
    db,
    monkeypatch,
):
    from types import SimpleNamespace

    from fastapi import HTTPException, Response

    auth_module, _ = _load_auth_modules(monkeypatch)
    verify_otp = auth_module.verify_otp
    from app.schemas.auth import OTPVerifyRequest

    user_id = uuid4()
    db.scalar.side_effect = [
        SimpleNamespace(user_id=user_id),
        SimpleNamespace(id=user_id, is_active=True),
    ]
    monkeypatch.setattr(
        "app.api.v1.auth.OTPService.verify",
        lambda *_args, **_kwargs: None,
    )
    create_session = MagicMock()
    monkeypatch.setattr(
        "app.api.v1.auth.SessionService.create_session",
        create_session,
    )

    with pytest.raises(HTTPException) as error:
        verify_otp(
            OTPVerifyRequest(challenge_id=uuid4(), code="000000"),
            _request(),
            Response(),
            db,
        )

    assert error.value.status_code == 401
    db.commit.assert_called_once()
    create_session.assert_not_called()


def test_logout_revokes_session_and_clears_cookie(db, monkeypatch):
    from types import SimpleNamespace

    from fastapi import Response

    auth_module, _ = _load_auth_modules(monkeypatch)
    logout = auth_module.logout

    session = SimpleNamespace(id=uuid4(), user_id=uuid4())
    monkeypatch.setattr(
        "app.api.v1.auth.SessionService.validate_session",
        lambda *_args, **_kwargs: session,
    )
    revoke = MagicMock(return_value=True)
    monkeypatch.setattr(
        "app.api.v1.auth.SessionService.revoke_session",
        revoke,
    )
    response = Response()

    result = logout(response, db, "valid-session-token")

    assert result.status_code == 204
    revoke.assert_called_once_with(
        db,
        session_id=session.id,
        user_id=session.user_id,
    )
    db.commit.assert_called_once()
    assert "hotel_session=\"\"" in response.headers["set-cookie"]
    assert "Max-Age=0" in response.headers["set-cookie"]


def test_logout_is_idempotent_for_invalid_cookie(db, monkeypatch):
    from fastapi import Response

    auth_module, _ = _load_auth_modules(monkeypatch)
    logout = auth_module.logout

    monkeypatch.setattr(
        "app.api.v1.auth.SessionService.validate_session",
        lambda *_args, **_kwargs: None,
    )
    response = Response()

    result = logout(response, db, "invalid-token")

    assert result.status_code == 204
    db.commit.assert_called_once()
    assert "Max-Age=0" in response.headers["set-cookie"]


def test_current_user_dependency_revokes_session_for_inactive_account(
    db,
    monkeypatch,
):
    from types import SimpleNamespace

    from fastapi import HTTPException, Response

    _, dependency_module = _load_auth_modules(monkeypatch)
    get_current_user = dependency_module.get_current_user

    session = SimpleNamespace(id=uuid4(), user_id=uuid4())
    monkeypatch.setattr(
        "app.api.dependencies.auth.SessionService.validate_session",
        lambda *_args, **_kwargs: session,
    )
    db.get.return_value = SimpleNamespace(is_active=False)
    revoke = MagicMock(return_value=True)
    monkeypatch.setattr(
        "app.api.dependencies.auth.SessionService.revoke_session",
        revoke,
    )
    response = Response()

    with pytest.raises(HTTPException) as error:
        get_current_user(response, db, "valid-session-token")

    assert error.value.status_code == 401
    revoke.assert_called_once_with(
        db,
        session_id=session.id,
        user_id=session.user_id,
    )
    assert db.commit.call_count == 2
    assert "Max-Age=0" in response.headers["set-cookie"]


def test_identifier_lookup_fails_closed_when_username_and_email_collide(db):
    first_user = object()
    second_user = object()
    db.scalars.return_value.all.return_value = [first_user, second_user]

    assert AuthRepository.get_user_by_identifier(
        db,
        "collision@example.test",
    ) is None


def test_identifier_lookup_returns_the_only_matching_user(db):
    user = object()
    db.scalars.return_value.all.return_value = [user]

    assert AuthRepository.get_user_by_identifier(
        db,
        "operator@example.test",
    ) is user
