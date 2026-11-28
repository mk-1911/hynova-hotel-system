from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.dependencies.permissions import require_permission
from app.api.dependencies.tenant import TenantContext, get_tenant_context
from app.db.session import get_db
from app.repositories.hotel_operations_repository import (
    HotelOperationsRepository as Repository,
)
from app.schemas.hotel_operations import (
    CustomerCreate,
    CustomerResponse,
    CustomerUpdate,
    HotelResponse,
    RoomCreate,
    RoomResponse,
    RoomStatus,
    RoomTypeCreate,
    RoomTypeResponse,
    RoomTypeUpdate,
    RoomUpdate,
)

router = APIRouter(tags=["Hotel Operations"])


def _commit(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The operation conflicts with an existing record.",
        ) from exc
    except SQLAlchemyError:
        db.rollback()
        raise


def _require_record(record, message: str = "Record not found."):
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=message,
        )
    return record


def _require_hotel(
    db: Session,
    tenant: TenantContext,
    hotel_id: UUID,
):
    hotel = Repository.get_hotel(
        db,
        hotel_id,
        organization_id=tenant.organization_id,
        branch_id=tenant.branch_id,
    )

    if hotel is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hotel not found or unavailable.",
        )

    return hotel


# ===========================================================================
# CUSTOMERS
# ===========================================================================

