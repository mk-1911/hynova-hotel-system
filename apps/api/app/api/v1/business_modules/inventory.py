from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_current_user
from app.api.dependencies.permissions import require_permission
from app.api.dependencies.tenant import TenantContext
from app.db.session import get_db
from app.models.user import User

from .common import (
    SCHEMA,
    _commit,
    _exec_safe,
    _hotel_scope,
    _record_not_found,
    _require_hotel,
)

router = APIRouter()


class InventoryCategoryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=120)


class InventoryItemCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=180)
    sku: str | None = Field(default=None, max_length=80)
    category_id: UUID | None = None
    description: str | None = None
    unit: str = Field(default="unit", min_length=1, max_length=40)
    quantity: Decimal = Field(default=Decimal(0), ge=0)
    minimum_quantity: Decimal = Field(default=Decimal(0), ge=0)
    unit_cost: Decimal = Field(default=Decimal(0), ge=0)
    location: str | None = Field(default=None, max_length=120)


class InventoryItemUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str | None = Field(default=None, min_length=1, max_length=180)
    sku: str | None = Field(default=None, max_length=80)
    category_id: UUID | None = None
    description: str | None = None
    unit: str | None = Field(default=None, min_length=1, max_length=40)
    minimum_quantity: Decimal | None = Field(default=None, ge=0)
    unit_cost: Decimal | None = Field(default=None, ge=0)
    location: str | None = Field(default=None, max_length=120)
    is_active: bool | None = None


class InventoryMovementCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    movement_type: Literal["Stock_In", "Stock_Out", "Adjustment"]
    quantity: Decimal = Field(gt=0)
    unit_cost: Decimal | None = Field(default=None, ge=0)
    reference_number: str | None = Field(default=None, max_length=120)
    notes: str | None = None


class SupplierCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=255)
    supplier_code: str | None = Field(default=None, max_length=50)
    contact_name: str | None = Field(default=None, max_length=150)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = None


