
import logging
import threading
import time
from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Connection
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings


logger = logging.getLogger("app.database.pool")


engine = create_engine(
    settings.DATABASE_URL,

    # Detect connections that have become invalid.
    pool_pre_ping=True,

    # Keep the per-process connection budget controlled.
    pool_size=settings.DB_POOL_SIZE,
    max_overflow=settings.DB_MAX_OVERFLOW,

    # Avoid waiting indefinitely for a connection.
    pool_timeout=settings.DB_POOL_TIMEOUT,

    # Recycle older connections.
    pool_recycle=settings.DB_POOL_RECYCLE,

    # Reuse recently active connections first.
    pool_use_lifo=True,

    # Return connections in a clean transactional state.
    pool_reset_on_return="rollback",

    # Never enable SQL statement logging in production.
    echo=False,
)


def _pool_status() -> str:
    """Return a snapshot of the current SQLAlchemy pool state."""
    return engine.pool.status()


@event.listens_for(engine, "connect")
def on_connect(dbapi_connection, connection_record) -> None:
    logger.info(
        "DB_POOL CONNECT | connection_record=%s | %s",
        id(connection_record),
        _pool_status(),
    )


@event.listens_for(engine, "checkout")
def on_checkout(
    dbapi_connection,
    connection_record,
    connection_proxy,
) -> None:
    connection_record.info["checkout_started_at"] = time.monotonic()

    logger.info(
        "DB_POOL CHECKOUT | connection_record=%s | thread=%s | %s",
        id(connection_record),
        threading.get_ident(),
        _pool_status(),
    )


@event.listens_for(engine, "checkin")
def on_checkin(dbapi_connection, connection_record) -> None:
    started_at = connection_record.info.pop(
        "checkout_started_at",
        None,
    )

    duration = (
        time.monotonic() - started_at
        if started_at is not None
        else None
    )

    logger.info(
        "DB_POOL CHECKIN | connection_record=%s | held_seconds=%s | thread=%s | %s",
        id(connection_record),
        f"{duration:.3f}" if duration is not None else "unknown",
        threading.get_ident(),
        _pool_status(),
    )


@event.listens_for(engine, "invalidate")
def on_invalidate(
    dbapi_connection,
    connection_record,
    exception,
) -> None:
    logger.warning(
        "DB_POOL INVALIDATE | connection_record=%s | reason=%s | %s",
        id(connection_record),
        type(exception).__name__ if exception else "unknown",
        _pool_status(),
    )


@event.listens_for(engine, "close")
def on_close(dbapi_connection, connection_record) -> None:
    logger.info(
        "DB_POOL CLOSE | connection_record=%s | %s",
        id(connection_record),
        _pool_status(),
    )


SessionLocal = sessionmaker(
    bind=engine,
    class_=Session,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()

    try:
        yield db

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()
