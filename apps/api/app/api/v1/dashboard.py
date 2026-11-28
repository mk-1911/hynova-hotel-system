from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.dependencies.permissions import require_permission
from app.api.dependencies.tenant import TenantContext
from app.db.session import get_db
from app.repositories.dashboard_repository import DashboardRepository
from app.schemas.dashboard import HotelDashboardResponse

router = APIRouter(
    prefix="/hotels",
    tags=["Dashboard"],
)


@router.get(
    "/{hotel_id}/dashboard",
    response_model=HotelDashboardResponse,
)
def get_hotel_dashboard(
    hotel_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("dashboard.view")),
    ],
    date_from: date | None = None,
    date_to: date | None = None,
):
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The start date cannot be after the end date.",
        )

    dashboard = DashboardRepository.get_hotel_dashboard(
        db=db,
        organization_id=tenant.organization_id,
        hotel_id=hotel_id,
        today=date.today(),
        branch_id=tenant.branch_id,
        date_from=date_from,
        date_to=date_to,
    )

    if dashboard is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hotel not found.",
        )

    return dashboard
