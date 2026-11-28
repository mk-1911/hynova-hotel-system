
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)


def _reject_null_fields(data: object, fields: tuple[str, ...]) -> object:
    if isinstance(data, dict):
        for field in fields:
            if field in data and data[field] is None:
                raise ValueError(f"{field} cannot be null.")
    return data


class StrictSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")


ReservationStatus = Literal[
    "Pending",
    "Confirmed",
    "Checked_In",
    "Checked_Out",
    "Cancelled",
    "No_Show",
]


class ReservationRoomCreate(StrictSchema):
    room_id: UUID
    nightly_rate: Decimal = Field(
        gt=0,
        max_digits=12,
        decimal_places=2,
    )
    adults_count: int = Field(default=1, ge=0, le=100)
    children_count: int = Field(default=0, ge=0, le=100)

    @model_validator(mode="after")
    def validate_guest_count(self):
        if self.adults_count + self.children_count < 1:
            raise ValueError("At least one guest is required.")
        return self


class ReservationCreate(StrictSchema):
    hotel_id: UUID
    customer_id: UUID
    check_in: date
    check_out: date
    rooms: Annotated[
        list[ReservationRoomCreate],
        Field(min_length=1, max_length=50),
    ]

    @model_validator(mode="after")
    def validate_dates(self):
        if self.check_in >= self.check_out:
            raise ValueError("Check-out must be after check-in.")
        return self


class ReservationUpdate(StrictSchema):
    check_in: date | None = None
    check_out: date | None = None

    @model_validator(mode="before")
    @classmethod
    def reject_null_dates(cls, data: object) -> object:
        return _reject_null_fields(data, ("check_in", "check_out"))

    @model_validator(mode="after")
    def validate_dates(self):
        if self.check_in is not None and self.check_out is not None:
            if self.check_in >= self.check_out:
                raise ValueError("Check-out must be after check-in.")
        return self


class ReservationCancel(StrictSchema):
    reason: str | None = Field(default=None, max_length=2000)


class ReservationRoomResponse(BaseModel):
    id: UUID
    reservation_id: UUID
    room_id: UUID
    hotel_id: UUID
    room_number: str | None = None
    room_type_name: str | None = None
    room_status: str | None = None
    nightly_rate: Decimal
    adults_count: int
    children_count: int
    created_at: datetime


class ReservationResponse(BaseModel):
    id: UUID
    organization_id: UUID
    hotel_id: UUID
    customer_id: UUID
    booking_number: str
    booking_date: datetime
    check_in: date
    check_out: date
    status: ReservationStatus
    created_by_id: UUID
    actual_check_in_at: datetime | None
    actual_check_out_at: datetime | None
    cancelled_at: datetime | None
    cancellation_reason: str | None
    created_at: datetime
    updated_at: datetime


class ReservationDetailResponse(ReservationResponse):
    customer_name: str | None = None
    customer_phone: str | None = None
    customer_email: str | None = None
    rooms: list[ReservationRoomResponse]


class ReservationAvailabilityResponse(BaseModel):
    room_id: UUID
    room_number: str
    room_type_id: UUID
    room_type_name: str
    capacity: int
    base_rate: Decimal
    status: str
    is_available: bool


class RoomRackRoomResponse(BaseModel):
    id: UUID
    hotel_id: UUID
    room_type_id: UUID
    room_number: str
    floor_number: int
    status: str
    room_type_name: str
    room_capacity: int
    base_rate: Decimal


class RoomRackReservationResponse(BaseModel):
    id: UUID
    booking_number: str
    customer_id: UUID
    customer_name: str
    customer_phone: str | None
    check_in: date
    check_out: date
    status: ReservationStatus
    room_id: UUID
    room_number: str


class RoomRackResponse(BaseModel):
    rooms: list[RoomRackRoomResponse]
    reservations: list[RoomRackReservationResponse]
