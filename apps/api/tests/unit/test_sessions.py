
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from app.core.config import settings
from app.repositories.session_repository import SessionRepository
from app.services.session_service import SessionService


@pytest.fixture
def db():
    return MagicMock()


@pytest.fixture
def active_session():
    now = datetime.now(UTC)

    return SimpleNamespace(
        id=uuid4(),
        user_id=uuid4(),
        token_hash=b"x" * 32,
        created_at=now,
        last_seen_at=now,
        expires_at=now + timedelta(hours=12),
        revoked_at=None,
    )


def test_create_session_stores_only_token_hash(db, monkeypatch):
    captured = {}

    def fake_create(db, **kwargs):
        captured.update(kwargs)
        return SimpleNamespace(id=uuid4())

    monkeypatch.setattr(SessionRepository, "create", fake_create)

    credentials = SessionService.create_session(
        db,
        user_id=uuid4(),
    )

    assert credentials.token
    assert len(credentials.token) == 43
    assert len(captured["token_hash"]) == 32
    assert captured["token_hash"] != credentials.token.encode("ascii")

    db.commit.assert_not_called()
    db.rollback.assert_not_called()
    db.refresh.assert_not_called()


def test_create_session_rejects_invalid_ip(db):
    with pytest.raises(ValueError, match="Invalid IP address"):
        SessionService.create_session(
            db,
            user_id=uuid4(),
            ip_address="not-an-ip",
        )

    db.rollback.assert_not_called()
    db.commit.assert_not_called()


def test_validate_session_accepts_valid_token(
    db,
    active_session,
    monkeypatch,
):
    monkeypatch.setattr(
        SessionRepository,
        "get_by_token_hash",
        lambda *args, **kwargs: active_session,
    )

    result = SessionService.validate_session(db, "valid-token")

    assert result is active_session
    db.commit.assert_not_called()
    db.rollback.assert_not_called()


@pytest.mark.parametrize(
    "token",
    [
        "",
        "x" * 129,
        "invalid-\N{SNOWMAN}",
        None,
    ],
)
def test_validate_session_rejects_invalid_tokens(db, token):
    assert SessionService.validate_session(db, token) is None

    db.commit.assert_not_called()
    db.rollback.assert_not_called()


def test_validate_session_rejects_revoked_session(
    db,
    active_session,
    monkeypatch,
):
    active_session.revoked_at = datetime.now(UTC)

    monkeypatch.setattr(
        SessionRepository,
        "get_by_token_hash",
        lambda *args, **kwargs: active_session,
    )

    assert SessionService.validate_session(db, "valid-token") is None

    db.commit.assert_not_called()
    db.rollback.assert_not_called()



def test_validate_session_revokes_absolutely_expired_session(
    db,
    active_session,
    monkeypatch,
):
    active_session.expires_at = datetime.now(UTC) - timedelta(seconds=1)

    monkeypatch.setattr(
        SessionRepository,
        "get_by_token_hash",
        lambda *args, **kwargs: active_session,
    )

    revoke_mock = MagicMock(return_value=True)
    monkeypatch.setattr(
        SessionRepository,
        "revoke",
        revoke_mock,
    )

    assert SessionService.validate_session(db, "valid-token") is None

    revoke_mock.assert_called_once_with(
        db,
        session_id=active_session.id,
        user_id=active_session.user_id,
    )



def test_validate_session_revokes_idle_session(
    db,
    active_session,
    monkeypatch,
):
    active_session.last_seen_at = datetime.now(UTC) - timedelta(
        minutes=settings.SESSION_IDLE_TIMEOUT_MINUTES + 1
    )

    monkeypatch.setattr(
        SessionRepository,
        "get_by_token_hash",
        lambda *args, **kwargs: active_session,
    )

    revoke_mock = MagicMock(return_value=True)
    monkeypatch.setattr(
        SessionRepository,
        "revoke",
        revoke_mock,
    )

    assert SessionService.validate_session(db, "valid-token") is None

    revoke_mock.assert_called_once_with(
        db,
        session_id=active_session.id,
        user_id=active_session.user_id,
    )



def test_validate_session_updates_activity_after_interval(
    db,
    active_session,
    monkeypatch,
):
    active_session.last_seen_at = datetime.now(UTC) - timedelta(
        minutes=settings.SESSION_ACTIVITY_UPDATE_INTERVAL_MINUTES + 1
    )

    monkeypatch.setattr(
        SessionRepository,
        "get_by_token_hash",
        lambda *args, **kwargs: active_session,
    )

    update_mock = MagicMock(return_value=True)
    monkeypatch.setattr(
        SessionRepository,
        "update_last_seen",
        update_mock,
    )

    result = SessionService.validate_session(db, "valid-token")

    assert result is active_session

    update_mock.assert_called_once_with(
        db,
        active_session.id,
        update_interval=timedelta(
            minutes=settings.SESSION_ACTIVITY_UPDATE_INTERVAL_MINUTES
        ),
        idle_timeout=timedelta(
            minutes=settings.SESSION_IDLE_TIMEOUT_MINUTES
        ),
    )

    db.expire.assert_called_once_with(
        active_session,
        ["last_seen_at"],
    )


def test_revoke_session_does_not_commit_transaction(db, monkeypatch):
    monkeypatch.setattr(
        SessionRepository,
        "revoke",
        lambda *args, **kwargs: True,
    )

    result = SessionService.revoke_session(
        db,
        session_id=uuid4(),
        user_id=uuid4(),
    )

    assert result is True
    db.commit.assert_not_called()
    db.rollback.assert_not_called()


def test_revoke_all_sessions_does_not_commit_transaction(db, monkeypatch):
    monkeypatch.setattr(
        SessionRepository,
        "revoke_all_for_user",
        lambda *args, **kwargs: 3,
    )

    result = SessionService.revoke_all_sessions(
        db,
        user_id=uuid4(),
    )

    assert result == 3
    db.commit.assert_not_called()
    db.rollback.assert_not_called()
