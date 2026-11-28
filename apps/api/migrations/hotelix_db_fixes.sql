-- Hotelix Database Grants, Row-Level Security, Constraints & Indexes
-- Run this script as the database/table owner (e.g. `mohamed`) against `hotel-system`.
-- It is idempotent and safe to re-run.

BEGIN;

-- 1. Grant table privileges to the restricted application role `hotel_app`
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    hotel.hotel_settings,
    hotel.finance_categories,
    hotel.finance_transactions,
    hotel.inventory_categories,
    hotel.inventory_items,
    hotel.inventory_movements
TO hotel_app;

-- 2. Add missing permission codes for Finance (in addition to existing accounting.* / billing.*)
INSERT INTO hotel.permissions (code, name, description)
VALUES
    ('finance.view', 'View Finance', 'View hotel finance summaries and transactions'),
    ('finance.manage', 'Manage Finance', 'Create and manage hotel finance transactions and categories')
ON CONFLICT (code) DO NOTHING;

-- Grant finance.view / finance.manage to existing Owner, Organization Admin, and Accountant roles
INSERT INTO hotel.role_permissions (organization_id, role_id, permission_code)
SELECT r.organization_id, r.id, p.code
FROM hotel.roles AS r
CROSS JOIN (VALUES ('finance.view'), ('finance.manage')) AS p(code)
WHERE r.role_code IN ('owner', 'organization_admin', 'accountant')
ON CONFLICT (role_id, permission_code) DO NOTHING;

-- 3. Add optional avatar_url column on users for persisted profile photo reference
ALTER TABLE hotel.users
    ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(512);

-- 4. Enable Row-Level Security (RLS) on business module tables
ALTER TABLE hotel.hotel_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE hotel.finance_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE hotel.finance_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE hotel.inventory_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE hotel.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE hotel.inventory_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS hotel_settings_branch_isolation ON hotel.hotel_settings;
CREATE POLICY hotel_settings_branch_isolation ON hotel.hotel_settings
    USING (
        organization_id = hotel.current_organization_id()
        AND (
            hotel.current_branch_id() IS NULL
            OR branch_id = hotel.current_branch_id()
        )
    )
    WITH CHECK (
        organization_id = hotel.current_organization_id()
        AND (
            hotel.current_branch_id() IS NULL
            OR branch_id = hotel.current_branch_id()
        )
    );

DROP POLICY IF EXISTS finance_categories_branch_isolation ON hotel.finance_categories;
CREATE POLICY finance_categories_branch_isolation ON hotel.finance_categories
    USING (
        organization_id = hotel.current_organization_id()
        AND (
            hotel.current_branch_id() IS NULL
            OR branch_id = hotel.current_branch_id()
        )
    )
    WITH CHECK (
        organization_id = hotel.current_organization_id()
        AND (
            hotel.current_branch_id() IS NULL
            OR branch_id = hotel.current_branch_id()
        )
    );

DROP POLICY IF EXISTS finance_transactions_branch_isolation ON hotel.finance_transactions;
CREATE POLICY finance_transactions_branch_isolation ON hotel.finance_transactions
    USING (
        organization_id = hotel.current_organization_id()
        AND (
            hotel.current_branch_id() IS NULL
            OR branch_id = hotel.current_branch_id()
        )
    )
    WITH CHECK (
        organization_id = hotel.current_organization_id()
        AND (
            hotel.current_branch_id() IS NULL
            OR branch_id = hotel.current_branch_id()
        )
    );

DROP POLICY IF EXISTS inventory_categories_branch_isolation ON hotel.inventory_categories;
CREATE POLICY inventory_categories_branch_isolation ON hotel.inventory_categories
    USING (
        organization_id = hotel.current_organization_id()
        AND (
            hotel.current_branch_id() IS NULL
            OR branch_id = hotel.current_branch_id()
        )
    )
    WITH CHECK (
        organization_id = hotel.current_organization_id()
        AND (
            hotel.current_branch_id() IS NULL
            OR branch_id = hotel.current_branch_id()
        )
    );

DROP POLICY IF EXISTS inventory_items_branch_isolation ON hotel.inventory_items;
CREATE POLICY inventory_items_branch_isolation ON hotel.inventory_items
    USING (
        organization_id = hotel.current_organization_id()
        AND (
            hotel.current_branch_id() IS NULL
            OR branch_id = hotel.current_branch_id()
        )
    )
    WITH CHECK (
        organization_id = hotel.current_organization_id()
        AND (
            hotel.current_branch_id() IS NULL
            OR branch_id = hotel.current_branch_id()
        )
    );

DROP POLICY IF EXISTS inventory_movements_branch_isolation ON hotel.inventory_movements;
CREATE POLICY inventory_movements_branch_isolation ON hotel.inventory_movements
    USING (
        organization_id = hotel.current_organization_id()
        AND (
            hotel.current_branch_id() IS NULL
            OR branch_id = hotel.current_branch_id()
        )
    )
    WITH CHECK (
        organization_id = hotel.current_organization_id()
        AND (
            hotel.current_branch_id() IS NULL
            OR branch_id = hotel.current_branch_id()
        )
    );

-- 5. Add helpful performance indexes
CREATE INDEX IF NOT EXISTS idx_inventory_items_low_stock
    ON hotel.inventory_items (hotel_id, is_active)
    WHERE quantity <= minimum_quantity;

CREATE INDEX IF NOT EXISTS idx_finance_transactions_type_date
    ON hotel.finance_transactions (hotel_id, transaction_type, transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_reservations_hotel_status_dates
    ON hotel.reservations (hotel_id, status, check_in, check_out);

COMMIT;
