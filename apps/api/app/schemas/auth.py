from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, ConfigDict, Field, field_validator


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    identifier: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=1024)


class LoginResponse(BaseModel):
    authenticated: bool = False
    challenge_required: bool = True
    challenge_id: UUID


class OTPVerifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    challenge_id: UUID
    code: str = Field(pattern=r"^[0-9]{6}$")


class OTPVerifyResponse(BaseModel):
    authenticated: bool


class CurrentUserResponse(BaseModel):
    id: UUID
    username: str
    email: str | None
    first_name: str
    last_name: str
    phone: str | None = None
    has_avatar: bool = False
    avatar_url: str | None = None
    role_code: str | None = None
    permissions: list[str] = Field(default_factory=list)
    organization_id: UUID | None = None
    branch_id: UUID | None = None


class ProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    first_name: str = Field(min_length=1, max_length=125)
    last_name: str = Field(min_length=1, max_length=125)
    email: str | None = Field(default=None, min_length=3, max_length=255)

    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def strip_name(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value):
        if isinstance(value, str):
            stripped = value.strip().lower()
            return stripped or None
        return value


class ChangePasswordRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_password: str = Field(min_length=1, max_length=1024)
    new_password: str = Field(min_length=12, max_length=1024)


class UserSessionResponse(BaseModel):
    id: UUID
    created_at: datetime
    last_seen_at: datetime
    expires_at: datetime
    ip_address: str | None
    user_agent: str | None
    is_current: bool = False


class PasswordResetRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=3, max_length=255)


class PasswordResetCompleteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=20, max_length=512)
    new_password: str = Field(min_length=12, max_length=1024)


class PasswordResetResponse(BaseModel):
    message: str


class RegistrationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    organization_name: str = Field(min_length=2, max_length=150)
    organization_phone: str = Field(min_length=7, max_length=30)

    hotel_name: str = Field(min_length=2, max_length=150)
    branch_name: str = Field(min_length=2, max_length=150)

    first_name: str = Field(min_length=1, max_length=125)
    last_name: str = Field(min_length=1, max_length=125)

    username: str = Field(min_length=3, max_length=100)
    email: str = Field(min_length=3, max_length=255)

    password: str = Field(min_length=12, max_length=1024)

    @field_validator(
        "organization_name",
        "organization_phone",
        "hotel_name",
        "branch_name",
        "first_name",
        "last_name",
        mode="before",
    )
    @classmethod
    def strip_text_fields(cls, value):
        if isinstance(value, str):
            return value.strip()
        return value

    @field_validator("username", mode="before")
    @classmethod
    def normalize_username(cls, value):
        if isinstance(value, str):
            return value.strip().lower()
        return value

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value):
        if isinstance(value, str):
            return value.strip().lower()
        return value

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        import re

        if not re.fullmatch(
            r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+"
            r"@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+",
            value,
        ):
            raise ValueError("Enter a valid email address.")

        return value

    @field_validator("username")
    @classmethod
    def validate_username(cls, value):
        import re

        if not re.fullmatch(r"[a-zA-Z0-9_.-]+", value):
            raise ValueError(
                "Username may contain only letters, numbers, "
                "periods, underscores, and hyphens."
            )

        return value


class RegistrationResponse(BaseModel):
    message: str
    organization_id: UUID
    user_id: UUID

class OrganizationBranchResponse(BaseModel):
    id: UUID | None
    name: str


class UserOrganizationResponse(BaseModel):
    id: UUID
    name: str
    role_code: str
    role_name: str
    branches: list[OrganizationBranchResponse]

class EmailChangeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    current_password: str = Field(min_length=1, max_length=1024)
    new_email: EmailStr

    @field_validator("new_email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class EmailChangeVerifyRequest(BaseModel):
    challenge_id: UUID
    code: str = Field(pattern=r"^\d{6}$")


class AccountChangeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    current_password: str = Field(min_length=1, max_length=1024)
    new_value: str = Field(min_length=1, max_length=255)


class AccountChangeVerifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    challenge_id: UUID
    code: str = Field(pattern=r"^\d{6}$")
