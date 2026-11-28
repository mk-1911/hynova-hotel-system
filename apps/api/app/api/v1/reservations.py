from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    status,
)
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_current_user
from app.api.dependencies.permissions import require_permission
from app.api.dependencies.tenant import TenantContext
from app.db.session import get_db
from app.models.user import User
from app.repositories.hotel_operations_repository import (
    HotelOperationsRepository,
)
from app.repositories.reservations_repository import (
    ReservationsRepository as Repository,
)
from app.schemas.reservations import (
    ReservationAvailabilityResponse,
    ReservationCancel,
    ReservationCreate,
    ReservationDetailResponse,
    ReservationResponse,
    ReservationUpdate,
    RoomRackResponse,
)

router = APIRouter(tags=["Reservations"])


def commit_or_rollback(db: Session):
    try:
        db.commit()

    except IntegrityError as exc:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="The operation conflicts with an existing record.",
        ) from exc

    except SQLAlchemyError:
        db.rollback()
        raise


def require_record(record, message="Record not found."):
    if record is None:
        raise HTTPException(
            status_code=404,
            detail=message,
        )

    return record


def require_active_hotel(db: Session, tenant: TenantContext, hotel_id: UUID):
    hotel = HotelOperationsRepository.get_hotel(
        db,
        hotel_id,
        organization_id=tenant.organization_id,
        branch_id=tenant.branch_id,
    )

    if hotel is None:
        raise HTTPException(
            status_code=404,
            detail="Hotel not found or unavailable.",
        )

    return hotel


def require_valid_date_range(check_in: date, check_out: date):
    if check_in >= check_out:
        raise HTTPException(
            status_code=422,
            detail="Check-out must be after check-in.",
        )


def validate_reservation_state(
    reservation,
    allowed_states: set[str],
):
    if reservation["status"] not in allowed_states:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Cannot perform this operation while reservation "
                f"status is {reservation['status']}."
            ),
        )


def require_checkin_date(reservation):
    """
    Uses the application server's current date.

    Hotel-local timezone handling is a future enhancement because
    the current hotel configuration does not expose a timezone here.
    """

    today = date.today()

    if today < reservation["check_in"]:
        raise HTTPException(
            status_code=409,
            detail="The reservation's check-in date has not arrived.",
        )

    if today >= reservation["check_out"]:
        raise HTTPException(
            status_code=409,
            detail="The reservation's check-out date has already passed.",
        )


# ===========================================================================
# AVAILABILITY
# ===========================================================================

@router.get(
    "/hotels/{hotel_id}/availability",
    response_model=list[ReservationAvailabilityResponse],
)
def get_room_availability(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reservations.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    check_in: date,
    check_out: date,
):
    require_active_hotel(db, tenant, hotel_id)
    require_valid_date_range(check_in, check_out)

    return Repository.get_availability(
        db,
        hotel_id,
        check_in,
        check_out,
    )


# ===========================================================================
# CREATE RESERVATION
# ===========================================================================

@router.post(
    "/reservations",
    response_model=ReservationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_reservation(
    payload: ReservationCreate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reservations.create")),
    ],
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    require_active_hotel(db, tenant, payload.hotel_id)
    require_valid_date_range(payload.check_in, payload.check_out)

    customer = Repository.get_customer(
        db,
        tenant.organization_id,
        payload.customer_id,
    )

    require_record(customer, "Customer not found.")

    if not customer["is_active"]:
        raise HTTPException(
            status_code=409,
            detail="Cannot create a reservation for an inactive customer.",
        )

    room_ids = [item.room_id for item in payload.rooms]

    if len(room_ids) != len(set(room_ids)):
        raise HTTPException(
            status_code=422,
            detail="A room cannot be assigned more than once.",
        )

    room_data = []

    try:
        # Lock rooms in deterministic order to reduce deadlock risk.
        for item in sorted(
            payload.rooms,
            key=lambda room: str(room.room_id),
        ):
            Repository.validate_room_for_booking(
                db,
                hotel_id=payload.hotel_id,
                room_id=item.room_id,
                check_in=payload.check_in,
                check_out=payload.check_out,
                adults_count=item.adults_count,
                children_count=item.children_count,
            )

            room_data.append(item.model_dump())

        reservation = Repository.create_reservation(
            db,
            organization_id=tenant.organization_id,
            hotel_id=payload.hotel_id,
            customer_id=payload.customer_id,
            created_by_id=current_user.id,
            check_in=payload.check_in,
            check_out=payload.check_out,
            rooms=room_data,
        )

        commit_or_rollback(db)

        return reservation

    except ValueError as exc:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail=str(exc),
        ) from exc


# ===========================================================================
# LIST RESERVATIONS
# ===========================================================================

