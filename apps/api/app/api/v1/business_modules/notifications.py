from typing import Annotated
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.api.dependencies.auth import get_current_user
from app.api.dependencies.tenant import TenantContext, get_tenant_context
from app.db.session import get_db
from app.models.user import User
from .common import SCHEMA, _commit, _exec_safe

router = APIRouter(prefix='/notifications', tags=['Notifications'])


def _sync_operational_notifications(tenant: TenantContext, current_user: User, db: Session) -> None:
    if 'reservations.view' not in tenant.permissions:
        return
    branch_clause = "AND h.branch_id=:branch" if tenant.branch_id is not None else ""
    params = {'org':tenant.organization_id,'user':current_user.id}
    if tenant.branch_id is not None:
        params['branch'] = tenant.branch_id
    _exec_safe(db, f"""INSERT INTO {SCHEMA}.notifications(organization_id,recipient_user_id,hotel_id,notification_type,title,body,target_path,dedupe_key)
      SELECT r.organization_id,:user,r.hotel_id,'arrival','Upcoming arrival',c.full_name || ' is expected on ' || r.check_in::text,'/front-desk','arrival:'||r.id::text||':'||CAST(:user AS text)
      FROM {SCHEMA}.reservations r JOIN {SCHEMA}.hotels h ON h.id=r.hotel_id AND h.organization_id=r.organization_id
      JOIN {SCHEMA}.customers c ON c.id=r.customer_id AND c.organization_id=r.organization_id
      WHERE r.organization_id=:org {branch_clause} AND r.status NOT IN ('Cancelled','No_Show')
        AND r.check_in BETWEEN CURRENT_DATE AND CURRENT_DATE+1
      ON CONFLICT (dedupe_key) DO NOTHING""", params)
    _exec_safe(db, f"""INSERT INTO {SCHEMA}.notifications(organization_id,recipient_user_id,hotel_id,notification_type,title,body,target_path,dedupe_key)
      SELECT r.organization_id,:user,r.hotel_id,'departure','Upcoming departure',c.full_name || ' is expected to depart on ' || r.check_out::text,'/front-desk','departure:'||r.id::text||':'||CAST(:user AS text)
      FROM {SCHEMA}.reservations r JOIN {SCHEMA}.hotels h ON h.id=r.hotel_id AND h.organization_id=r.organization_id
      JOIN {SCHEMA}.customers c ON c.id=r.customer_id AND c.organization_id=r.organization_id
      WHERE r.organization_id=:org {branch_clause} AND r.status NOT IN ('Cancelled','No_Show')
        AND r.check_out BETWEEN CURRENT_DATE AND CURRENT_DATE+1
      ON CONFLICT (dedupe_key) DO NOTHING""", params)
    _commit(db)


@router.get('')
def list_notifications(
    tenant: Annotated[TenantContext, Depends(get_tenant_context)],
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    unread_only: bool = False,
    limit: int = Query(50, ge=1, le=200),
):
    _sync_operational_notifications(tenant, current_user, db)
    rows = _exec_safe(db, f"SELECT id,notification_type AS type,title,body AS subtitle,target_path,is_read,created_at FROM {SCHEMA}.notifications WHERE organization_id=:org AND recipient_user_id=:user AND (:unread=FALSE OR is_read=FALSE) ORDER BY created_at DESC LIMIT :limit", {'org':tenant.organization_id,'user':current_user.id,'unread':unread_only,'limit':limit}).mappings().all()
    return [dict(r) for r in rows]

@router.get('/unread-count')
def unread_count(tenant: Annotated[TenantContext, Depends(get_tenant_context)], current_user: Annotated[User, Depends(get_current_user)], db: Annotated[Session, Depends(get_db)]):
    _sync_operational_notifications(tenant, current_user, db)
    row = _exec_safe(db, f"SELECT count(*) AS count FROM {SCHEMA}.notifications WHERE organization_id=:org AND recipient_user_id=:user AND is_read=FALSE", {'org':tenant.organization_id,'user':current_user.id}).mappings().one()
    return dict(row)

@router.patch('/{notification_id}/read')
def mark_read(notification_id: UUID, tenant: Annotated[TenantContext, Depends(get_tenant_context)], current_user: Annotated[User, Depends(get_current_user)], db: Annotated[Session, Depends(get_db)]):
    row = _exec_safe(db, f"UPDATE {SCHEMA}.notifications SET is_read=TRUE,read_at=now() WHERE id=:id AND organization_id=:org AND recipient_user_id=:user RETURNING id,is_read,read_at", {'id':notification_id,'org':tenant.organization_id,'user':current_user.id}).mappings().first()
    if not row: raise HTTPException(404,'Notification not found')
    _commit(db); return dict(row)

@router.post('/read-all')
def mark_all_read(tenant: Annotated[TenantContext, Depends(get_tenant_context)], current_user: Annotated[User, Depends(get_current_user)], db: Annotated[Session, Depends(get_db)]):
    result = _exec_safe(db, f"UPDATE {SCHEMA}.notifications SET is_read=TRUE,read_at=now() WHERE organization_id=:org AND recipient_user_id=:user AND is_read=FALSE", {'org':tenant.organization_id,'user':current_user.id})
    count = result.rowcount; _commit(db); return {'updated':count}
