import hashlib
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.dependencies.auth import get_current_user
from app.api.dependencies.permissions import require_permission
from app.api.dependencies.tenant import TenantContext, get_tenant_context
from app.core.config import settings
from app.core.passwords import hash_password
from app.db.session import get_db
from app.db.rls import set_rls_context
from app.models.user import User
from app.services.email_service import EmailDeliveryError, EmailService
from .common import SCHEMA, _commit, _exec_safe

router = APIRouter(prefix='/staff', tags=['Staff'])

class InviteCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    email: EmailStr
    role_code: str = Field(pattern='^(manager|receptionist|front_desk)$')
    branch_id: UUID | None = None

class MemberRoleUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    role_code: str = Field(pattern='^(manager|receptionist|front_desk)$')

class InviteAccept(BaseModel):
    model_config = ConfigDict(extra='forbid')
    token: str = Field(min_length=32, max_length=256)
    username: str = Field(min_length=3, max_length=100, pattern='^[A-Za-z0-9_.-]+$')
    first_name: str = Field(min_length=1, max_length=125)
    last_name: str = Field(min_length=1, max_length=125)
    password: str = Field(min_length=12, max_length=128)

@router.get('/members')
def list_members(tenant: Annotated[TenantContext, Depends(require_permission('users.manage'))], db: Annotated[Session, Depends(get_db)]):
    branch_filter = "AND m.branch_id IS NOT DISTINCT FROM :branch" if tenant.branch_id is not None else ""
    params = {'org':tenant.organization_id}
    if tenant.branch_id is not None: params['branch'] = tenant.branch_id
    rows = _exec_safe(db, f"""SELECT m.id AS membership_id,u.id AS user_id,u.username,u.email,u.first_name,u.last_name,u.is_active,
      m.branch_id,r.role_code,r.name AS role_name,m.created_at
      FROM {SCHEMA}.memberships m JOIN {SCHEMA}.users u ON u.id=m.user_id
      JOIN {SCHEMA}.roles r ON r.id=m.role_id AND r.organization_id=m.organization_id
      WHERE m.organization_id=:org AND m.is_active=TRUE {branch_filter}
      ORDER BY r.role_code,u.first_name,u.last_name""", params).mappings().all()
    return [dict(r) for r in rows]

@router.patch('/members/{membership_id}/role')
def update_member_role(membership_id: UUID, payload: MemberRoleUpdate, tenant: Annotated[TenantContext, Depends(require_permission('users.manage'))], current_user: Annotated[User, Depends(get_current_user)], db: Annotated[Session, Depends(get_db)]):
    role = _exec_safe(db, f"SELECT id,role_code FROM {SCHEMA}.roles WHERE organization_id=:org AND lower(role_code)=:code", {'org':tenant.organization_id,'code':payload.role_code.lower()}).mappings().first()
    if not role: raise HTTPException(404,'Role not configured for this organization')
    params = {'id':membership_id,'org':tenant.organization_id,'role':role['id']}
    where = 'm.id=:id AND m.organization_id=:org AND m.is_active=TRUE'
    if tenant.branch_id is not None: where += ' AND m.branch_id=:branch'; params['branch'] = tenant.branch_id
    current = _exec_safe(db, f"SELECT m.id,m.user_id,r.role_code FROM {SCHEMA}.memberships m JOIN {SCHEMA}.roles r ON r.id=m.role_id AND r.organization_id=m.organization_id WHERE {where}", params).mappings().first()
    if not current: raise HTTPException(404,'Staff membership not found')
    if current['role_code'].lower() == 'owner' or current['user_id'] == current_user.id:
        raise HTTPException(403,'Owner and current-user memberships cannot be changed here.')
    update_where = 'id=:id AND organization_id=:org AND is_active=TRUE'
    if tenant.branch_id is not None: update_where += ' AND branch_id=:branch'
    row = _exec_safe(db, f"UPDATE {SCHEMA}.memberships SET role_id=:role,updated_at=now() WHERE {update_where} RETURNING id,role_id,branch_id", params).mappings().one()
    _exec_safe(db, f"INSERT INTO {SCHEMA}.security_events(actor_user_id,subject_user_id,organization_id,branch_id,event_type,outcome,metadata) VALUES(:actor,:subject,:org,:branch,'staff_role_updated','success',CAST(:metadata AS jsonb))", {'actor':current_user.id,'subject':current['user_id'],'org':tenant.organization_id,'branch':tenant.branch_id,'metadata':json.dumps({'new_role':payload.role_code})})
    _commit(db); return dict(row)

@router.get('/invitations')
def list_invitations(tenant: Annotated[TenantContext, Depends(require_permission('users.manage'))], db: Annotated[Session, Depends(get_db)]):
    branch_filter = "AND i.branch_id=:branch" if tenant.branch_id is not None else ""
    params = {'org':tenant.organization_id}
    if tenant.branch_id is not None: params['branch'] = tenant.branch_id
    rows = _exec_safe(db, f"SELECT i.id,i.invited_email,i.branch_id,r.role_code,r.name AS role_name,i.expires_at,i.accepted_at,i.created_at FROM {SCHEMA}.staff_invitations i JOIN {SCHEMA}.roles r ON r.id=i.role_id AND r.organization_id=i.organization_id WHERE i.organization_id=:org {branch_filter} ORDER BY i.created_at DESC", params).mappings().all()
    return [dict(r) for r in rows]