@router.get("/hotels/{hotel_id}/reservations")
def list_reservations(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reservations.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    reservation_status: str | None = Query(
        default=None,
        alias="status",
        pattern=r"^(Pending|Confirmed|Checked_In|Checked_Out|Cancelled|No_Show)$",
    ),
    check_in_from: date | None = None,
    check_in_to: date | None = None,
    search: str | None = Query(default=None, max_length=150),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    require_active_hotel(db, tenant, hotel_id)

    if (
        check_in_from is not None
        and check_in_to is not None
        and check_in_from > check_in_to
    ):
        raise HTTPException(
            status_code=422,
            detail="The start date cannot be after the end date.",
        )

    return Repository.list_reservations(
        db,
        hotel_id,
        reservation_status=reservation_status,
        check_in_from=check_in_from,
        check_in_to=check_in_to,
        search=search.strip() if search else None,
        limit=limit,
        offset=offset,
    )


# ===========================================================================
# RESERVATION DETAILS
# ===========================================================================

@router.get(
    "/reservations/{reservation_id}",
    response_model=ReservationDetailResponse,
)
def get_reservation(
    reservation_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reservations.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    hotel_id: Annotated[UUID, Query()],
):
    require_active_hotel(db, tenant, hotel_id)

    reservation = require_record(
        Repository.get_reservation(
            db,
            hotel_id,
            reservation_id,
        )
    )

    rooms = Repository.get_reservation_rooms(
        db,
        hotel_id,
        reservation_id,
    )

    return {
        **reservation,
        "rooms": rooms,
    }


# ===========================================================================
# UPDATE RESERVATION DATES
# ===========================================================================

@router.patch(
    "/reservations/{reservation_id}",
    response_model=ReservationResponse,
)
def update_reservation(
    reservation_id: UUID,
    payload: ReservationUpdate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reservations.update")),
    ],
    db: Annotated[Session, Depends(get_db)],
    hotel_id: Annotated[UUID, Query()],
):
    require_active_hotel(db, tenant, hotel_id)

    data = payload.model_dump(exclude_unset=True)

    if not data:
        raise HTTPException(
            status_code=422,
            detail="At least one field must be provided.",
        )

    reservation = require_record(
        Repository.get_reservation(
            db,
            hotel_id,
            reservation_id,
            lock=True,
        )
    )

    validate_reservation_state(
        reservation,
        {"Pending", "Confirmed"},
    )

    check_in = data.get("check_in", reservation["check_in"])
    check_out = data.get("check_out", reservation["check_out"])

    require_valid_date_range(check_in, check_out)

    rooms = Repository.get_reservation_rooms(
        db,
        hotel_id,
        reservation_id,
    )

    if not rooms:
        raise HTTPException(
            status_code=409,
            detail="Reservation has no assigned rooms.",
        )

    try:
        for room in sorted(
            rooms,
            key=lambda item: str(item["room_id"]),
        ):
            Repository.validate_room_for_booking(
                db,
                hotel_id=hotel_id,
                room_id=room["room_id"],
                check_in=check_in,
                check_out=check_out,
                adults_count=room["adults_count"] or 0,
                children_count=room["children_count"] or 0,
                exclude_reservation_id=reservation_id,
            )

        updated = Repository.update_dates(
            db,
            hotel_id,
            reservation_id,
            check_in,
            check_out,
        )

        commit_or_rollback(db)

        return updated

    except ValueError as exc:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail=str(exc),
        ) from exc




# ===========================================================================
# CANCEL RESERVATION
# ===========================================================================


# ===========================================================================
# RESERVATION CONFIRMATION
# ===========================================================================

@router.post(
    "/reservations/{reservation_id}/confirm",
    response_model=ReservationResponse,
)
def confirm_reservation(
    reservation_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reservations.update")),
    ],
    db: Annotated[Session, Depends(get_db)],
    hotel_id: Annotated[UUID, Query()],
):
    require_active_hotel(db, tenant, hotel_id)

    reservation = Repository.get_reservation(
        db,
        hotel_id,
        reservation_id,
        lock=True,
    )

    require_record(reservation, "Reservation not found.")

    if reservation["status"] != "Pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only pending reservations can be confirmed.",
        )

    reservation = Repository.set_reservation_status(
        db,
        hotel_id,
        reservation_id,
        "Confirmed",
    )

    commit_or_rollback(db)

    return reservation


# ===========================================================================
# NO-SHOW
# ===========================================================================