@router.get("/hotels/{hotel_id}/inventory/categories")
def list_inventory_categories(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("inventory.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    rows = _exec_safe(
        db,
        f"""
            SELECT *
            FROM {SCHEMA}.inventory_categories
            WHERE organization_id = :organization_id
              AND branch_id IS NOT DISTINCT FROM :branch_id
              AND hotel_id = :hotel_id
              AND is_active = TRUE
            ORDER BY name
        """,
        scope,
    ).mappings().all()

    return [dict(row) for row in rows]


@router.post(
    "/hotels/{hotel_id}/inventory/categories",
    status_code=status.HTTP_201_CREATED,
)
def create_inventory_category(
    hotel_id: UUID,
    payload: InventoryCategoryCreate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("inventory.manage")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    row = _exec_safe(
        db,
        f"""
            INSERT INTO {SCHEMA}.inventory_categories (
                organization_id,
                branch_id,
                hotel_id,
                name
            )
            VALUES (
                :organization_id,
                :branch_id,
                :hotel_id,
                :name
            )
            RETURNING *
        """,
        {
            **scope,
            "name": payload.name.strip(),
        },
    ).mappings().one()

    _commit(db)
    return dict(row)


@router.get("/hotels/{hotel_id}/inventory/items")
def list_inventory_items(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("inventory.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    search: str | None = Query(default=None, max_length=150),
    low_stock_only: bool = False,
    active_only: bool = True,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)
    normalized_search = search.strip() if search else None

    rows = _exec_safe(
        db,
        f"""
            SELECT
                i.*,
                ic.name AS category_name,
                (i.quantity <= i.minimum_quantity) AS is_low_stock,
                GREATEST(0, i.minimum_quantity - i.quantity) AS shortage
            FROM {SCHEMA}.inventory_items AS i
            LEFT JOIN {SCHEMA}.inventory_categories AS ic
              ON ic.id = i.category_id
             AND ic.hotel_id = i.hotel_id
            WHERE i.organization_id = :organization_id
              AND i.branch_id IS NOT DISTINCT FROM :branch_id
              AND i.hotel_id = :hotel_id
              AND (
                  CAST(:search AS TEXT) IS NULL
                  OR i.name ILIKE :search_pattern
                  OR i.sku ILIKE :search_pattern
                  OR i.location ILIKE :search_pattern
                  OR ic.name ILIKE :search_pattern
              )
              AND (:active_only = FALSE OR i.is_active = TRUE)
              AND (
                  :low_stock_only = FALSE
                  OR i.quantity <= i.minimum_quantity
              )
            ORDER BY
                (i.quantity <= i.minimum_quantity) DESC,
                i.name
            LIMIT :limit OFFSET :offset
        """,
        {
            **scope,
            "search": normalized_search,
            "search_pattern": (
                f"%{normalized_search}%"
                if normalized_search
                else None
            ),
            "low_stock_only": low_stock_only,
            "active_only": active_only,
            "limit": limit,
            "offset": offset,
        },
    ).mappings().all()

    return [dict(row) for row in rows]


@router.get("/hotels/{hotel_id}/inventory/low-stock")
def get_low_stock_alerts(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("inventory.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    rows = _exec_safe(
        db,
        f"""
            SELECT
                i.id,
                i.name,
                i.sku,
                i.unit,
                i.quantity,
                i.minimum_quantity,
                GREATEST(0, i.minimum_quantity - i.quantity) AS shortage,
                i.unit_cost,
                i.location
            FROM {SCHEMA}.inventory_items AS i
            WHERE i.organization_id = :organization_id
              AND i.branch_id IS NOT DISTINCT FROM :branch_id
              AND i.hotel_id = :hotel_id
              AND i.is_active = TRUE
              AND i.quantity <= i.minimum_quantity
            ORDER BY
                (i.minimum_quantity - i.quantity) DESC,
                i.name
        """,
        scope,
    ).mappings().all()

    return [dict(row) for row in rows]


@router.post(
    "/hotels/{hotel_id}/inventory/items",
    status_code=status.HTTP_201_CREATED,
)
def create_inventory_item(
    hotel_id: UUID,
    payload: InventoryItemCreate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("inventory.manage")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)
    data = payload.model_dump()

    if data.get("sku") is not None:
        data["sku"] = data["sku"].strip() or None

    if data.get("category_id") is not None:
        category = _exec_safe(
            db,
            f"""
                SELECT id
                FROM {SCHEMA}.inventory_categories
                WHERE id = :category_id
                  AND organization_id = :organization_id
                  AND hotel_id = :hotel_id
                  AND is_active = TRUE
                LIMIT 1
            """,
            {
                "category_id": data["category_id"],
                "organization_id": tenant.organization_id,
                "hotel_id": hotel_id,
            },
        ).first()

        if category is None:
            raise HTTPException(
                status_code=404,
                detail="Inventory category not found.",
            )

    row = _exec_safe(
        db,
        f"""
            INSERT INTO {SCHEMA}.inventory_items (
                organization_id,
                branch_id,
                hotel_id,
                category_id,
                name,
                sku,
                description,
                unit,
                quantity,
                minimum_quantity,
                unit_cost,
                location
            )
            VALUES (
                :organization_id,
                :branch_id,
                :hotel_id,
                :category_id,
                :name,
                :sku,
                :description,
                :unit,
                :quantity,
                :minimum_quantity,
                :unit_cost,
                :location
            )
            RETURNING *,
                (quantity <= minimum_quantity) AS is_low_stock,
                GREATEST(0, minimum_quantity - quantity) AS shortage
        """,
        {
            **scope,
            **data,
        },
    ).mappings().one()

    _commit(db)
    return dict(row)


@router.patch("/hotels/{hotel_id}/inventory/items/{item_id}")
def update_inventory_item(
    hotel_id: UUID,
    item_id: UUID,
    payload: InventoryItemUpdate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("inventory.manage")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(
            status_code=422,
            detail="At least one field must be supplied.",
        )

    for required_field in (
        "name",
        "unit",
        "minimum_quantity",
        "unit_cost",
        "is_active",
    ):
        if required_field in changes and changes[required_field] is None:
            raise HTTPException(
                status_code=422,
                detail=f"{required_field} cannot be null.",
            )

    if "sku" in changes and changes["sku"] is not None:
        changes["sku"] = changes["sku"].strip() or None

    if changes.get("category_id") is not None:
        category = _exec_safe(
            db,
            f"""
                SELECT id
                FROM {SCHEMA}.inventory_categories
                WHERE id = :category_id
                  AND organization_id = :organization_id
                  AND hotel_id = :hotel_id
                  AND is_active = TRUE
                LIMIT 1
            """,
            {
                "category_id": changes["category_id"],
                "organization_id": tenant.organization_id,
                "hotel_id": hotel_id,
            },
        ).first()

        if category is None:
            raise HTTPException(
                status_code=404,
                detail="Inventory category not found.",
            )

    allowed = {
        "name",
        "sku",
        "category_id",
        "description",
        "unit",
        "minimum_quantity",
        "unit_cost",
        "location",
        "is_active",
    }

    assignments = ", ".join(
        f"{column} = :{column}"
        for column in changes
        if column in allowed
    )

    if not assignments:
        raise HTTPException(
            status_code=422,
            detail="No valid fields.",
        )

    row = _exec_safe(
        db,
        f"""
            UPDATE {SCHEMA}.inventory_items
            SET {assignments},
                updated_at = NOW()
            WHERE id = :item_id
              AND organization_id = :organization_id
              AND branch_id IS NOT DISTINCT FROM :branch_id
              AND hotel_id = :hotel_id
            RETURNING *,
                (quantity <= minimum_quantity) AS is_low_stock,
                GREATEST(0, minimum_quantity - quantity) AS shortage
        """,
        {
            **scope,
            **changes,
            "item_id": item_id,
        },
    ).mappings().first()

    if row is None:
        _record_not_found()

    _commit(db)
    return dict(row)


@router.post(
    "/hotels/{hotel_id}/inventory/items/{item_id}/movements",
    status_code=status.HTTP_201_CREATED,
)
def create_inventory_movement(
    hotel_id: UUID,
    item_id: UUID,
    payload: InventoryMovementCreate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("inventory.manage")),
    ],
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = {
        **_hotel_scope(hotel),
        "item_id": item_id,
    }

    item = _exec_safe(
        db,
        f"""
            SELECT id, quantity, unit_cost
            FROM {SCHEMA}.inventory_items
            WHERE id = :item_id
              AND organization_id = :organization_id
              AND branch_id IS NOT DISTINCT FROM :branch_id
              AND hotel_id = :hotel_id
              AND is_active = TRUE
            FOR UPDATE
        """,
        scope,
    ).mappings().first()

    if item is None:
        _record_not_found()

    quantity = payload.quantity
    current_quantity = Decimal(item["quantity"])

    if payload.movement_type == "Stock_In":
        new_quantity = current_quantity + quantity
    elif payload.movement_type == "Stock_Out":
        new_quantity = current_quantity - quantity
        if new_quantity < 0:
            raise HTTPException(
                status_code=409,
                detail="Insufficient stock for this movement.",
            )
    else:
        new_quantity = quantity

    movement = _exec_safe(
        db,
        f"""
            INSERT INTO {SCHEMA}.inventory_movements (
                organization_id,
                branch_id,
                hotel_id,
                item_id,
                movement_type,
                quantity,
                unit_cost,
                reference_number,
                notes,
                created_by
            )
            VALUES (
                :organization_id,
                :branch_id,
                :hotel_id,
                :item_id,
                :movement_type,
                :quantity,
                :unit_cost,
                :reference_number,
                :notes,
                :created_by
            )
            RETURNING *
        """,
        {
            **scope,
            **payload.model_dump(),
            "created_by": current_user.id,
        },
    ).mappings().one()

    _exec_safe(
        db,
        f"""
            UPDATE {SCHEMA}.inventory_items
            SET quantity = :new_quantity,
                unit_cost = COALESCE(:unit_cost, unit_cost),
                updated_at = NOW()
            WHERE id = :item_id
              AND organization_id = :organization_id
              AND branch_id IS NOT DISTINCT FROM :branch_id
              AND hotel_id = :hotel_id
        """,
        {
            **scope,
            "new_quantity": new_quantity,
            "unit_cost": payload.unit_cost,
        },
    )

    _commit(db)

    return {
        **dict(movement),
        "movement": dict(movement),
        "previous_quantity": current_quantity,
        "new_quantity": new_quantity,
    }


@router.get(
    "/hotels/{hotel_id}/inventory/items/{item_id}/movements"
)
def list_inventory_movements(
    hotel_id: UUID,
    item_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("inventory.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = {
        **_hotel_scope(hotel),
        "item_id": item_id,
    }

    rows = _exec_safe(
        db,
        f"""
            SELECT *
            FROM {SCHEMA}.inventory_movements
            WHERE organization_id = :organization_id
              AND branch_id IS NOT DISTINCT FROM :branch_id
              AND hotel_id = :hotel_id
              AND item_id = :item_id
            ORDER BY created_at DESC
            LIMIT :limit OFFSET :offset
        """,
        {
            **scope,
            "limit": limit,
            "offset": offset,
        },
    ).mappings().all()

    return [dict(row) for row in rows]


@router.get("/hotels/{hotel_id}/inventory/movements")
def list_recent_inventory_movements(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("inventory.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=50, ge=1, le=200),
):
    hotel = _require_hotel(db, tenant, hotel_id)
    scope = _hotel_scope(hotel)

    rows = _exec_safe(
        db,
        f"""
            SELECT
                m.*,
                i.name AS item_name,
                i.unit
            FROM {SCHEMA}.inventory_movements AS m
            JOIN {SCHEMA}.inventory_items AS i
              ON i.id = m.item_id
             AND i.hotel_id = m.hotel_id
            WHERE m.organization_id = :organization_id
              AND m.branch_id IS NOT DISTINCT FROM :branch_id
              AND m.hotel_id = :hotel_id
            ORDER BY m.created_at DESC
            LIMIT :limit
        """,
        {
            **scope,
            "limit": limit,
        },
    ).mappings().all()

    return [dict(row) for row in rows]


@router.get("/hotels/{hotel_id}/inventory/suppliers")
def list_suppliers(
    hotel_id: UUID,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("inventory.view")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    _require_hotel(db, tenant, hotel_id)

    rows = db.execute(
        text(f"""
            SELECT
                id,
                name,
                supplier_code,
                contact_name,
                email,
                phone,
                address,
                is_active,
                created_at
            FROM {SCHEMA}.suppliers
            WHERE organization_id = :organization_id
              AND is_active = TRUE
            ORDER BY name
        """),
        {
            "organization_id": tenant.organization_id,
        },
    ).mappings().all()

    return [dict(row) for row in rows]


@router.post(
    "/hotels/{hotel_id}/inventory/suppliers",
    status_code=status.HTTP_201_CREATED,
)
def create_supplier(
    hotel_id: UUID,
    payload: SupplierCreate,
    tenant: Annotated[
        TenantContext,
        Depends(require_permission("inventory.manage")),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    _require_hotel(db, tenant, hotel_id)

    row = db.execute(
        text(f"""
            INSERT INTO {SCHEMA}.suppliers (
                organization_id,
                name,
                supplier_code,
                contact_name,
                email,
                phone,
                address
            )
            VALUES (
                :organization_id,
                :name,
                :supplier_code,
                :contact_name,
                :email,
                :phone,
                :address
            )
            RETURNING
                id,
                name,
                supplier_code,
                contact_name,
                email,
                phone,
                address,
                is_active,
                created_at
        """),
        {
            "organization_id": tenant.organization_id,
            **payload.model_dump(),
            "name": payload.name.strip(),
        },
    ).mappings().one()

    _commit(db)
    return dict(row)

# Organization/branch warehouses (the legacy product stock ledger is separate
# from hotel-scoped inventory_items and is intentionally not conflated with it).
class WarehouseCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=180)
    branch_id: UUID | None = None
    location: str | None = None

class WarehouseUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str | None = Field(default=None, min_length=2, max_length=180)
    location: str | None = None
    is_active: bool | None = None

class WarehouseMovementCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: UUID
    movement_type: Literal["Purchase", "Sale", "Return_In", "Return_Out", "Transfer_In", "Transfer_Out", "Adjustment_In", "Adjustment_Out", "Initial_Stock", "Damage", "Loss", "Consumption"]
    quantity: Decimal = Field(gt=0)
    reference_number: int | None = None


def _warehouse_scope(db: Session, tenant: TenantContext, warehouse_id: UUID | None = None, branch_id: UUID | None = None):
    resolved_branch = tenant.branch_id or branch_id
    if resolved_branch is None:
        raise HTTPException(status_code=422, detail="A branch must be selected for this warehouse operation.")
    branch = _exec_safe(db, f"SELECT id FROM {SCHEMA}.branches WHERE id=:branch AND organization_id=:org AND is_active=TRUE", {"branch": resolved_branch, "org": tenant.organization_id}).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found.")
    params = {"organization_id": tenant.organization_id, "branch_id": resolved_branch}
    if warehouse_id is not None:
        params["warehouse_id"] = warehouse_id
    return params


@router.get("/warehouses")
def list_warehouses(
    tenant: Annotated[TenantContext, Depends(require_permission("inventory.view"))],
    db: Annotated[Session, Depends(get_db)],
):
    where = "organization_id=:organization_id"
    params = {"organization_id": tenant.organization_id}
    if tenant.branch_id is not None:
        where += " AND branch_id=:branch_id"; params["branch_id"] = tenant.branch_id
    rows = _exec_safe(db, f"SELECT w.*, (SELECT count(*) FROM {SCHEMA}.stock_movements sm WHERE sm.warehouse_id=w.id AND sm.organization_id=w.organization_id) AS movement_count FROM {SCHEMA}.warehouses w WHERE {where} ORDER BY w.name", params).mappings().all()
    return [dict(row) for row in rows]


@router.post("/warehouses", status_code=status.HTTP_201_CREATED)
def create_warehouse(
    payload: WarehouseCreate,
    tenant: Annotated[TenantContext, Depends(require_permission("inventory.manage"))],
    db: Annotated[Session, Depends(get_db)],
):
    scope = _warehouse_scope(db, tenant, branch_id=payload.branch_id)
    row = _exec_safe(db, f"INSERT INTO {SCHEMA}.warehouses(organization_id,branch_id,name,location) VALUES(:organization_id,:branch_id,:name,:location) RETURNING *", {**scope,"name":payload.name.strip(),"location":payload.location}).mappings().one()
    _commit(db); return dict(row)


@router.patch("/warehouses/{warehouse_id}")
def update_warehouse(
    warehouse_id: UUID,
    payload: WarehouseUpdate,
    tenant: Annotated[TenantContext, Depends(require_permission("inventory.manage"))],
    db: Annotated[Session, Depends(get_db)],
):
    fields = payload.model_dump(exclude_unset=True)
    if not fields: raise HTTPException(status_code=422, detail="No changes supplied.")
    params = {"id":warehouse_id,"org":tenant.organization_id,**fields}
    where = "id=:id AND organization_id=:org"
    if tenant.branch_id is not None:
        where += " AND branch_id=:branch_id"; params["branch_id"] = tenant.branch_id
    sets = ",".join(f"{key}=:{key}" for key in fields)
    row = _exec_safe(db, f"UPDATE {SCHEMA}.warehouses SET {sets},updated_at=now() WHERE {where} RETURNING *", params).mappings().first()
    if not row: raise HTTPException(status_code=404, detail="Warehouse not found.")
    _commit(db); return dict(row)


@router.get("/warehouses/{warehouse_id}/stock")
def warehouse_stock(
    warehouse_id: UUID,
    tenant: Annotated[TenantContext, Depends(require_permission("inventory.view"))],
    db: Annotated[Session, Depends(get_db)],
):
    params = {"id":warehouse_id,"org":tenant.organization_id}
    where = "w.id=:id AND w.organization_id=:org"
    if tenant.branch_id is not None:
        where += " AND w.branch_id=:branch"; params["branch"] = tenant.branch_id
    if not _exec_safe(db, f"SELECT 1 FROM {SCHEMA}.warehouses w WHERE {where}", params).first(): raise HTTPException(404,"Warehouse not found.")
    rows = _exec_safe(db, f"""SELECT p.id AS product_id,p.sku,p.name,p.unit,p.minimum_stock,
      COALESCE(sum(CASE WHEN sm.movement_type IN ('Purchase','Return_In','Transfer_In','Adjustment_In','Initial_Stock') THEN sm.quantity
                        WHEN sm.movement_type IN ('Sale','Return_Out','Transfer_Out','Adjustment_Out','Damage','Loss','Consumption') THEN -sm.quantity ELSE 0 END),0) AS quantity
      FROM {SCHEMA}.products p LEFT JOIN {SCHEMA}.stock_movements sm ON sm.product_id=p.id AND sm.organization_id=p.organization_id AND sm.warehouse_id=:id
      WHERE p.organization_id=:org AND p.is_active=TRUE GROUP BY p.id,p.sku,p.name,p.unit,p.minimum_stock ORDER BY p.name""", {"id":warehouse_id,"org":tenant.organization_id}).mappings().all()
    return [dict(r) for r in rows]


@router.post("/warehouses/{warehouse_id}/movements", status_code=status.HTTP_201_CREATED)
def create_warehouse_movement(
    warehouse_id: UUID,
    payload: WarehouseMovementCreate,
    tenant: Annotated[TenantContext, Depends(require_permission("inventory.manage"))],
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    params = {"id":warehouse_id,"org":tenant.organization_id}
    where = "id=:id AND organization_id=:org AND is_active=TRUE"
    if tenant.branch_id is not None:
        where += " AND branch_id=:branch"; params["branch"] = tenant.branch_id
    if not _exec_safe(db, f"SELECT 1 FROM {SCHEMA}.warehouses WHERE {where}", params).first(): raise HTTPException(404,"Warehouse not found.")
    if not _exec_safe(db, f"SELECT 1 FROM {SCHEMA}.products WHERE id=:product AND organization_id=:org AND is_active=TRUE", {"product":payload.product_id,"org":tenant.organization_id}).first(): raise HTTPException(404,"Product not found.")
    row = _exec_safe(db, f"INSERT INTO {SCHEMA}.stock_movements(warehouse_id,product_id,movement_type,quantity,reference_number,created_by_id,organization_id) VALUES(:warehouse,:product,:type,:quantity,:reference,:user,:org) RETURNING *", {"warehouse":warehouse_id,"product":payload.product_id,"type":payload.movement_type,"quantity":payload.quantity,"reference":payload.reference_number,"user":current_user.id,"org":tenant.organization_id}).mappings().one()
    _commit(db); return dict(row)

class ProductCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=180)
    sku: str | None = Field(default=None, max_length=80)
    unit: str = Field(min_length=1, max_length=40)
    minimum_stock: Decimal = Field(default=Decimal(0), ge=0)

@router.get("/products")
def list_products(
    tenant: Annotated[TenantContext, Depends(require_permission("inventory.view"))],
    db: Annotated[Session, Depends(get_db)],
):
    rows = _exec_safe(db, f"SELECT * FROM {SCHEMA}.products WHERE organization_id=:org AND is_active=TRUE ORDER BY name", {"org":tenant.organization_id}).mappings().all()
    return [dict(r) for r in rows]

@router.post("/products", status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreate,
    tenant: Annotated[TenantContext, Depends(require_permission("inventory.manage"))],
    db: Annotated[Session, Depends(get_db)],
):
    row = _exec_safe(db, f"INSERT INTO {SCHEMA}.products(organization_id,sku,name,unit,minimum_stock) VALUES(:org,:sku,:name,:unit,:minimum) RETURNING *", {"org":tenant.organization_id,"sku":payload.sku.strip() if payload.sku else None,"name":payload.name.strip(),"unit":payload.unit.strip(),"minimum":payload.minimum_stock}).mappings().one()
    _commit(db); return dict(row)
