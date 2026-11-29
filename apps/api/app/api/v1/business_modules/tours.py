from datetime import date
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.dependencies.permissions import require_permission
from app.api.dependencies.tenant import TenantContext
from app.db.session import get_db
from .common import SCHEMA, _commit, _exec_safe

router = APIRouter(prefix="/tours", tags=["Tours"])

class PackageIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=180)
    destination: str = Field(min_length=2, max_length=180)
    duration_days: int = Field(default=1, ge=1, le=365)
    description: str | None = None
    base_price: Decimal = Field(ge=0)
    is_active: bool = True

class DepartureIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tour_package_id: UUID
    departure_date: date
    return_date: date
    capacity: int = Field(gt=0, le=5000)
    price_per_person: Decimal = Field(ge=0)
    status: Literal['Scheduled','Confirmed','Boarding','In_Progress','Completed','Cancelled','Delayed'] = 'Scheduled'
    @model_validator(mode='after')
    def valid_dates(self):
        if self.return_date < self.departure_date:
            raise ValueError('Return date cannot precede departure date')
        return self


class DepartureUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    departure_date: date | None = None
    return_date: date | None = None
    capacity: int | None = Field(default=None, gt=0, le=5000)
    price_per_person: Decimal | None = Field(default=None, ge=0)
    status: Literal['Scheduled','Confirmed','Boarding','In_Progress','Completed','Cancelled','Delayed'] | None = None

class BookingUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    persons_count: int | None = Field(default=None, ge=1, le=500)
    customer_id: UUID | None = None

class BookingIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tour_departure_id: UUID
    customer_id: UUID
    booking_number: str = Field(min_length=2, max_length=80)
    persons_count: int = Field(default=1, ge=1, le=500)
    status: Literal['Pending','Confirmed','Completed','Cancelled','No_Show','Rejected'] = 'Pending'

@router.get('/packages')
def packages(tenant: Annotated[TenantContext, Depends(require_permission('tours.view'))], db: Annotated[Session, Depends(get_db)], include_inactive: bool = False):
    rows = _exec_safe(db, f"SELECT * FROM {SCHEMA}.tour_packages WHERE organization_id=:org AND (:all OR is_active) ORDER BY name", {'org':tenant.organization_id,'all':include_inactive}).mappings().all()
    return [dict(r) for r in rows]

@router.post('/packages', status_code=201)
def create_package(payload: PackageIn, tenant: Annotated[TenantContext, Depends(require_permission('tours.manage'))], db: Annotated[Session, Depends(get_db)]):
    row = _exec_safe(db, f"INSERT INTO {SCHEMA}.tour_packages(organization_id,name,destination,duration_days,description,base_price,is_active) VALUES(:org,:name,:destination,:duration,:description,:price,:active) RETURNING *", {'org':tenant.organization_id,'name':payload.name.strip(),'destination':payload.destination.strip(),'duration':payload.duration_days,'description':payload.description,'price':payload.base_price,'active':payload.is_active}).mappings().one()
    _commit(db); return dict(row)

@router.patch('/packages/{package_id}')
def update_package(package_id: UUID, payload: PackageIn, tenant: Annotated[TenantContext, Depends(require_permission('tours.manage'))], db: Annotated[Session, Depends(get_db)]):
    row = _exec_safe(db, f"UPDATE {SCHEMA}.tour_packages SET name=:name,destination=:destination,duration_days=:duration,description=:description,base_price=:price,is_active=:active,updated_at=now() WHERE id=:id AND organization_id=:org RETURNING *", {'id':package_id,'org':tenant.organization_id,'name':payload.name.strip(),'destination':payload.destination.strip(),'duration':payload.duration_days,'description':payload.description,'price':payload.base_price,'active':payload.is_active}).mappings().first()
    if not row: raise HTTPException(404,'Tour package not found')
    _commit(db); return dict(row)