@router.post(
    "/reservations/{reservation_id}/no-show",
    response_model=ReservationResponse,
)
def mark_reservation_no_show(
    reservation_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reservations.update")),
    ],
    db: Annotated[Session, Depends(get_db)],
    hotel_id: Annotated[UUID, Query()],
):
    require_active_hotel(db, tenant, hotel_id)

    reservation = Repository.get_reservation(
        db,
        hotel_id,
        reservation_id,
        lock=True,
    )

    require_record(reservation, "Reservation not found.")

    if reservation["status"] != "Confirmed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only confirmed reservations can be marked as no-show.",
        )

    if reservation["check_in"] > date.today():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A reservation cannot be marked as no-show before its check-in date.",
        )

    reservation = Repository.set_reservation_status(
        db,
        hotel_id,
        reservation_id,
        "No_Show",
    )

    commit_or_rollback(db)

    return reservation


@router.post(
    "/reservations/{reservation_id}/cancel",
    response_model=ReservationResponse,
)
def cancel_reservation(
    reservation_id: UUID,
    payload: ReservationCancel,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reservations.cancel")),
    ],
    db: Annotated[Session, Depends(get_db)],
    hotel_id: Annotated[UUID, Query()],
):
    require_active_hotel(db, tenant, hotel_id)

    reservation = require_record(
        Repository.get_reservation(
            db,
            hotel_id,
            reservation_id,
            lock=True,
        )
    )

    validate_reservation_state(
        reservation,
        {"Pending", "Confirmed"},
    )

    cancelled = Repository.cancel_reservation(
        db,
        hotel_id,
        reservation_id,
        payload.reason,
    )

    commit_or_rollback(db)

    return cancelled


# ===========================================================================
# CHECK-IN
# ===========================================================================

@router.post(
    "/reservations/{reservation_id}/check-in",
    response_model=ReservationResponse,
)
def check_in_reservation(
    reservation_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reservations.check_in")),
    ],
    db: Annotated[Session, Depends(get_db)],
    hotel_id: Annotated[UUID, Query()],
):
    require_active_hotel(db, tenant, hotel_id)

    reservation = require_record(
        Repository.get_reservation(
            db,
            hotel_id,
            reservation_id,
            lock=True,
        )
    )

    # Only confirmed reservations can be checked in.
    validate_reservation_state(
        reservation,
        {"Confirmed"},
    )

    require_checkin_date(reservation)

    rooms = Repository.get_reservation_rooms(
        db,
        hotel_id,
        reservation_id,
        lock=True,
    )

    if not rooms:
        raise HTTPException(
            status_code=409,
            detail="Cannot check in a reservation without rooms.",
        )

    for room in rooms:
        if room["room_status"] not in ("Available", "Reserved"):
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Room {room['room_number']} is not ready "
                    "for check-in."
                ),
            )

    updated = Repository.set_reservation_status(
        db,
        hotel_id,
        reservation_id,
        "Checked_In",
    )

    for room in rooms:
        Repository.update_room_status(
            db,
            hotel_id,
            room["room_id"],
            "Occupied",
        )

    commit_or_rollback(db)

    return updated


# ===========================================================================
# CHECK-OUT
# ===========================================================================

@router.post(
    "/reservations/{reservation_id}/check-out",
    response_model=ReservationResponse,
)
def check_out_reservation(
    reservation_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reservations.check_out")),
    ],
    db: Annotated[Session, Depends(get_db)],
    hotel_id: Annotated[UUID, Query()],
):
    require_active_hotel(db, tenant, hotel_id)

    reservation = require_record(
        Repository.get_reservation(
            db,
            hotel_id,
            reservation_id,
            lock=True,
        )
    )

    validate_reservation_state(
        reservation,
        {"Checked_In"},
    )

    rooms = Repository.get_reservation_rooms(
        db,
        hotel_id,
        reservation_id,
        lock=True,
    )

    if not rooms:
        raise HTTPException(
            status_code=409,
            detail="Cannot check out a reservation without assigned rooms.",
        )

    for room in rooms:
        if room["room_status"] != "Occupied":
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Room {room['room_number']} is not marked as occupied. "
                    "Resolve the room status before checkout."
                ),
            )

    updated = Repository.set_reservation_status(
        db,
        hotel_id,
        reservation_id,
        "Checked_Out",
    )

    # A checked-out room must be cleaned before becoming available again.
    for room in rooms:
        Repository.update_room_status(
            db,
            hotel_id,
            room["room_id"],
            "Cleaning",
        )

    commit_or_rollback(db)

    return updated

@router.get(
    "/hotels/{hotel_id}/room-rack",
    response_model=RoomRackResponse,
)
def get_room_rack(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("reservations.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    date_from: date,
    date_to: date,
):
    require_active_hotel(db, tenant, hotel_id)
    require_valid_date_range(date_from, date_to)

    return Repository.get_room_rack(
        db=db,
        hotel_id=hotel_id,
        date_from=date_from,
        date_to=date_to,
    )
