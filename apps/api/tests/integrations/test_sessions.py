
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.core.config import settings
from app.models.user_session import UserSession
from app.services.session_service import SessionService


def test_session_creation_can_be_rolled_back(db_session, test_user):
    user_id = getattr(test_user, "id", test_user)

    credentials = SessionService.create_session(
        db_session,
        user_id=user_id,
    )

    token_hash = credentials.session.token_hash

    created_session = db_session.scalar(
        select(UserSession).where(
            UserSession.token_hash == token_hash
        )
    )

    assert created_session is not None

    db_session.rollback()

    rolled_back_session = db_session.scalar(
        select(UserSession).where(
            UserSession.token_hash == token_hash
        )
    )

    assert rolled_back_session is None


def test_session_revocation_can_be_rolled_back(db_session, test_user):
    user_id = getattr(test_user, "id", test_user)

    credentials = SessionService.create_session(
        db_session,
        user_id=user_id,
    )

    session_id = credentials.session.id

    # Persist setup inside the outer test transaction.
    db_session.commit()

    revoked = SessionService.revoke_session(
        db_session,
        session_id=session_id,
        user_id=user_id,
    )

    assert revoked is True

    db_session.expire_all()

    revoked_session = db_session.get(UserSession, session_id)

    assert revoked_session is not None
    assert revoked_session.revoked_at is not None

    # Roll back only the revocation savepoint.
    db_session.rollback()
    db_session.expire_all()

    restored_session = db_session.get(UserSession, session_id)

    assert restored_session is not None
    assert restored_session.revoked_at is None



def test_expired_session_is_rejected_and_revoked(db_session, test_user):
    user_id = getattr(test_user, "id", test_user)

    credentials = SessionService.create_session(
        db_session,
        user_id=user_id,
    )

    session_id = credentials.session.id

    expired_at = datetime.now(UTC) - timedelta(seconds=1)
    created_at = expired_at - timedelta(hours=1)

    db_session.execute(
        update(UserSession)
        .where(UserSession.id == session_id)
        .values(
            created_at=created_at,
            last_seen_at=created_at,
            expires_at=expired_at,
        )
    )

    db_session.expire_all()

    result = SessionService.validate_session(
        db_session,
        credentials.token,
    )

    assert result is None

    db_session.expire_all()

    expired_session = db_session.get(UserSession, session_id)

    assert expired_session is not None
    assert expired_session.revoked_at is not None



def test_idle_session_is_rejected_and_revoked(db_session, test_user):
    user_id = getattr(test_user, "id", test_user)

    credentials = SessionService.create_session(
        db_session,
        user_id=user_id,
    )

    session_id = credentials.session.id

    idle_timestamp = datetime.now(UTC) - timedelta(
        minutes=settings.SESSION_IDLE_TIMEOUT_MINUTES + 1
    )

    db_session.execute(
        update(UserSession)
        .where(UserSession.id == session_id)
        .values(last_seen_at=idle_timestamp)
    )

    db_session.expire_all()

    result = SessionService.validate_session(
        db_session,
        credentials.token,
    )

    assert result is None

    db_session.expire_all()

    idle_session = db_session.get(UserSession, session_id)

    assert idle_session is not None
    assert idle_session.revoked_at is not None


def test_session_activity_is_updated_after_interval(
    db_session,
    test_user,
):
    update_interval = timedelta(
        minutes=settings.SESSION_ACTIVITY_UPDATE_INTERVAL_MINUTES
    )

    idle_timeout = timedelta(
        minutes=settings.SESSION_IDLE_TIMEOUT_MINUTES
    )

    if update_interval >= idle_timeout:
        pytest.fail(
            "Session activity update interval must be shorter "
            "than the idle timeout."
        )

    user_id = getattr(test_user, "id", test_user)

    credentials = SessionService.create_session(
        db_session,
        user_id=user_id,
    )

    session_id = credentials.session.id

    previous_last_seen = datetime.now(UTC) - (
        update_interval + timedelta(seconds=2)
    )

    db_session.execute(
        update(UserSession)
        .where(UserSession.id == session_id)
        .values(last_seen_at=previous_last_seen)
    )

    db_session.expire_all()

    result = SessionService.validate_session(
        db_session,
        credentials.token,
    )

    assert result is not None

    db_session.expire_all()

    updated_session = db_session.get(UserSession, session_id)

    assert updated_session is not None
    assert updated_session.last_seen_at > previous_last_seen
    assert updated_session.revoked_at is None
