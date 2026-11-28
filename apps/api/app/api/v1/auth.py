import ipaddress
import logging
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models.email_change_challenge import EmailChangeChallenge
from app.models.account_change_challenge import AccountChangeChallenge
from app.schemas.auth import (
    EmailChangeRequest,
    EmailChangeVerifyRequest,
)
from app.services.email_change_service import EmailChangeService
from app.services.account_change_service import AccountChangeService

from fastapi import (
    APIRouter,
    Cookie,
    Depends,
    File,
    HTTPException,
    Request,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_current_user
from app.api.dependencies.tenant import TenantContext, get_tenant_context
from app.core.config import API_ROOT, settings
from app.core.passwords import hash_password, verify_password
from app.db.session import get_db
from app.models.login_otp_challenge import LoginOTPChallenge
from app.models.user import User
from app.models.user_session import UserSession
from app.repositories.auth_repository import AuthRepository
from app.repositories.password_reset_repository import PasswordResetRepository
from app.schemas.auth import (
    ChangePasswordRequest,
    AccountChangeRequest,
    AccountChangeVerifyRequest,
    CurrentUserResponse,
    LoginRequest,
    LoginResponse,
    OTPVerifyRequest,
    OTPVerifyResponse,
    PasswordResetCompleteRequest,
    PasswordResetRequest,
    PasswordResetResponse,
    ProfileUpdateRequest,
    UserSessionResponse,
)
from app.services.auth_service import AuthService
from app.services.email_service import EmailDeliveryError, EmailService
from app.services.otp_service import OTPService
from app.services.password_reset_service import PasswordResetService
from app.services.session_service import SessionService
from app.services.avatar_storage import SupabaseAvatarStorage, AvatarStorageError

router = APIRouter()
logger = logging.getLogger(__name__)

AVATAR_DIR = API_ROOT / "uploads" / "avatars"
MAX_AVATAR_BYTES = 2 * 1024 * 1024  # 2 MB
ALLOWED_AVATAR_EXTS = ("png", "jpg", "webp")


def _find_avatar_file(user_id: UUID) -> tuple[Path, str] | None:
    if not AVATAR_DIR.exists():
        return None
    for ext, mime in (("png", "image/png"), ("jpg", "image/jpeg"), ("webp", "image/webp")):
        candidate = (AVATAR_DIR / f"{user_id}.{ext}").resolve()
        if candidate.parent == AVATAR_DIR.resolve() and candidate.is_file():
            return candidate, mime
    return None


def _detect_image_type(data: bytes) -> tuple[str, str] | None:
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png", "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg", "image/jpeg"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp", "image/webp"
    return None


def _serialize_user(user: User, request: Request, tenant: TenantContext | None = None) -> CurrentUserResponse:
    found = _find_avatar_file(user.id)
    has_avatar = bool(user.avatar_url) or found is not None
    avatar_url = (
        f"{str(request.base_url).rstrip('/')}{settings.API_V1_PREFIX}/auth/me/avatar"
        if has_avatar
        else None
    )
    return CurrentUserResponse(
        id=user.id,
        username=user.username,
        email=user.email,
        first_name=user.first_name,
        last_name=user.last_name,
        phone=user.phone,
        has_avatar=has_avatar,
        avatar_url=avatar_url,
        role_code=tenant.role_code if tenant else None,
        permissions=sorted(tenant.permissions) if tenant else [],
        organization_id=tenant.organization_id if tenant else None,
        branch_id=tenant.branch_id if tenant else None,
    )


def _client_ip(request: Request) -> str | None:
    """Return only a valid peer IP; forwarded headers are deliberately ignored."""
    if request.client is None:
        return None
    try:
        return str(ipaddress.ip_address(request.client.host))
    except ValueError:
        return None


def _client_user_agent(request: Request) -> str | None:
    user_agent = request.headers.get("user-agent")
    return user_agent[:512] if user_agent else None


def _commit_or_rollback(db: Session) -> None:
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise


def _revoke_other_sessions(db: Session, *, user_id: UUID, current_token: str | None) -> None:
    active = SessionService.validate_session(db, current_token) if current_token else None
    sessions = db.scalars(
        select(UserSession).where(
            UserSession.user_id == user_id,
            UserSession.revoked_at.is_(None),
        )
    ).all()
    for session in sessions:
        if active is None or session.id != active.id:
            SessionService.revoke_session(db, session_id=session.id, user_id=user_id)


def _clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        key="hotel_session",
        path=settings.API_V1_PREFIX,
        secure=not settings.DEBUG,
        httponly=True,
        samesite="lax" if settings.DEBUG else "none",
    )


