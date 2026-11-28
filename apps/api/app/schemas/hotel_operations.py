
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


NonEmptyName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=150),
]

PhoneNumber = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=3, max_length=40),
]

RoomStatus = Literal[
    "Available",
    "Occupied",
    "Reserved",
    "Maintenance",
    "Cleaning",
    "Out_of_Service",
]


def _reject_null_fields(data: object, fields: tuple[str, ...]) -> object:
    if isinstance(data, dict):
        for field in fields:
            if field in data and data[field] is None:
                raise ValueError(f"{field} cannot be null.")
    return data


class StrictSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---------------------------------------------------------------------------
# Customers
# ---------------------------------------------------------------------------

class CustomerCreate(StrictSchema):
    full_name: NonEmptyName
    email: str | None = Field(default=None, max_length=255)
    phone: PhoneNumber
    nationality: str | None = Field(default=None, max_length=100)
    passport_number: str | None = Field(default=None, max_length=100)


class CustomerUpdate(StrictSchema):
    full_name: NonEmptyName | None = None
    email: str | None = Field(default=None, max_length=255)
    phone: PhoneNumber | None = None
    nationality: str | None = Field(default=None, max_length=100)
    passport_number: str | None = Field(default=None, max_length=100)
    is_active: bool | None = None

    @model_validator(mode="before")
    @classmethod
    def reject_null_required_fields(cls, data: object) -> object:
        return _reject_null_fields(
            data,
            ("full_name", "phone", "is_active"),
        )


class CustomerResponse(BaseModel):
    id: UUID
    organization_id: UUID
    full_name: str
    email: str | None
    phone: str
    nationality: str | None
    passport_number: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    stays: int = 0
    last_stay: date | None = None
    lifetime_spend: Decimal = Decimal("0")


# ---------------------------------------------------------------------------
# Hotels
# ---------------------------------------------------------------------------

class HotelResponse(BaseModel):
    id: UUID
    organization_id: UUID
    branch_id: UUID
    name: str
    address: str | None
    star_rating: Decimal | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Room Types
# ---------------------------------------------------------------------------

class RoomTypeCreate(StrictSchema):
    hotel_id: UUID
    name: NonEmptyName
    capacity: int = Field(ge=1, le=100)
    base_rate: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    description: str | None = Field(default=None, max_length=2000)


class RoomTypeUpdate(StrictSchema):
    name: NonEmptyName | None = None
    capacity: int | None = Field(default=None, ge=1, le=100)
    base_rate: Decimal | None = Field(
        default=None,
        ge=0,
        max_digits=12,
        decimal_places=2,
    )
    description: str | None = Field(default=None, max_length=2000)
    is_active: bool | None = None

    @model_validator(mode="before")
    @classmethod
    def reject_null_required_fields(cls, data: object) -> object:
        return _reject_null_fields(
            data,
            ("name", "capacity", "base_rate", "is_active"),
        )


class RoomTypeResponse(BaseModel):
    id: UUID
    hotel_id: UUID
    name: str
    capacity: int
    base_rate: Decimal
    description: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Rooms
# ---------------------------------------------------------------------------

class RoomCreate(StrictSchema):
    hotel_id: UUID
    room_type_id: UUID
    room_number: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=30),
    ]
    floor_number: int = Field(default=0, ge=-10, le=200)


class RoomUpdate(StrictSchema):
    room_type_id: UUID | None = None
    room_number: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=30),
    ] | None = None
    floor_number: int | None = Field(default=None, ge=-10, le=200)
    status: RoomStatus | None = None

    @model_validator(mode="before")
    @classmethod
    def reject_null_required_fields(cls, data: object) -> object:
        return _reject_null_fields(
            data,
            ("room_type_id", "room_number", "floor_number", "status"),
        )


class RoomResponse(BaseModel):
    id: UUID
    hotel_id: UUID
    room_type_id: UUID
    room_number: str
    floor_number: int
    status: RoomStatus
    created_at: datetime
    updated_at: datetime
