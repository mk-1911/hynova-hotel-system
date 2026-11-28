-- Additive Hotelix features. Review and apply in the existing `hotel` schema.
-- No existing business records are modified or deleted.
CREATE TABLE IF NOT EXISTS hotel.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES hotel.organizations(id),
    recipient_user_id uuid NOT NULL REFERENCES hotel.users(id) ON DELETE CASCADE,
    hotel_id uuid NULL,
    notification_type varchar(40) NOT NULL,
    title varchar(180) NOT NULL,
    body text NOT NULL DEFAULT '',
    target_path varchar(500),
    is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    read_at timestamptz,
    dedupe_key varchar(220),
    CONSTRAINT chk_hotelix_notification_type CHECK (notification_type IN ('reservation','arrival','departure','low_stock','finance','system')),
    CONSTRAINT fk_hotelix_notification_hotel_org FOREIGN KEY(hotel_id, organization_id) REFERENCES hotel.hotels(id, organization_id)
);
ALTER TABLE hotel.notifications ADD COLUMN IF NOT EXISTS dedupe_key varchar(220);
CREATE UNIQUE INDEX IF NOT EXISTS ux_hotelix_notifications_dedupe ON hotel.notifications(dedupe_key);
CREATE INDEX IF NOT EXISTS ix_hotelix_notifications_user_unread
    ON hotel.notifications(recipient_user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_hotelix_notifications_org_created
    ON hotel.notifications(organization_id, created_at DESC);
ALTER TABLE hotel.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hotelix_notifications_user_scope ON hotel.notifications;
CREATE POLICY hotelix_notifications_user_scope ON hotel.notifications
    USING (organization_id = hotel.current_organization_id()
       AND recipient_user_id = hotel.current_user_id())
    WITH CHECK (organization_id = hotel.current_organization_id()
       AND recipient_user_id = hotel.current_user_id());
GRANT SELECT, INSERT, UPDATE ON hotel.notifications TO hotel_app;

CREATE TABLE IF NOT EXISTS hotel.staff_invitations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES hotel.organizations(id),
    branch_id uuid NOT NULL,
    invited_email varchar(255) NOT NULL,
    role_id uuid NOT NULL,
    token_hash char(64) NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL,
    accepted_at timestamptz,
    created_by uuid NOT NULL REFERENCES hotel.users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_hotelix_staff_invite_role_org FOREIGN KEY(role_id, organization_id) REFERENCES hotel.roles(id, organization_id),
    CONSTRAINT fk_hotelix_staff_invite_branch_org FOREIGN KEY(branch_id, organization_id) REFERENCES hotel.branches(id, organization_id)
);
CREATE INDEX IF NOT EXISTS ix_hotelix_staff_invites_org_email ON hotel.staff_invitations(organization_id, invited_email);
ALTER TABLE hotel.staff_invitations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hotelix_staff_invites_org_scope ON hotel.staff_invitations;
CREATE POLICY hotelix_staff_invites_org_scope ON hotel.staff_invitations
    USING (organization_id = hotel.current_organization_id()
        OR token_hash = NULLIF(current_setting('app.staff_invite_token_hash', true), ''))
    WITH CHECK (organization_id = hotel.current_organization_id()
        OR token_hash = NULLIF(current_setting('app.staff_invite_token_hash', true), ''));
GRANT SELECT, INSERT, UPDATE, DELETE ON hotel.staff_invitations TO hotel_app;