@router.post('/invitations', status_code=201)
def create_invitation(payload: InviteCreate, tenant: Annotated[TenantContext, Depends(require_permission('users.manage'))], current_user: Annotated[User, Depends(get_current_user)], db: Annotated[Session, Depends(get_db)]):
    branch_id = tenant.branch_id or payload.branch_id
    if branch_id is None: raise HTTPException(422,'A branch is required for a staff invitation.')
    branch = _exec_safe(db, f"SELECT id FROM {SCHEMA}.branches WHERE id=:branch AND organization_id=:org AND is_active=TRUE", {'branch':branch_id,'org':tenant.organization_id}).first()
    if not branch: raise HTTPException(404,'Branch not found.')
    role = _exec_safe(db, f"SELECT id,role_code FROM {SCHEMA}.roles WHERE organization_id=:org AND lower(role_code)=:code", {'org':tenant.organization_id,'code':payload.role_code.lower()}).mappings().first()
    if not role: raise HTTPException(422,'The requested role is not configured for this organization.')
    email = str(payload.email).strip().lower()
    if _exec_safe(db, f"SELECT 1 FROM {SCHEMA}.users WHERE lower(email)=:email", {'email':email}).first(): raise HTTPException(409,'An account already uses this email address.')
    if _exec_safe(db, f"SELECT 1 FROM {SCHEMA}.staff_invitations WHERE organization_id=:org AND branch_id=:branch AND lower(invited_email)=:email AND accepted_at IS NULL AND expires_at>now()", {'org':tenant.organization_id,'branch':branch_id,'email':email}).first(): raise HTTPException(409,'A pending invitation already exists for this email address.')
    raw_token = secrets.token_urlsafe(36); token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
    expires = datetime.now(timezone.utc) + timedelta(days=7)
    _exec_safe(db, f"INSERT INTO {SCHEMA}.staff_invitations(organization_id,branch_id,invited_email,role_id,token_hash,expires_at,created_by) VALUES(:org,:branch,:email,:role,:hash,:expires,:creator)", {'org':tenant.organization_id,'branch':branch_id,'email':email,'role':role['id'],'hash':token_hash,'expires':expires,'creator':current_user.id})
    _exec_safe(db, f"INSERT INTO {SCHEMA}.security_events(actor_user_id,organization_id,branch_id,event_type,outcome,metadata) VALUES(:actor,:org,:branch,'staff_invitation_created','success',CAST(:metadata AS jsonb))", {'actor':current_user.id,'org':tenant.organization_id,'branch':branch_id,'metadata':json.dumps({'email':email,'role_code':payload.role_code})})
    _commit(db)
    origin = settings.PASSWORD_RESET_URL.rsplit('/', 1)[0].rstrip('/')
    link = f"{origin}/accept-invite?token={raw_token}"
    try:
        EmailService.send_staff_invitation(recipient=email, invitation_url=link)
    except EmailDeliveryError as exc:
        _exec_safe(db, f"DELETE FROM {SCHEMA}.staff_invitations WHERE token_hash=:hash AND organization_id=:org", {'hash':token_hash,'org':tenant.organization_id})
        _commit(db)
        raise HTTPException(503,'Email delivery failed. No active invitation was left behind; verify Brevo configuration and try again.') from exc
    return {'message':'Invitation sent.','email':email,'expires_at':expires}

@router.post('/invitations/accept', status_code=201)
def accept_invitation(payload: InviteAccept, db: Annotated[Session, Depends(get_db)]):
    token_hash = hashlib.sha256(payload.token.encode()).hexdigest()
    db.execute(text("SELECT set_config('app.staff_invite_token_hash', :token_hash, true)"), {'token_hash':token_hash})
    invite = _exec_safe(db, f"SELECT * FROM {SCHEMA}.staff_invitations WHERE token_hash=:hash AND accepted_at IS NULL AND expires_at>now() FOR UPDATE", {'hash':token_hash}).mappings().first()
    if not invite: raise HTTPException(400,'This invitation is invalid, expired, or already used.')
    email = invite['invited_email'].lower()
    if _exec_safe(db, f"SELECT 1 FROM {SCHEMA}.users WHERE lower(email)=:email OR lower(username)=:username", {'email':email,'username':payload.username.lower()}).first(): raise HTTPException(409,'Email or username is already registered.')
    user = _exec_safe(db, f"INSERT INTO {SCHEMA}.users(username,password_hash,email,first_name,last_name,is_active) VALUES(:username,:password,:email,:first,:last,TRUE) RETURNING id", {'username':payload.username.strip(),'password':hash_password(payload.password),'email':email,'first':payload.first_name.strip(),'last':payload.last_name.strip()}).mappings().one()
    set_rls_context(db, user_id=user['id'], organization_id=invite['organization_id'], branch_id=invite['branch_id'])
    _exec_safe(db, f"INSERT INTO {SCHEMA}.memberships(organization_id,user_id,branch_id,is_active,role_id) VALUES(:org,:user,:branch,TRUE,:role)", {'org':invite['organization_id'],'user':user['id'],'branch':invite['branch_id'],'role':invite['role_id']})
    _exec_safe(db, f"UPDATE {SCHEMA}.staff_invitations SET accepted_at=now() WHERE id=:id", {'id':invite['id']})
    _exec_safe(db, f"INSERT INTO {SCHEMA}.security_events(actor_user_id,subject_user_id,organization_id,branch_id,event_type,outcome,metadata) VALUES(:actor,:subject,:org,:branch,'staff_invitation_accepted','success',CAST(:metadata AS jsonb))", {'actor':user['id'],'subject':user['id'],'org':invite['organization_id'],'branch':invite['branch_id'],'metadata':json.dumps({'email':email})})
    _commit(db)
    return {'message':'Your staff account has been created. You can now sign in.','user_id':user['id']}