@router.post(
    "/auth/login",
    response_model=LoginResponse,
    tags=["Authentication"],
)
def login(
    payload: LoginRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
) -> LoginResponse:
    result = AuthService.authenticate(
        db,
        identifier=payload.identifier,
        password=payload.password,
        ip_address=_client_ip(request),
        user_agent=_client_user_agent(request),
    )

    # Persist rate-limit records and OTP challenge before calling Brevo.
    _commit_or_rollback(db)

    if result.rate_limited:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many login attempts. Please try again later.",
        )

    if (
        result.challenge_id is None
        or result.email is None
        or result.otp_code is None
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username/email or password.",
        )

    try:
        EmailService.send_login_otp(
            recipient=result.email,
            code=result.otp_code,
        )
    except EmailDeliveryError:
        OTPService.cancel(db, result.challenge_id)
        _commit_or_rollback(db)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to send verification email. Please try again later.",
        ) from None

    return LoginResponse(
        authenticated=False,
        challenge_required=True,
        challenge_id=result.challenge_id,
    )


@router.post(
    "/auth/verify-otp",
    response_model=OTPVerifyResponse,
    tags=["Authentication"],
)
def verify_otp(
    payload: OTPVerifyRequest,
    request: Request,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
) -> OTPVerifyResponse:
    challenge = db.scalar(
        select(LoginOTPChallenge).where(
            LoginOTPChallenge.id == payload.challenge_id
        )
    )
    if challenge is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired verification code.",
        )

    user = db.scalar(
        select(User)
        .where(User.id == challenge.user_id)
        .with_for_update()
    )
    if user is None or not user.is_active:
        OTPService.cancel(db, payload.challenge_id)
        _commit_or_rollback(db)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired verification code.",
        )

    verified_user_id = OTPService.verify(
        db,
        challenge_id=payload.challenge_id,
        user_id=user.id,
        code=payload.code,
    )
    if verified_user_id is None:
        # Failed-attempt increments must commit or the OTP limit is bypassable.
        _commit_or_rollback(db)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired verification code.",
        )

    credentials = SessionService.create_session(
        db,
        user_id=verified_user_id,
        ip_address=_client_ip(request),
        user_agent=_client_user_agent(request),
    )

    # OTP consumption and session creation are atomic: both commit or neither.
    _commit_or_rollback(db)

    response.set_cookie(
        key="hotel_session",
        value=credentials.token,
        httponly=True,
        secure=not settings.DEBUG,
        samesite="lax" if settings.DEBUG else "none",
        max_age=settings.SESSION_ABSOLUTE_TIMEOUT_HOURS * 3600,
        path=settings.API_V1_PREFIX,
    )
    return OTPVerifyResponse(authenticated=True)


@router.get(
    "/auth/me",
    response_model=CurrentUserResponse,
    tags=["Authentication"],
)
def get_me(
    request: Request,
    current_user: Annotated[User, Depends(get_current_user)],
    tenant: Annotated[TenantContext, Depends(get_tenant_context)],
) -> CurrentUserResponse:
    return _serialize_user(current_user, request, tenant)


