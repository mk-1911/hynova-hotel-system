import logging

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.db.session import engine

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Health"])

SERVICE_NAME = "hotel-management-api"


@router.get("/health/live")
def liveness_check() -> dict:
    """
    Process liveness.

    Does not depend on PostgreSQL.
    """
    return {
        "status": "alive",
        "service": SERVICE_NAME,
    }


@router.get("/health/ready")
def readiness_check() -> dict:
    """
    Application readiness.

    Confirms that PostgreSQL is reachable.
    """
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "status": "ready",
            "service": SERVICE_NAME,
            "database": "connected",
        }

    except SQLAlchemyError:
        logger.exception(
            "Database readiness check failed."
        )

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "status": "not_ready",
                "service": SERVICE_NAME,
                "database": "disconnected",
            },
        )


@router.get("/health")
def health_check() -> dict:
    """
    Backward-compatible database health endpoint.
    """
    return readiness_check()