@router.get("/departures")
def departures(
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("tours.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    date_from: date | None = None,
    date_to: date | None = None,
):
    rows = _exec_safe(
        db,
        f"""
        SELECT
            d.*,
            p.name AS package_name,
            p.destination,
            COALESCE(
                (
                    SELECT SUM(b.persons_count)
                    FROM {SCHEMA}.tour_bookings b
                    WHERE b.tour_departure_id = d.id
                      AND b.organization_id = d.organization_id
                      AND b.status IN ('Pending', 'Confirmed')
                ),
                0
            ) AS booked
        FROM {SCHEMA}.tour_departures d
        JOIN {SCHEMA}.tour_packages p
          ON p.id = d.tour_package_id
         AND p.organization_id = d.organization_id
        WHERE d.organization_id = :org
          AND (
              CAST(:df AS DATE) IS NULL
              OR d.departure_date >= CAST(:df AS DATE)
          )
          AND (
              CAST(:dt AS DATE) IS NULL
              OR d.departure_date <= CAST(:dt AS DATE)
          )
        ORDER BY d.departure_date
        """,
        {
            "org": tenant.organization_id,
            "df": date_from,
            "dt": date_to,
        },
    ).mappings().all()

    return [dict(row) for row in rows]

@router.post('/departures', status_code=201)
def create_departure(payload: DepartureIn, tenant: Annotated[TenantContext, Depends(require_permission('tours.manage'))], db: Annotated[Session, Depends(get_db)]):
    exists = _exec_safe(db, f"SELECT 1 FROM {SCHEMA}.tour_packages WHERE id=:id AND organization_id=:org", {'id':payload.tour_package_id,'org':tenant.organization_id}).first()
    if not exists: raise HTTPException(404,'Tour package not found')
    row = _exec_safe(db, f"INSERT INTO {SCHEMA}.tour_departures(tour_package_id,departure_date,return_date,capacity,price_per_person,status,organization_id) VALUES(:pkg,:start,:end,:capacity,:price,:status,:org) RETURNING *", {'pkg':payload.tour_package_id,'start':payload.departure_date,'end':payload.return_date,'capacity':payload.capacity,'price':payload.price_per_person,'status':payload.status,'org':tenant.organization_id}).mappings().one()
    _commit(db); return dict(row)

@router.patch('/departures/{departure_id}')
def update_departure(departure_id: UUID, payload: DepartureUpdate, tenant: Annotated[TenantContext, Depends(require_permission('tours.manage'))], db: Annotated[Session, Depends(get_db)]):
    fields = payload.model_dump(exclude_unset=True)
    if not fields: raise HTTPException(422,'No changes supplied')
    current = _exec_safe(db, f"SELECT * FROM {SCHEMA}.tour_departures WHERE id=:id AND organization_id=:org FOR UPDATE", {'id':departure_id,'org':tenant.organization_id}).mappings().first()
    if not current: raise HTTPException(404,'Departure not found')
    start = fields.get('departure_date', current['departure_date']); end = fields.get('return_date', current['return_date'])
    if end < start: raise HTTPException(422,'Return date cannot precede departure date')
    new_capacity = fields.get('capacity', current['capacity'])
    booked = _exec_safe(db, f"SELECT COALESCE(sum(persons_count),0) FROM {SCHEMA}.tour_bookings WHERE tour_departure_id=:id AND organization_id=:org AND status IN ('Pending','Confirmed')", {'id':departure_id,'org':tenant.organization_id}).scalar_one()
    if new_capacity < booked: raise HTTPException(409,'Capacity cannot be lower than already booked seats')
    if fields.get('status') == 'Cancelled' and int(booked) > 0:
        raise HTTPException(409,'Cancel or reassign active bookings before cancelling this departure')
    params = {'id':departure_id,'org':tenant.organization_id,**fields}
    sets = ','.join(f"{k}=:{k}" for k in fields)
    row = _exec_safe(db, f"UPDATE {SCHEMA}.tour_departures SET {sets},updated_at=now() WHERE id=:id AND organization_id=:org RETURNING *", params).mappings().one()
    _commit(db); return dict(row)

@router.get('/bookings')
def bookings(tenant: Annotated[TenantContext, Depends(require_permission('tours.view'))], db: Annotated[Session, Depends(get_db)], limit: int = Query(100,ge=1,le=300), offset: int = Query(0,ge=0)):
    rows = _exec_safe(db, f"""SELECT b.*,c.full_name AS guest_name,p.name AS package_name,d.departure_date
      FROM {SCHEMA}.tour_bookings b JOIN {SCHEMA}.customers c ON c.id=b.customer_id AND c.organization_id=b.organization_id
      JOIN {SCHEMA}.tour_departures d ON d.id=b.tour_departure_id AND d.organization_id=b.organization_id
      JOIN {SCHEMA}.tour_packages p ON p.id=d.tour_package_id AND p.organization_id=d.organization_id
      WHERE b.organization_id=:org ORDER BY b.booking_date DESC LIMIT :limit OFFSET :offset""", {'org':tenant.organization_id,'limit':limit,'offset':offset}).mappings().all()
    return [dict(r) for r in rows]

@router.post('/bookings', status_code=201)
def create_booking(payload: BookingIn, tenant: Annotated[TenantContext, Depends(require_permission('tours.manage'))], db: Annotated[Session, Depends(get_db)]):
    departure = _exec_safe(db, f"SELECT d.*, (SELECT COALESCE(sum(persons_count),0) FROM {SCHEMA}.tour_bookings WHERE tour_departure_id=d.id AND organization_id=d.organization_id AND status IN ('Pending','Confirmed')) AS booked FROM {SCHEMA}.tour_departures d WHERE d.id=:id AND d.organization_id=:org FOR UPDATE", {'id':payload.tour_departure_id,'org':tenant.organization_id}).mappings().first()
    if not departure: raise HTTPException(404,'Departure not found')
    if departure['status'] == 'Cancelled': raise HTTPException(409,'Cannot book a cancelled departure')
    if int(departure['booked']) + payload.persons_count > departure['capacity']: raise HTTPException(409,'Departure capacity exceeded')
    customer = _exec_safe(db, f"SELECT 1 FROM {SCHEMA}.customers WHERE id=:id AND organization_id=:org", {'id':payload.customer_id,'org':tenant.organization_id}).first()
    if not customer: raise HTTPException(404,'Guest not found')
    amount = Decimal(departure['price_per_person']) * payload.persons_count
    row = _exec_safe(db, f"INSERT INTO {SCHEMA}.tour_bookings(organization_id,tour_departure_id,customer_id,booking_number,persons_count,total_amount,status) VALUES(:org,:departure,:customer,:number,:persons,:amount,:status) RETURNING *", {'org':tenant.organization_id,'departure':payload.tour_departure_id,'customer':payload.customer_id,'number':payload.booking_number.strip(),'persons':payload.persons_count,'amount':amount,'status':payload.status}).mappings().one()
    _commit(db); return dict(row)

@router.patch('/bookings/{booking_id}')
def update_booking(booking_id: UUID, payload: BookingUpdate, tenant: Annotated[TenantContext, Depends(require_permission('tours.manage'))], db: Annotated[Session, Depends(get_db)]):
    current = _exec_safe(db, f"SELECT b.*,d.price_per_person FROM {SCHEMA}.tour_bookings b JOIN {SCHEMA}.tour_departures d ON d.id=b.tour_departure_id AND d.organization_id=b.organization_id WHERE b.id=:id AND b.organization_id=:org FOR UPDATE OF b", {'id':booking_id,'org':tenant.organization_id}).mappings().first()
    if not current: raise HTTPException(404,'Booking not found')
    fields = payload.model_dump(exclude_unset=True)
    if not fields: raise HTTPException(422,'No changes supplied')
    if 'customer_id' in fields and not _exec_safe(db, f"SELECT 1 FROM {SCHEMA}.customers WHERE id=:id AND organization_id=:org", {'id':fields['customer_id'],'org':tenant.organization_id}).first(): raise HTTPException(404,'Guest not found')
    persons = fields.get('persons_count', current['persons_count'])
    departure = _exec_safe(db, f"SELECT capacity,status FROM {SCHEMA}.tour_departures WHERE id=:id AND organization_id=:org FOR UPDATE", {'id':current['tour_departure_id'],'org':tenant.organization_id}).mappings().one()
    if departure['status'] == 'Cancelled' and current['status'] not in ('Cancelled','Rejected','No_Show','Completed'):
        raise HTTPException(409,'Cannot modify an active booking for a cancelled departure')
    if persons != current['persons_count'] and current['status'] in ('Pending','Confirmed'):
        reserved = _exec_safe(db, f"SELECT COALESCE(sum(persons_count),0) FROM {SCHEMA}.tour_bookings WHERE tour_departure_id=:departure AND organization_id=:org AND status IN ('Pending','Confirmed') AND id<>:id", {'departure':current['tour_departure_id'],'org':tenant.organization_id,'id':booking_id}).scalar_one()
        if int(reserved)+persons > departure['capacity']: raise HTTPException(409,'Departure capacity exceeded')
    fields['total_amount'] = Decimal(current['price_per_person']) * persons
    params = {'id':booking_id,'org':tenant.organization_id,**fields}
    sets = ','.join(f"{k}=:{k}" for k in fields)
    row = _exec_safe(db, f"UPDATE {SCHEMA}.tour_bookings SET {sets},updated_at=now() WHERE id=:id AND organization_id=:org RETURNING *", params).mappings().one()
    _commit(db); return dict(row)

@router.patch('/bookings/{booking_id}/status')
def update_booking_status(booking_id: UUID, new_status: Literal['Pending','Confirmed','Completed','Cancelled','No_Show','Rejected'], tenant: Annotated[TenantContext, Depends(require_permission('tours.manage'))], db: Annotated[Session, Depends(get_db)]):
    current = _exec_safe(db, f"SELECT * FROM {SCHEMA}.tour_bookings WHERE id=:id AND organization_id=:org FOR UPDATE", {'id':booking_id,'org':tenant.organization_id}).mappings().first()
    if not current: raise HTTPException(404,'Booking not found')
    departure = _exec_safe(db, f"SELECT capacity,status FROM {SCHEMA}.tour_departures WHERE id=:id AND organization_id=:org FOR UPDATE", {'id':current['tour_departure_id'],'org':tenant.organization_id}).mappings().first()
    if not departure: raise HTTPException(404,'Departure not found')
    if departure['status'] == 'Cancelled' and new_status in ('Pending','Confirmed'):
        raise HTTPException(409,'Cannot confirm a booking for a cancelled departure')
    if new_status in ('Pending','Confirmed') and current['status'] not in ('Pending','Confirmed'):
        reserved = _exec_safe(db, f"SELECT COALESCE(sum(persons_count),0) FROM {SCHEMA}.tour_bookings WHERE tour_departure_id=:departure AND organization_id=:org AND status IN ('Pending','Confirmed') AND id<>:id", {'departure':current['tour_departure_id'],'org':tenant.organization_id,'id':booking_id}).scalar_one()
        if int(reserved)+int(current['persons_count']) > departure['capacity']:
            raise HTTPException(409,'Departure capacity exceeded')
    row = _exec_safe(db, f"UPDATE {SCHEMA}.tour_bookings SET status=:status,updated_at=now() WHERE id=:id AND organization_id=:org RETURNING *", {'status':new_status,'id':booking_id,'org':tenant.organization_id}).mappings().one()
    _commit(db); return dict(row)