-- Reservation creation notifications are delivered only to active members of
-- the same organization; tenant-aware application reads still enforce RLS.
CREATE OR REPLACE FUNCTION hotel.hotelix_notify_new_reservation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = hotel, pg_temp AS $$
DECLARE
  event_title text;
  event_body text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    event_title := 'New reservation';
    event_body := 'A reservation was created and is ready for review.';
  ELSIF NEW.status = 'Cancelled' AND OLD.status IS DISTINCT FROM NEW.status THEN
    event_title := 'Reservation cancelled';
    event_body := 'A reservation was cancelled.';
    UPDATE hotel.notifications SET is_read=true, read_at=now()
      WHERE dedupe_key LIKE 'arrival:'||NEW.id::text||':%' OR dedupe_key LIKE 'departure:'||NEW.id::text||':%';
  ELSIF NEW.status = 'Checked_In' AND OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE hotel.notifications SET is_read=true, read_at=now()
      WHERE dedupe_key LIKE 'arrival:'||NEW.id::text||':%';
    RETURN NEW;
  ELSIF NEW.status = 'Checked_Out' AND OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE hotel.notifications SET is_read=true, read_at=now()
      WHERE dedupe_key LIKE 'departure:'||NEW.id::text||':%';
    RETURN NEW;
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO hotel.notifications(organization_id, recipient_user_id, hotel_id, notification_type, title, body, target_path)
  SELECT NEW.organization_id, m.user_id, NEW.hotel_id, 'reservation', event_title,
         event_body, '/reservations'
  FROM hotel.memberships m
  JOIN hotel.role_permissions rp ON rp.role_id=m.role_id AND rp.organization_id=m.organization_id AND rp.permission_code='reservations.view'
  WHERE m.organization_id = NEW.organization_id AND m.is_active = true
    AND (m.branch_id IS NULL OR m.branch_id = (SELECT h.branch_id FROM hotel.hotels h WHERE h.id=NEW.hotel_id AND h.organization_id=NEW.organization_id));
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_hotelix_new_reservation_notification ON hotel.reservations;
CREATE TRIGGER trg_hotelix_new_reservation_notification
AFTER INSERT OR UPDATE OF status ON hotel.reservations FOR EACH ROW
EXECUTE FUNCTION hotel.hotelix_notify_new_reservation();

-- Low-stock notifications are emitted only when an item is newly at/below its
-- reorder threshold, and only to branch members granted inventory.view.
CREATE OR REPLACE FUNCTION hotel.hotelix_notify_low_stock() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = hotel, pg_temp AS $$
BEGIN
  IF NEW.is_active = false OR NEW.quantity > NEW.minimum_quantity THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.quantity <= OLD.minimum_quantity
     AND OLD.minimum_quantity = NEW.minimum_quantity THEN
    RETURN NEW;
  END IF;
  INSERT INTO hotel.notifications(organization_id, recipient_user_id, hotel_id, notification_type, title, body, target_path)
  SELECT NEW.organization_id, m.user_id, NEW.hotel_id, 'low_stock', 'Inventory below minimum',
         NEW.name || ' has ' || NEW.quantity::text || ' ' || NEW.unit || ' remaining (minimum ' || NEW.minimum_quantity::text || ').', '/inventory'
  FROM hotel.memberships m
  JOIN hotel.role_permissions rp ON rp.role_id=m.role_id AND rp.organization_id=m.organization_id AND rp.permission_code='inventory.view'
  WHERE m.organization_id=NEW.organization_id AND m.is_active=true
    AND (m.branch_id IS NULL OR m.branch_id=NEW.branch_id);
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_hotelix_low_stock_notification ON hotel.inventory_items;
CREATE TRIGGER trg_hotelix_low_stock_notification
AFTER INSERT OR UPDATE OF quantity, minimum_quantity, is_active ON hotel.inventory_items
FOR EACH ROW EXECUTE FUNCTION hotel.hotelix_notify_low_stock();

-- Finance activity is disclosed only to members with accounting.view in the
-- same organization and branch. No financial notification is sent to reception.
CREATE OR REPLACE FUNCTION hotel.hotelix_notify_finance_transaction() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = hotel, pg_temp AS $$
BEGIN
  INSERT INTO hotel.notifications(organization_id, recipient_user_id, hotel_id, notification_type, title, body, target_path)
  SELECT NEW.organization_id, m.user_id, NEW.hotel_id, 'finance', 'New finance transaction',
         NEW.transaction_type || ': ' || NEW.description || ' (' || NEW.currency || ' ' || NEW.amount::text || ').', '/finance'
  FROM hotel.memberships m
  JOIN hotel.role_permissions rp ON rp.role_id=m.role_id AND rp.organization_id=m.organization_id AND rp.permission_code IN ('accounting.view','accounting.manage')
  WHERE m.organization_id=NEW.organization_id AND m.is_active=true
    AND (m.branch_id IS NULL OR m.branch_id=NEW.branch_id)
  GROUP BY m.user_id;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_hotelix_finance_notification ON hotel.finance_transactions;
CREATE TRIGGER trg_hotelix_finance_notification
AFTER INSERT ON hotel.finance_transactions
FOR EACH ROW EXECUTE FUNCTION hotel.hotelix_notify_finance_transaction();
