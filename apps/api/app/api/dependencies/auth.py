from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, Response, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.user import User
from app.services.session_service import SessionService


def _commit_or_rollback(db: Session) -> None:
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise


def _clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        key="hotel_session",
        path=settings.API_V1_PREFIX,
        secure=not settings.DEBUG,
        httponly=True,
        samesite="lax" if settings.DEBUG else "none",
    )


def get_current_user(
    response: Response,
    db: Annotated[Session, Depends(get_db)],
    session_token: Annotated[
        str | None,
        Cookie(alias="hotel_session"),
    ] = None,
) -> User:
    if not session_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    session = SessionService.validate_session(db, session_token)
    # Validation can update activity or revoke an expired session.
    _commit_or_rollback(db)

    if session is None:
        _clear_session_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session is invalid or expired.",
        )

    user = db.get(User, session.user_id)
    if user is None or not user.is_active:
        SessionService.revoke_session(
            db,
            session_id=session.id,
            user_id=session.user_id,
        )
        _commit_or_rollback(db)
        _clear_session_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    return user