@router.patch(
    "/auth/me",
    response_model=CurrentUserResponse,
    tags=["Authentication"],
)
def update_me(
    request: Request,
    payload: ProfileUpdateRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> CurrentUserResponse:
    user = db.get(User, current_user.id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    user.first_name = payload.first_name
    user.last_name = payload.last_name
    if (
        payload.email is not None
        and payload.email.strip().lower() != (user.email or "").lower()
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "EMAIL_CHANGE_VERIFICATION_REQUIRED",
                "message": "Request email verification before changing your email.",
            },
        )

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That email address is already registered to another account.",
        ) from exc

    db.refresh(user)
    return _serialize_user(user, request)


@router.post(
    "/auth/change-password",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["Authentication"],
)
def change_password(
    payload: ChangePasswordRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    session_token: Annotated[
        str | None,
        Cookie(alias="hotel_session"),
    ] = None,
) -> Response:
    user = db.get(User, current_user.id)
    if user is None or not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )

    if payload.current_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="New password must differ from your current password.",
        )

    user.password_hash = hash_password(payload.new_password)

    # Revoke other sessions while preserving the active one.
    current_session = (
        SessionService.validate_session(db, session_token)
        if session_token
        else None
    )
    other_sessions = db.scalars(
        select(UserSession).where(
            UserSession.user_id == user.id,
            UserSession.revoked_at.is_(None),
        )
    ).all()
    for s in other_sessions:
        if current_session is None or s.id != current_session.id:
            SessionService.revoke_session(db, session_id=s.id, user_id=user.id)

    _commit_or_rollback(db)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/auth/sessions",
    response_model=list[UserSessionResponse],
    tags=["Authentication"],
)
def list_my_sessions(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    session_token: Annotated[
        str | None,
        Cookie(alias="hotel_session"),
    ] = None,
) -> list[UserSessionResponse]:
    current_session = (
        SessionService.validate_session(db, session_token)
        if session_token
        else None
    )
    rows = db.scalars(
        select(UserSession)
        .where(
            UserSession.user_id == current_user.id,
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > datetime.now(UTC),
        )
        .order_by(UserSession.last_seen_at.desc())
    ).all()

    return [
        UserSessionResponse(
            id=row.id,
            created_at=row.created_at,
            last_seen_at=row.last_seen_at,
            expires_at=row.expires_at,
            ip_address=row.ip_address,
            user_agent=row.user_agent,
            is_current=current_session is not None and row.id == current_session.id,
        )
        for row in rows
    ]


@router.delete(
    "/auth/sessions/{session_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["Authentication"],
)
def revoke_my_session(
    session_id: UUID,
    response: Response,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    session_token: Annotated[str | None, Cookie(alias="hotel_session")] = None,
) -> Response:
    current = SessionService.validate_session(db, session_token) if session_token else None
    revoked = SessionService.revoke_session(
        db,
        session_id=session_id,
        user_id=current_user.id,
    )
    if not revoked:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found.",
        )
    _commit_or_rollback(db)
    if current is not None and current.id == session_id:
        _clear_session_cookie(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.post(
    "/auth/me/avatar",
    response_model=CurrentUserResponse,
    tags=["Authentication"],
)
async def upload_my_avatar(
    request: Request,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    file: UploadFile = File(...),
) -> CurrentUserResponse:
    content = await file.read(MAX_AVATAR_BYTES + 1)
    if not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Uploaded file is empty.",
        )
    if len(content) > MAX_AVATAR_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Profile photo must be 2 MB or smaller.",
        )

    detected = _detect_image_type(content)
    if detected is None:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only PNG, JPEG, and WebP images are supported.",
        )

    ext, mime = detected
    object_key = f"avatars/{current_user.id}.{ext}"
    if SupabaseAvatarStorage.configured():
        try:
            SupabaseAvatarStorage.upload(object_key, content, mime)
        except AvatarStorageError as exc:
            raise HTTPException(status_code=502, detail="Profile photo storage is temporarily unavailable.") from exc
        current_user.avatar_url = object_key
    else:
        # Local fallback is for development only; production deployments should configure
        # the private Supabase Storage bucket and service-role key.
        AVATAR_DIR.mkdir(parents=True, exist_ok=True)
        for old_ext in ALLOWED_AVATAR_EXTS:
            old_path = (AVATAR_DIR / f"{current_user.id}.{old_ext}").resolve()
            if old_path.parent == AVATAR_DIR.resolve() and old_path.exists(): old_path.unlink()
        target_path = (AVATAR_DIR / f"{current_user.id}.{ext}").resolve()
        if target_path.parent != AVATAR_DIR.resolve(): raise HTTPException(status_code=400, detail="Invalid upload path.")
        target_path.write_bytes(content)
        current_user.avatar_url = f"local:{ext}"
    _commit_or_rollback(db)
    return _serialize_user(current_user, request)


