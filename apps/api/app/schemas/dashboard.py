from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class DashboardMetrics(BaseModel):
    total_rooms: int
    available_rooms: int
    occupied_rooms: int
    reserved_rooms: int
    cleaning_rooms: int
    maintenance_rooms: int
    out_of_service_rooms: int
    operational_rooms: int
    occupancy_rate: float
    arrivals_today: int
    departures_today: int
    in_house_guests: int
    upcoming_reservations_count: int
    revenue_today: Decimal
    revenue_this_month: Decimal
    expenses_this_month: Decimal
    outstanding_balances: Decimal
    low_stock_count: int


class DashboardRoomStatus(BaseModel):
    status: Literal[
        "Available",
        "Occupied",
        "Reserved",
        "Cleaning",
        "Maintenance",
        "Out_of_Service",
    ]
    count: int


class DashboardUpcomingArrival(BaseModel):
    reservation_id: UUID
    booking_number: str
    customer_name: str
    check_in: date
    check_out: date
    status: Literal["Pending", "Confirmed"]
    room_count: int
    guest_count: int


class DashboardRecentReservation(BaseModel):
    reservation_id: UUID
    booking_number: str
    customer_name: str
    check_in: date
    check_out: date
    status: str
    room_count: int
    estimated_total: Decimal


class DashboardRecentTransaction(BaseModel):
    id: UUID
    transaction_type: str
    description: str
    amount: Decimal
    currency: str
    transaction_date: date
    payment_method: str | None = None


class DashboardTrendPoint(BaseModel):
    date: date
    occupancy_rate: float
    occupied_rooms: int
    revenue: Decimal
    expenses: Decimal


class DashboardBookingDistribution(BaseModel):
    status: str
    count: int


class HotelDashboardResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    hotel_id: UUID
    hotel_name: str
    as_of_date: date
    date_from: date
    date_to: date
    metrics: DashboardMetrics
    room_status: list[DashboardRoomStatus]
    upcoming_arrivals: list[DashboardUpcomingArrival]
    recent_reservations: list[DashboardRecentReservation]
    recent_transactions: list[DashboardRecentTransaction]
    occupancy_trends: list[DashboardTrendPoint]
    booking_status_distribution: list[DashboardBookingDistribution]
