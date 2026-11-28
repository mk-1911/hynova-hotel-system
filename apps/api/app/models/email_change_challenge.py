from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    LargeBinary,
    SmallInteger,
    String,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.config import settings
from app.models.base import Base


class EmailChangeChallenge(Base):
    __tablename__ = "email_change_challenges"

    __table_args__ = (
        CheckConstraint(
            "octet_length(code_hash) = 32",
            name="ck_email_change_hash_length",
        ),
        CheckConstraint(
            "expires_at > created_at",
            name="ck_email_change_expiration",
        ),
        CheckConstraint(
            "failed_attempts BETWEEN 0 AND 5",
            name="ck_email_change_failed_attempts",
        ),
        Index(
            "idx_email_change_user_created",
            "user_id",
            "created_at",
        ),
        Index(
            "idx_email_change_pending_expiration",
            "expires_at",
            postgresql_where=text("consumed_at IS NULL"),
        ),
        {"schema": settings.DB_SCHEMA},
    )

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey(
            f"{settings.DB_SCHEMA}.users.id",
            ondelete="CASCADE",
        ),
        nullable=False,
    )

    new_email: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    code_hash: Mapped[bytes] = mapped_column(
        LargeBinary(32),
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    failed_attempts: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("0"),
    )

    consumed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    requested_ip: Mapped[str | None] = mapped_column(
        String(45),
        nullable=True,
    )