@router.get(
    "/auth/me/avatar",
    tags=["Authentication"],
)
def get_my_avatar(
    current_user: Annotated[User, Depends(get_current_user)],
):
    if current_user.avatar_url and not current_user.avatar_url.startswith("local:") and SupabaseAvatarStorage.configured():
        try:
            content, mime = SupabaseAvatarStorage.download(current_user.avatar_url)
        except AvatarStorageError as exc:
            raise HTTPException(status_code=404, detail="Profile photo unavailable.") from exc
        from fastapi.responses import Response as FastAPIResponse
        return FastAPIResponse(content=content, media_type=mime, headers={"Cache-Control": "private, max-age=300"})
    found = _find_avatar_file(current_user.id)
    if found is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No profile photo uploaded.",
        )
    path, mime = found
    return FileResponse(
        path,
        media_type=mime,
        headers={"Cache-Control": "private, max-age=300"},
    )


@router.delete(
    "/auth/me/avatar",
    response_model=CurrentUserResponse,
    tags=["Authentication"],
)
def delete_my_avatar(
    request: Request,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> CurrentUserResponse:
    if current_user.avatar_url and not current_user.avatar_url.startswith("local:") and SupabaseAvatarStorage.configured():
        try: SupabaseAvatarStorage.delete(current_user.avatar_url)
        except AvatarStorageError as exc: raise HTTPException(status_code=502, detail="Could not remove profile photo.") from exc
    if AVATAR_DIR.exists():
        for ext in ALLOWED_AVATAR_EXTS:
            candidate = (AVATAR_DIR / f"{current_user.id}.{ext}").resolve()
            if candidate.parent == AVATAR_DIR.resolve() and candidate.is_file():
                candidate.unlink()
    current_user.avatar_url = None
    _commit_or_rollback(db)
    return _serialize_user(current_user, request)


@router.post(
    "/auth/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["Authentication"],
)
def logout(
    response: Response,
    db: Annotated[Session, Depends(get_db)],
    session_token: Annotated[
        str | None,
        Cookie(alias="hotel_session"),
    ] = None,
) -> Response:
    # Logout is idempotent, including when the browser sends an invalid token.
    if session_token:
        session = SessionService.validate_session(db, session_token)
        if session is not None:
            SessionService.revoke_session(
                db,
                session_id=session.id,
                user_id=session.user_id,
            )
        _commit_or_rollback(db)

    _clear_session_cookie(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.post(
    "/password-reset/request",
    response_model=PasswordResetResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def request_password_reset(
    payload: PasswordResetRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
) -> PasswordResetResponse:
    generic_response = PasswordResetResponse(
        message=(
            "If an account exists for that email address, "
            "a password reset link will be sent."
        )
    )

    email = payload.email.strip().lower()
    identifier_hash = AuthService._hash_identifier(email)

    allowed = AuthRepository.record_password_reset_request(
        db,
        identifier_hash=identifier_hash,
        ip_address=_client_ip(request),
    )
    _commit_or_rollback(db)

    if not allowed:
        return generic_response

    user = db.scalar(
        select(User).where(func.lower(User.email) == email)
    )

    if user is None or not user.is_active or not user.email:
        return generic_response

    try:
        reset = PasswordResetService.issue(
            db,
            user=user,
            requested_ip=_client_ip(request),
        )
    except ValueError:
        db.rollback()
        return generic_response

    _commit_or_rollback(db)

    try:
        EmailService.send_password_reset(
            recipient=user.email,
            token=reset.token,
        )
    except EmailDeliveryError:
        logger.exception("Password reset email delivery failed.")
        PasswordResetRepository.invalidate_pending(
            db,
            user_id=user.id,
        )
        _commit_or_rollback(db)

    return generic_response


@router.post(
    "/password-reset/complete",
    response_model=PasswordResetResponse,
)
def complete_password_reset(
    payload: PasswordResetCompleteRequest,
    db: Annotated[Session, Depends(get_db)],
) -> PasswordResetResponse:
    completed = PasswordResetService.complete(
        db,
        raw_token=payload.token,
        new_password=payload.new_password,
    )
    if not completed:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The password reset link is invalid or expired.",
        )

    _commit_or_rollback(db)
    return PasswordResetResponse(
        message="Your password has been reset successfully."
    )

@router.post("/auth/me/username-change/request")
def request_username_change(
    request: Request, payload: AccountChangeRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    user = db.scalar(select(User).where(User.id == current_user.id).with_for_update())
    if user is None or not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    username = payload.new_value.strip().lower()
    if not 3 <= len(username) <= 100 or not __import__("re").fullmatch(r"[a-z0-9][a-z0-9._-]*", username):
        raise HTTPException(status_code=422, detail="Username must be 3–100 characters and use letters, numbers, periods, underscores or hyphens.")
    duplicate = db.scalar(select(User.id).where(func.lower(User.username) == username, User.id != user.id))
    if duplicate:
        raise HTTPException(status_code=409, detail="That username is already in use.")
    try:
        challenge, code = AccountChangeService.create(db, user_id=user.id, change_type="username", new_value=username, requested_ip=_client_ip(request))
    except ValueError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    _commit_or_rollback(db)
    try:
        if not user.email:
            raise EmailDeliveryError("Account has no verified email.")
        EmailService.send_account_change_verification(recipient=user.email, code=code, change_label="username")
    except EmailDeliveryError:
        db.query(AccountChangeChallenge).filter(AccountChangeChallenge.id == challenge.id).update({"consumed_at": datetime.now(UTC)})
        _commit_or_rollback(db)
        raise HTTPException(status_code=503, detail="Unable to send verification email.") from None
    return {"challenge_id": str(challenge.id), "expires_in_seconds": 300, "message": "Verification code sent to your account email."}


@router.post("/auth/me/username-change/verify")
def verify_username_change(
    payload: AccountChangeVerifyRequest, current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    session_token: Annotated[str | None, Cookie(alias="hotel_session")] = None,
):
    user = db.scalar(select(User).where(User.id == current_user.id).with_for_update())
    challenge = AccountChangeService.verify(db, challenge_id=payload.challenge_id, user_id=current_user.id, code=payload.code)
    if user is None or challenge is None or challenge.change_type != "username":
        _commit_or_rollback(db)
        raise HTTPException(status_code=400, detail="Invalid, expired, or consumed verification code.")
    duplicate = db.scalar(select(User.id).where(func.lower(User.username) == challenge.new_value, User.id != user.id))
    if duplicate:
        _commit_or_rollback(db)
        raise HTTPException(status_code=409, detail="That username is already in use.")
    user.username = challenge.new_value
    _revoke_other_sessions(db, user_id=user.id, current_token=session_token)
    try:
        _commit_or_rollback(db)
    except IntegrityError as exc:
        raise HTTPException(status_code=409, detail="That username is already in use.") from exc
    return {"username": user.username, "message": "Username updated successfully."}


@router.post("/auth/me/phone-change/request")
def request_phone_change(
    request: Request, payload: AccountChangeRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    user = db.scalar(select(User).where(User.id == current_user.id).with_for_update())
    if user is None or not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    phone = payload.new_value.strip()
    if not __import__("re").fullmatch(r"[+0-9][0-9 .()\-]{5,28}[0-9]", phone):
        raise HTTPException(status_code=422, detail="Enter a valid phone number.")
    try:
        challenge, code = AccountChangeService.create(db, user_id=user.id, change_type="phone", new_value=phone, requested_ip=_client_ip(request))
    except ValueError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    _commit_or_rollback(db)
    try:
        if not user.email:
            raise EmailDeliveryError("Account has no verified email.")
        EmailService.send_account_change_verification(recipient=user.email, code=code, change_label="phone number")
    except EmailDeliveryError:
        db.query(AccountChangeChallenge).filter(AccountChangeChallenge.id == challenge.id).update({"consumed_at": datetime.now(UTC)})
        _commit_or_rollback(db)
        raise HTTPException(status_code=503, detail="Unable to send verification email.") from None
    return {"challenge_id": str(challenge.id), "expires_in_seconds": 300, "message": "Verification code sent to your account email. This verifies your account email, not independent ownership of the phone number."}


@router.post("/auth/me/phone-change/verify")
def verify_phone_change(
    payload: AccountChangeVerifyRequest, current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    user = db.scalar(select(User).where(User.id == current_user.id).with_for_update())
    challenge = AccountChangeService.verify(db, challenge_id=payload.challenge_id, user_id=current_user.id, code=payload.code)
    if user is None or challenge is None or challenge.change_type != "phone":
        _commit_or_rollback(db)
        raise HTTPException(status_code=400, detail="Invalid, expired, or consumed verification code.")
    user.phone = challenge.new_value
    _commit_or_rollback(db)
    return {"phone": user.phone, "message": "Phone number updated. The account email was verified; phone ownership was not independently verified."}


@router.post("/auth/me/email-change/request")
def request_email_change(
    request: Request,
    payload: EmailChangeRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    user = db.scalar(select(User).where(User.id == current_user.id).with_for_update())
    if user is None or not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    new_email = payload.new_email.strip().lower()
    current_email = (current_user.email or "").strip().lower()

    if new_email == current_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The new email is already your current email.",
        )

    existing_user = db.execute(
        select(User).where(User.email == new_email)
    ).scalar_one_or_none()

    if existing_user is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email address is already in use.",
        )

    try:
        challenge, code = EmailChangeService.create(
            db=db,
            user_id=current_user.id,
            new_email=new_email,
            requested_ip=_client_ip(request),
        )
    except ValueError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    try:
        EmailService.send_email_change_verification(
            recipient=new_email,
            code=code,
        )
    except EmailDeliveryError:
        # Invalidate the unused challenge if the provider cannot deliver it.
        challenge.consumed_at = datetime.now(UTC)
        _commit_or_rollback(db)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to send the verification email. Please try again.",
        ) from None

    return {
        "message": "Verification code sent to the new email address.",
        "challenge_id": str(challenge.id),
        "expires_in_seconds": 300,
    }


@router.post("/auth/me/email-change/verify")
def verify_email_change(
    payload: EmailChangeVerifyRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    session_token: Annotated[str | None, Cookie(alias="hotel_session")] = None,
):
    try:
        # Lock the user so two concurrent email changes cannot race.
        user = db.execute(
            select(User)
            .where(User.id == current_user.id)
            .with_for_update()
        ).scalar_one_or_none()

        if user is None or not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required.",
            )

        challenge = EmailChangeService.verify(
            db=db,
            challenge_id=payload.challenge_id,
            user_id=user.id,
            code=payload.code,
        )

        if challenge is None:
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid, expired, or consumed verification code.",
            )

        # Recheck uniqueness at the moment of the actual update.
        duplicate = db.execute(
            select(User.id).where(
                User.email == challenge.new_email,
                User.id != user.id,
            )
        ).scalar_one_or_none()

        if duplicate is not None:
            _commit_or_rollback(db)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email address is already in use.",
            )

        user.email = challenge.new_email
        _revoke_other_sessions(db, user_id=user.id, current_token=session_token)
        db.commit()
        db.refresh(user)

        return {
            "message": "Email address successfully updated.",
            "email": user.email,
        }

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email address is already in use.",
        )
    except HTTPException:
        raise
    except Exception:
        db.rollback()
        raise
