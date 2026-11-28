import re
from pathlib import Path
from urllib.parse import urlsplit

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

API_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    APP_NAME: str = "Hotelix API"
    APP_VERSION: str = "0.1.0"
    API_V1_PREFIX: str = "/api/v1"

    DEBUG: bool = False

    DATABASE_URL: str = Field(repr=False)
    DB_SCHEMA: str

    CORS_ORIGINS: str = (
    "http://localhost:8081,"
    "http://127.0.0.1:8081,"
    "http://localhost:5173,"
    "http://127.0.0.1:5173"
    )
    ENABLE_HSTS: bool = False

    # Session management
    SESSION_IDLE_TIMEOUT_MINUTES: int = Field(default=30, gt=0)
    SESSION_ABSOLUTE_TIMEOUT_HOURS: int = Field(default=12, gt=0)
    SESSION_ACTIVITY_UPDATE_INTERVAL_MINUTES: int = Field(
        default=5,
        gt=0,
    )

    # Authentication
    AUTH_LOGIN_MAX_ATTEMPTS: int = Field(default=5, ge=1)
    AUTH_LOGIN_WINDOW_MINUTES: int = Field(default=15, gt=0)
    AUTH_LOGIN_BLOCK_MINUTES: int = Field(default=15, gt=0)

    AUTH_IDENTIFIER_HASH_KEY: str = Field(
        repr=False,
        min_length=32,
    )

    AUTH_OTP_HASH_KEY: str = Field(
        repr=False,
        min_length=32,
    )

    TENANT_CONTEXT_SECRET: str = Field(
        repr=False,
        min_length=64,
        max_length=64,
    )

    # OTP protection
    AUTH_OTP_SEND_COOLDOWN_SECONDS: int = Field(
        default=60,
        ge=1,
    )
    AUTH_OTP_MAX_SENDS_PER_HOUR: int = Field(
        default=5,
        ge=1,
    )
    AUTH_OTP_MAX_SENDS_PER_IP_PER_HOUR: int = Field(
        default=20,
        ge=1,
    )

    # Password reset protection
    AUTH_PASSWORD_RESET_MAX_PER_IP_PER_HOUR: int = Field(
        default=10,
        ge=1,
    )
    AUTH_PASSWORD_RESET_MAX_PER_HOUR: int = Field(
        default=3,
        ge=1,
    )

    PASSWORD_RESET_URL: str = "http://localhost:8081/reset-password"

    # Email
    BREVO_API_KEY: str | None = Field(
        default=None,
        repr=False,
    )
    EMAIL_FROM: str | None = None
    EMAIL_FROM_NAME: str = "Hotelix"

    # Optional private Supabase Storage bucket for persistent profile photos.
    SUPABASE_URL: str | None = None
    SUPABASE_SERVICE_ROLE_KEY: str | None = Field(default=None, repr=False)
    SUPABASE_AVATAR_BUCKET: str = "hotelix-avatars"

    # Logging
    LOG_LEVEL: str = "INFO"

    # Database connection pool
    #
    # These are per-process limits, not global database limits.
    # Cloud Run may run multiple instances and processes.
    DB_POOL_SIZE: int = Field(default=2, ge=1)
    DB_MAX_OVERFLOW: int = Field(default=0, ge=0)
    DB_POOL_TIMEOUT: int = Field(default=10, gt=0)
    DB_POOL_RECYCLE: int = Field(default=300, gt=0)

    model_config = SettingsConfigDict(
        env_file=API_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
    )

    @field_validator("DATABASE_URL")
    @classmethod
    def validate_database_url(cls, value: str) -> str:
        value = value.strip()

        parsed = urlsplit(value)

        supported_schemes = {
            "postgresql",
            "postgresql+psycopg",
            "postgresql+psycopg2",
        }

        if parsed.scheme not in supported_schemes:
            raise ValueError(
                "DATABASE_URL must use PostgreSQL. "
                "Expected postgresql or postgresql+psycopg."
            )

        if not parsed.hostname or not parsed.path.strip("/"):
            raise ValueError(
                "DATABASE_URL must include a database hostname "
                "and database name."
            )

        return value

    @field_validator("DB_SCHEMA")
    @classmethod
    def validate_db_schema(cls, value: str) -> str:
        value = value.strip()

        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", value):
            raise ValueError(
                "DB_SCHEMA must be a valid PostgreSQL schema identifier."
            )

        return value

    @field_validator("TENANT_CONTEXT_SECRET")
    @classmethod
    def validate_tenant_context_secret(cls, value: str) -> str:
        if not re.fullmatch(r"[0-9a-fA-F]{64}", value):
            raise ValueError(
                "TENANT_CONTEXT_SECRET must be exactly "
                "64 hexadecimal characters."
            )

        return value.lower()

    @field_validator("CORS_ORIGINS")
    @classmethod
    def validate_cors_origins(cls, value: str) -> str:
        origins = [
            item.strip().rstrip("/")
            for item in value.split(",")
            if item.strip()
        ]

        if not origins:
            raise ValueError(
                "At least one CORS origin must be configured."
            )

        for origin in origins:
            parsed = urlsplit(origin)

            if (
                parsed.scheme not in {"http", "https"}
                or not parsed.netloc
                or parsed.path
                or parsed.query
                or parsed.fragment
                or "*" in origin
            ):
                raise ValueError(
                    f"Invalid CORS origin: {origin}. "
                    "Use complete origins without paths or wildcards."
                )

        return ",".join(origins)

    @field_validator("PASSWORD_RESET_URL")
    @classmethod
    def validate_password_reset_url(cls, value: str) -> str:
        parsed = urlsplit(value.strip())

        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.netloc
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError(
                "PASSWORD_RESET_URL must be a valid HTTP(S) URL "
                "without a query string or fragment."
            )

        return value.strip()

    @field_validator("LOG_LEVEL")
    @classmethod
    def validate_log_level(cls, value: str) -> str:
        normalized = value.upper()

        if normalized not in {
            "DEBUG",
            "INFO",
            "WARNING",
            "ERROR",
            "CRITICAL",
        }:
            raise ValueError("Invalid LOG_LEVEL.")

        return normalized

    @property
    def cors_origin_list(self) -> list[str]:
        return [
            item
            for item in self.CORS_ORIGINS.split(",")
            if item
        ]


settings = Settings()