@router.get(
    "/customers",
    response_model=list[CustomerResponse],
)
def list_customers(
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("guests.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    search: str | None = Query(default=None, max_length=150),
    active_only: bool = True,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    return Repository.list_customers(
        db,
        tenant.organization_id,
        search=search.strip() if search else None,
        active_only=active_only,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/customers/duplicates",
)
def find_customer_duplicates(
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("guests.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    email: str | None = Query(default=None, max_length=255),
    phone: str | None = Query(default=None, max_length=50),
    passport_number: str | None = Query(default=None, max_length=100),
):
    email_value = email.strip().lower() if email else None
    phone_value = phone.strip() if phone else None
    passport_value = passport_number.strip().lower() if passport_number else None

    if not any((email_value, phone_value, passport_value)):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="At least one guest identifier must be provided.",
        )

    return Repository.find_customer_duplicates(
        db,
        tenant.organization_id,
        email=email_value or None,
        phone=phone_value or None,
        passport_number=passport_value or None,
    )


@router.post(
    "/customers",
    response_model=CustomerResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_customer(
    payload: CustomerCreate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("guests.create")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    data = payload.model_dump()

    if data["email"]:
        data["email"] = data["email"].strip().lower() or None

    if data["passport_number"]:
        data["passport_number"] = data["passport_number"].strip() or None

    customer = Repository.create_customer(
        db,
        tenant.organization_id,
        data,
    )

    _commit(db)
    return customer


@router.post(
    "/customers/check-duplicates",
)
def check_customer_duplicates(
    payload: CustomerCreate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("guests.create")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    data = payload.model_dump()

    email = (data.get("email") or "").strip().lower() or None
    passport_number = (
        (data.get("passport_number") or "").strip().lower() or None
    )
    phone = (data.get("phone") or "").strip()

    return Repository.find_customer_duplicates(
        db,
        tenant.organization_id,
        email=email,
        passport_number=passport_number,
        phone=phone,
    )


@router.get(
    "/customers/{customer_id}",
    response_model=CustomerResponse,
)
def get_customer(
    customer_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("guests.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    return _require_record(
        Repository.get_customer(
            db,
            tenant.organization_id,
            customer_id,
        )
    )


@router.get("/customers/{customer_id}/reservations")
def get_customer_reservations(
    customer_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("guests.view", "reservations.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    _require_record(
        Repository.get_customer(
            db,
            tenant.organization_id,
            customer_id,
        )
    )
    return Repository.list_customer_reservations(
        db,
        tenant.organization_id,
        customer_id,
        branch_id=tenant.branch_id,
    )


@router.patch(
    "/customers/{customer_id}",
    response_model=CustomerResponse,
)
def update_customer(
    customer_id: UUID,
    payload: CustomerUpdate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("guests.update")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    data = payload.model_dump(exclude_unset=True)

    if not data:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="At least one field must be provided.",
        )

    if data.get("email") is not None:
        data["email"] = data["email"].strip().lower() or None

    if data.get("passport_number") is not None:
        data["passport_number"] = data["passport_number"].strip() or None

    customer = Repository.update_customer(
        db,
        tenant.organization_id,
        customer_id,
        data,
    )

    _require_record(customer)
    _commit(db)

    return customer


@router.delete(
    "/customers/{customer_id}",
    response_model=CustomerResponse,
)
def deactivate_customer(
    customer_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("guests.update")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    customer = Repository.update_customer(
        db,
        tenant.organization_id,
        customer_id,
        {"is_active": False},
    )

    _require_record(customer)
    _commit(db)

    return customer


# ===========================================================================
# HOTELS
# ===========================================================================

@router.get(
    "/hotels",
    response_model=list[HotelResponse],
)
def list_hotels(
    tenant: Annotated[
        TenantContext,
        Depends(get_tenant_context),
    ],
    db: Annotated[Session, Depends(get_db)],
    active_only: bool = True,
):
    return Repository.list_hotels(
        db,
        tenant.organization_id,
        branch_id=tenant.branch_id,
        active_only=active_only,
    )


# ===========================================================================
# ROOM TYPES
# ===========================================================================

@router.get(
    "/hotels/{hotel_id}/room-types",
    response_model=list[RoomTypeResponse],
)
def list_room_types(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("rooms.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    active_only: bool = True,
):
    _require_hotel(db, tenant, hotel_id)

    return Repository.list_room_types(
        db,
        hotel_id,
        active_only=active_only,
    )


@router.post(
    "/room-types",
    response_model=RoomTypeResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_room_type(
    payload: RoomTypeCreate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("rooms.manage")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    _require_hotel(db, tenant, payload.hotel_id)

    room_type = Repository.create_room_type(
        db,
        payload.model_dump(),
    )

    _commit(db)
    return room_type


@router.patch(
    "/room-types/{room_type_id}",
    response_model=RoomTypeResponse,
)
def update_room_type(
    room_type_id: UUID,
    payload: RoomTypeUpdate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("rooms.manage")),
    ],
    db: Annotated[Session, Depends(get_db)],
    hotel_id: Annotated[UUID, Query()],
):
    _require_hotel(db, tenant, hotel_id)

    data = payload.model_dump(exclude_unset=True)

    if not data:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="At least one field must be provided.",
        )

    room_type = Repository.update_room_type(
        db,
        hotel_id,
        room_type_id,
        data,
    )

    _require_record(room_type)
    _commit(db)

    return room_type


@router.delete(
    "/room-types/{room_type_id}",
    response_model=RoomTypeResponse,
)
def deactivate_room_type(
    room_type_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("rooms.manage")),
    ],
    db: Annotated[Session, Depends(get_db)],
    hotel_id: Annotated[UUID, Query()],
):
    _require_hotel(db, tenant, hotel_id)

    room_type = Repository.update_room_type(
        db,
        hotel_id,
        room_type_id,
        {"is_active": False},
    )

    _require_record(room_type)
    _commit(db)

    return room_type


# ===========================================================================
# ROOMS
# ===========================================================================

@router.get(
    "/hotels/{hotel_id}/rooms",
)
def list_rooms(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("rooms.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    room_status: Annotated[
        RoomStatus | None,
        Query(alias="status"),
    ] = None,
    room_type_id: UUID | None = None,
):
    _require_hotel(db, tenant, hotel_id)

    return Repository.list_rooms(
        db,
        hotel_id,
        status_filter=room_status,
        room_type_id=room_type_id,
    )


@router.post(
    "/rooms",
    response_model=RoomResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_room(
    payload: RoomCreate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("rooms.manage")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    _require_hotel(db, tenant, payload.hotel_id)

    room_type = Repository.get_room_type(
        db,
        payload.hotel_id,
        payload.room_type_id,
    )

    _require_record(
        room_type,
        "Room type not found in this hotel.",
    )

    if not room_type["is_active"]:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot assign an inactive room type.",
        )

    room = Repository.create_room(
        db,
        payload.model_dump(),
    )

    _commit(db)
    return room


@router.patch(
    "/rooms/{room_id}",
    response_model=RoomResponse,
)
def update_room(
    room_id: UUID,
    payload: RoomUpdate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("rooms.manage")),
    ],
    db: Annotated[Session, Depends(get_db)],
    hotel_id: Annotated[UUID, Query()],
):
    _require_hotel(db, tenant, hotel_id)

    data = payload.model_dump(exclude_unset=True)

    if not data:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="At least one field must be provided.",
        )

    if data.get("room_type_id") is not None:
        room_type = Repository.get_room_type(
            db,
            hotel_id,
            data["room_type_id"],
        )

        _require_record(
            room_type,
            "Room type not found in this hotel.",
        )

        if not room_type["is_active"]:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot assign an inactive room type.",
            )

    requested_status = data.pop("status", None)
    if requested_status is not None:
        from app.repositories.reservations_repository import ReservationsRepository

        try:
            status_result = ReservationsRepository.update_room_status(
                db, hotel_id, room_id, requested_status
            )
        except ValueError as exc:
            db.rollback()
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        _require_record(status_result)

    room = Repository.update_room(
        db,
        hotel_id,
        room_id,
        data,
    )

    _require_record(room)
    _commit(db)

    return room
