-- Hotelix account settings additions. Review and run as the database owner.
-- Uses the existing `hotel` schema; change it only if DB_SCHEMA differs.
BEGIN;

ALTER TABLE hotel.users
    ADD COLUMN IF NOT EXISTS phone_number VARCHAR(30);

CREATE TABLE IF NOT EXISTS hotel.account_change_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES hotel.users(id) ON DELETE CASCADE,
    change_type VARCHAR(20) NOT NULL CHECK (change_type IN ('username', 'phone')),
    new_value VARCHAR(255) NOT NULL,
    code_hash BYTEA NOT NULL CHECK (octet_length(code_hash) = 32),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    failed_attempts SMALLINT NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
    consumed_at TIMESTAMPTZ,
    requested_ip VARCHAR(45),
    CONSTRAINT ck_account_change_expiration CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_account_change_user_created
    ON hotel.account_change_challenges (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_account_change_pending_expiration
    ON hotel.account_change_challenges (expires_at) WHERE consumed_at IS NULL;

COMMIT;

-- Existing email-change flow also needs its challenge table on installations
-- where it has not already been provisioned.
BEGIN;

CREATE TABLE IF NOT EXISTS hotel.email_change_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES hotel.users(id) ON DELETE CASCADE,
    new_email VARCHAR(255) NOT NULL,
    code_hash BYTEA NOT NULL CHECK (octet_length(code_hash) = 32),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    failed_attempts SMALLINT NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
    consumed_at TIMESTAMPTZ,
    requested_ip VARCHAR(45),
    CONSTRAINT ck_email_change_expiration CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_email_change_user_created
    ON hotel.email_change_challenges (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_change_pending_expiration
    ON hotel.email_change_challenges (expires_at) WHERE consumed_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    hotel.account_change_challenges,
    hotel.email_change_challenges
TO hotel_app;

-- Normalize uniqueness at the database boundary, not only in application code.
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_username_lower
    ON hotel.users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower
    ON hotel.users (lower(email)) WHERE email IS NOT NULL;

COMMIT;

-- Provision default Manager and Receptionist roles for organizations that
-- already existed before the registration flow began creating role templates.
BEGIN;

INSERT INTO hotel.roles (
    id, organization_id, role_code, name, description, is_system
)
SELECT
    gen_random_uuid(), o.id, 'manager', 'Manager',
    'Hotel manager with operational and business-module access.', FALSE
FROM hotel.organizations AS o
WHERE NOT EXISTS (
    SELECT 1 FROM hotel.roles AS r
    WHERE r.organization_id = o.id AND r.role_code = 'manager'
);

INSERT INTO hotel.roles (
    id, organization_id, role_code, name, description, is_system
)
SELECT
    gen_random_uuid(), o.id, 'receptionist', 'Receptionist',
    'Front-desk access with configurable additional module permissions.', FALSE
FROM hotel.organizations AS o
WHERE NOT EXISTS (
    SELECT 1 FROM hotel.roles AS r
    WHERE r.organization_id = o.id
      AND r.role_code IN ('receptionist', 'front_desk')
);

INSERT INTO hotel.role_permissions (organization_id, role_id, permission_code)
SELECT r.organization_id, r.id, p.permission_code
FROM hotel.roles AS r
CROSS JOIN (VALUES
    ('dashboard.view'),
    ('reservations.view'), ('reservations.create'), ('reservations.update'),
    ('reservations.cancel'), ('reservations.check_in'), ('reservations.check_out'),
    ('guests.view'), ('guests.create'), ('guests.update'),
    ('rooms.view'), ('rooms.manage'),
    ('inventory.view'), ('inventory.manage'),
    ('accounting.view'), ('accounting.manage'),
    ('billing.view'), ('billing.manage'), ('payments.record'),
    ('reports.view'), ('reports.export'),
    ('settings.view'), ('settings.manage'), ('roles.view'), ('users.view'),
    ('tours.view'), ('tours.manage')
) AS p(permission_code)
WHERE r.role_code = 'manager'
  AND NOT EXISTS (
      SELECT 1 FROM hotel.role_permissions AS rp
      WHERE rp.organization_id = r.organization_id
        AND rp.role_id = r.id
        AND rp.permission_code = p.permission_code
  );

INSERT INTO hotel.role_permissions (organization_id, role_id, permission_code)
SELECT r.organization_id, r.id, p.permission_code
FROM hotel.roles AS r
CROSS JOIN (VALUES
    ('dashboard.view'),
    ('reservations.view'), ('reservations.create'), ('reservations.update'),
    ('reservations.cancel'), ('reservations.check_in'), ('reservations.check_out'),
    ('guests.view'), ('guests.create'), ('guests.update'),
    ('rooms.view')
) AS p(permission_code)
WHERE r.role_code IN ('receptionist', 'front_desk')
  AND NOT EXISTS (
      SELECT 1 FROM hotel.role_permissions AS rp
      WHERE rp.organization_id = r.organization_id
        AND rp.role_id = r.id
        AND rp.permission_code = p.permission_code
  );

COMMIT;
