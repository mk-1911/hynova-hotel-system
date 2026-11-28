-- HOTELIX DEVELOPMENT/STAGING SEED ONLY.
-- Safe to rerun: deterministic IDs + INSERT ... ON CONFLICT DO NOTHING.
-- This script never deletes or updates existing business data.
-- Run as the database owner against an EMPTY development/staging database
-- after confirming schema `hotel` matches the supplied 2026-11-28 export.
BEGIN;
DO $$
DECLARE
  oi int; hi int; i int; j int;
  org_id uuid; branch_id uuid; hotel_id uuid;
  owner_id uuid; manager_id uuid; reception_id uuid;
  owner_role uuid; manager_role uuid; reception_role uuid;
  room_type_a uuid; room_type_b uuid; room_type_c uuid;
  customer_id uuid; room_id uuid; reservation_id uuid;
  category_income uuid; category_expense uuid; inv_category uuid;
  inv_item uuid; warehouse_id uuid; product_id uuid; supplier_id uuid;
  tour_package_id uuid; departure_id uuid; invoice_id uuid;
  account_cash uuid; account_revenue uuid; journal_id uuid;
  seed_key text;
BEGIN
  -- Shared permission catalogue (existing grants are preserved).
  INSERT INTO hotel.permissions(code,name,description) VALUES
    ('dashboard.view','View dashboard','Access dashboard metrics'),
    ('reservations.view','View reservations','View reservation records'),
    ('reservations.create','Create reservations','Create reservations'),
    ('reservations.update','Update reservations','Modify reservations'),
    ('reservations.cancel','Cancel reservations','Cancel reservations'),
    ('reservations.check_in','Check in guests','Perform check-in'),
    ('reservations.check_out','Check out guests','Perform check-out'),
    ('guests.view','View guests','View guest records'),
    ('guests.create','Create guests','Create guest records'),
    ('guests.update','Update guests','Modify guest records'),
    ('rooms.view','View rooms','View room inventory'),
    ('rooms.manage','Manage rooms','Manage rooms and room types'),
    ('inventory.view','View inventory','View stock and warehouses'),
    ('inventory.manage','Manage inventory','Manage inventory and warehouses'),
    ('accounting.view','View finance','View financial information'),
    ('accounting.manage','Manage finance','Manage financial transactions'),
    ('reports.view','View reports','View reports'),
    ('reports.export','Export reports','Export reports'),
    ('settings.view','View settings','View property settings'),
    ('settings.manage','Manage settings','Manage property settings'),
    ('users.view','View users','View organization users'),
    ('users.manage','Manage users','Invite and manage staff'),
    ('roles.view','View roles','View role grants'),
    ('roles.manage','Manage roles','Manage role grants'),
    ('tours.view','View tours','View tour operations'),
    ('tours.manage','Manage tours','Manage tour operations')
  ON CONFLICT (code) DO NOTHING;

  FOR oi IN 1..2 LOOP
    org_id := md5('hotelix-dev-org-'||oi)::uuid;
    INSERT INTO hotel.organizations(id,name,email,phone,address,is_active)
      VALUES(org_id, CASE oi WHEN 1 THEN 'Hotelix Demo Group One' ELSE 'Hotelix Demo Group Two' END,
        'admin'||oi||'@hotelix-demo.test','+20100000000'||oi,'Egypt',true)
      ON CONFLICT (id) DO NOTHING;

    owner_id := md5('hotelix-dev-owner-'||oi)::uuid;
    manager_id := md5('hotelix-dev-manager-'||oi)::uuid;
    reception_id := md5('hotelix-dev-reception-'||oi)::uuid;
    INSERT INTO hotel.users(id,username,password_hash,email,first_name,last_name,is_active) VALUES
      (owner_id,'hx_owner_'||oi,'$argon2id$v=19$m=19456,t=2,p=1$LUltcfU0/+szVq5JA7MLAw$bZXZ1NZVXVfjYfjG48onDURCgNb7o52CZqI4EXnZYwE','owner'||oi||'@hotelix-demo.test','Demo','Owner',true),
      (manager_id,'hx_manager_'||oi,'$argon2id$v=19$m=19456,t=2,p=1$LUltcfU0/+szVq5JA7MLAw$bZXZ1NZVXVfjYfjG48onDURCgNb7o52CZqI4EXnZYwE','manager'||oi||'@hotelix-demo.test','Demo','Manager',true),
      (reception_id,'hx_reception_'||oi,'$argon2id$v=19$m=19456,t=2,p=1$LUltcfU0/+szVq5JA7MLAw$bZXZ1NZVXVfjYfjG48onDURCgNb7o52CZqI4EXnZYwE','reception'||oi||'@hotelix-demo.test','Demo','Receptionist',true)
    ON CONFLICT (id) DO NOTHING;

    owner_role := md5('hotelix-dev-role-owner-'||oi)::uuid;
    manager_role := md5('hotelix-dev-role-manager-'||oi)::uuid;
    reception_role := md5('hotelix-dev-role-reception-'||oi)::uuid;
    INSERT INTO hotel.roles(id,organization_id,role_code,name,description,is_system) VALUES
      (owner_role,org_id,'owner','Owner','Full organization access',true),
      (manager_role,org_id,'manager','Manager','Hotel management access',true),
      (reception_role,org_id,'receptionist','Receptionist','Front desk operations',true)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO hotel.role_permissions(organization_id,role_id,permission_code)
      SELECT org_id,owner_role,code FROM hotel.permissions
      ON CONFLICT DO NOTHING;
    INSERT INTO hotel.role_permissions(organization_id,role_id,permission_code)
      SELECT org_id,manager_role,code FROM hotel.permissions
      WHERE code NOT IN ('users.manage','memberships.manage','security.manage','audit.view','roles.manage')
      ON CONFLICT DO NOTHING;
    INSERT INTO hotel.role_permissions(organization_id,role_id,permission_code)
      SELECT org_id,reception_role,code FROM hotel.permissions
      WHERE code IN ('dashboard.view','reservations.view','reservations.create','reservations.update','reservations.cancel','reservations.check_in','reservations.check_out','guests.view','guests.create','guests.update','rooms.view','tours.view')
      ON CONFLICT DO NOTHING;

    INSERT INTO hotel.memberships(organization_id,user_id,branch_id,is_active,role_id)
      VALUES(org_id,owner_id,NULL,true,owner_role)
      ON CONFLICT DO NOTHING;

    FOR hi IN 1..3 LOOP
      seed_key := oi||'-'||hi;
      branch_id := md5('hotelix-dev-branch-'||seed_key)::uuid;
      hotel_id := md5('hotelix-dev-hotel-'||seed_key)::uuid;
      INSERT INTO hotel.branches(id,organization_id,name,address,phone,is_active)
        VALUES(branch_id,org_id,'Branch '||hi||' - Group '||oi,'Egypt','+2011000000'||oi||hi,true)
        ON CONFLICT (id) DO NOTHING;
      INSERT INTO hotel.hotels(id,organization_id,branch_id,name,address,star_rating,is_active)
        VALUES(hotel_id,org_id,branch_id,'Hotelix Property '||oi||'-'||hi,'Egypt',4.5,true)
        ON CONFLICT (id) DO NOTHING;
      INSERT INTO hotel.memberships(organization_id,user_id,branch_id,is_active,role_id) VALUES
        (org_id,manager_id,branch_id,true,manager_role),
        (org_id,reception_id,branch_id,true,reception_role)
        ON CONFLICT DO NOTHING;

      room_type_a := md5('hotelix-dev-rt-a-'||seed_key)::uuid;
      room_type_b := md5('hotelix-dev-rt-b-'||seed_key)::uuid;
      room_type_c := md5('hotelix-dev-rt-c-'||seed_key)::uuid;
      INSERT INTO hotel.room_types(id,hotel_id,name,capacity,base_rate,description,is_active) VALUES
        (room_type_a,hotel_id,'Deluxe King',2,1800,'King bed, city view',true),
        (room_type_b,hotel_id,'Twin Suite',3,2600,'Twin beds with lounge',true),
        (room_type_c,hotel_id,'Royal Suite',4,5200,'Premium suite with separate living area',true)
        ON CONFLICT (id) DO NOTHING;

      FOR i IN 1..18 LOOP
        room_id := md5('hotelix-dev-room-'||seed_key||'-'||i)::uuid;
        INSERT INTO hotel.rooms(id,hotel_id,room_type_id,room_number,floor_number,status)
          VALUES(room_id,hotel_id,CASE WHEN i%3=0 THEN room_type_c WHEN i%2=0 THEN room_type_b ELSE room_type_a END,
            (100+hi*100+i)::text,1+((i-1)/6),CASE WHEN i=18 THEN 'Maintenance' WHEN i<=12 THEN 'Reserved' ELSE 'Available' END)
          ON CONFLICT (id) DO NOTHING;
      END LOOP;

      FOR i IN 1..24 LOOP
        customer_id := md5('hotelix-dev-customer-'||seed_key||'-'||i)::uuid;
        INSERT INTO hotel.customers(id,organization_id,full_name,email,phone,nationality,is_active)
          VALUES(customer_id,org_id,'Guest '||oi||'-'||hi||'-'||i,'guest.'||oi||'.'||hi||'.'||i||'@hotelix-demo.test','+2012'||lpad((oi*100000+hi*1000+i)::text,8,'0'),'Egyptian',true)
          ON CONFLICT (id) DO NOTHING;
      END LOOP;

      -- Twelve non-overlapping sample reservations per property.
      FOR i IN 1..12 LOOP
        customer_id := md5('hotelix-dev-customer-'||seed_key||'-'||i)::uuid;
        room_id := md5('hotelix-dev-room-'||seed_key||'-'||i)::uuid;
        reservation_id := md5('hotelix-dev-reservation-'||seed_key||'-'||i)::uuid;
        INSERT INTO hotel.reservations(id,organization_id,hotel_id,customer_id,booking_number,check_in,check_out,status,created_by_id)
          VALUES(reservation_id,org_id,hotel_id,customer_id,'HX-'||oi||'-'||hi||'-'||lpad(i::text,4,'0'),CURRENT_DATE+(i*2),CURRENT_DATE+(i*2)+2,
            CASE WHEN i%5=0 THEN 'Pending' ELSE 'Confirmed' END,owner_id)
          ON CONFLICT (id) DO NOTHING;
        INSERT INTO hotel.reservation_rooms(id,reservation_id,room_id,nightly_rate,adults_count,children_count,hotel_id)
          VALUES(md5('hotelix-dev-res-room-'||seed_key||'-'||i)::uuid,reservation_id,room_id,CASE WHEN i%3=0 THEN 5200 WHEN i%2=0 THEN 2600 ELSE 1800 END,2,0,hotel_id)
          ON CONFLICT (id) DO NOTHING;
      END LOOP;

      -- Invoices, invoice lines and completed payments.
      FOR i IN 1..4 LOOP
        invoice_id := md5('hotelix-dev-invoice-'||seed_key||'-'||i)::uuid;
        customer_id := md5('hotelix-dev-customer-'||seed_key||'-'||i)::uuid;
        INSERT INTO hotel.invoices(id,organization_id,customer_id,invoice_number,invoice_date,due_date,subtotal,tax_amount,discount_amount,total_amount,currency,status,hotel_id)
          VALUES(invoice_id,org_id,customer_id,'HX-INV-'||oi||'-'||hi||'-'||i,CURRENT_DATE-i,CURRENT_DATE+14,5000,700,0,5700,'EGP','Paid',hotel_id)
          ON CONFLICT (id) DO NOTHING;
        INSERT INTO hotel.invoice_items(id,invoice_id,description,quantity,unit_price,discount_amount,tax_rate,tax_amount,line_total)
          VALUES(md5('hotelix-dev-invoice-item-'||seed_key||'-'||i)::uuid,invoice_id,'Accommodation charge',1,5000,0,14,700,5700)
          ON CONFLICT (id) DO NOTHING;
        INSERT INTO hotel.payments(id,organization_id,invoice_id,payment_date,amount,payment_method,transaction_reference,status)
          VALUES(md5('hotelix-dev-payment-'||seed_key||'-'||i)::uuid,org_id,invoice_id,now()-make_interval(days=>i),5700,'Credit_Card','HXPAY-'||oi||'-'||hi||'-'||i,'Completed')
          ON CONFLICT (id) DO NOTHING;
      END LOOP;

      category_income := md5('hotelix-dev-fin-income-'||seed_key)::uuid;
      category_expense := md5('hotelix-dev-fin-expense-'||seed_key)::uuid;
      INSERT INTO hotel.finance_categories(id,organization_id,branch_id,hotel_id,name,category_type)
        VALUES(category_income,org_id,branch_id,hotel_id,'Room Revenue','Income'),
              (category_expense,org_id,branch_id,hotel_id,'Operating Expenses','Expense')
        ON CONFLICT (id) DO NOTHING;
      FOR i IN 1..12 LOOP
        INSERT INTO hotel.finance_transactions(id,organization_id,branch_id,hotel_id,category_id,transaction_type,description,amount,currency,payment_method,reference_number,transaction_date,created_by)
          VALUES(md5('hotelix-dev-fin-tx-'||seed_key||'-'||i)::uuid,org_id,branch_id,hotel_id,
            CASE WHEN i%3=0 THEN category_expense ELSE category_income END,
            CASE WHEN i%3=0 THEN 'Expense' ELSE 'Income' END,
            CASE WHEN i%3=0 THEN 'Monthly operating cost' ELSE 'Accommodation revenue' END,
            CASE WHEN i%3=0 THEN 3500+i*100 ELSE 6200+i*250 END,'EGP','Bank_Transfer','HXFIN-'||oi||'-'||hi||'-'||i,CURRENT_DATE-i,manager_id)
          ON CONFLICT (id) DO NOTHING;
      END LOOP;

      inv_category := md5('hotelix-dev-inv-cat-'||seed_key)::uuid;
      INSERT INTO hotel.inventory_categories(id,organization_id,branch_id,hotel_id,name)
        VALUES(inv_category,org_id,branch_id,hotel_id,'Guest Amenities') ON CONFLICT (id) DO NOTHING;
      inv_item := md5('hotelix-dev-inv-item-'||seed_key)::uuid;
      INSERT INTO hotel.inventory_items(id,organization_id,branch_id,hotel_id,category_id,name,sku,description,unit,quantity,minimum_quantity,unit_cost,location,is_active)
        VALUES(inv_item,org_id,branch_id,hotel_id,inv_category,'Premium Bath Set','HX-'||oi||hi||'-BATH','Bath amenities set','set',85,30,95,'Main store',true)
        ON CONFLICT (id) DO NOTHING;
      INSERT INTO hotel.inventory_movements(id,organization_id,branch_id,hotel_id,item_id,movement_type,quantity,unit_cost,reference_number,notes,created_by)
        VALUES(md5('hotelix-dev-inv-move-'||seed_key)::uuid,org_id,branch_id,hotel_id,inv_item,'Stock_In',85,95,'HX-STOCK-'||oi||hi,'Initial sample stock',manager_id)
        ON CONFLICT (id) DO NOTHING;

      warehouse_id := md5('hotelix-dev-warehouse-'||seed_key)::uuid;
      product_id := md5('hotelix-dev-product-'||seed_key)::uuid;
      supplier_id := md5('hotelix-dev-supplier-'||seed_key)::uuid;
      INSERT INTO hotel.warehouses(id,organization_id,branch_id,name,location,is_active)
        VALUES(warehouse_id,org_id,branch_id,'Central Store','Service level -1',true) ON CONFLICT (id) DO NOTHING;
      INSERT INTO hotel.products(id,organization_id,sku,name,unit,minimum_stock,is_active)
        VALUES(product_id,org_id,'HX-'||oi||hi||'-LINEN','Premium Bed Linen','set',25,true) ON CONFLICT (id) DO NOTHING;
      INSERT INTO hotel.stock_movements(id,warehouse_id,product_id,movement_type,quantity,reference_number,created_by_id,organization_id)
        VALUES(md5('hotelix-dev-stock-move-'||seed_key)::uuid,warehouse_id,product_id,'Initial_Stock',120,1000+oi*100+hi,manager_id,org_id)
        ON CONFLICT (id) DO NOTHING;
      INSERT INTO hotel.suppliers(id,organization_id,supplier_code,name,phone,email,address,is_active)
        VALUES(supplier_id,org_id,'HX-SUP-'||oi||hi,'Hospitality Supply Co.','+2011555000'||oi||hi,'supply.'||oi||hi||'@hotelix-demo.test','Egypt',true)
        ON CONFLICT (id) DO NOTHING;

      tour_package_id := md5('hotelix-dev-tour-'||seed_key)::uuid;
      departure_id := md5('hotelix-dev-tour-dep-'||seed_key)::uuid;
      INSERT INTO hotel.tour_packages(id,organization_id,name,destination,duration_days,description,base_price,is_active)
        VALUES(tour_package_id,org_id,'Cultural Discovery '||oi||'-'||hi,'Cairo & Giza',2,'Guided heritage experience for hotel guests',2400,true)
        ON CONFLICT (id) DO NOTHING;
      INSERT INTO hotel.tour_departures(id,tour_package_id,departure_date,return_date,capacity,price_per_person,status,organization_id)
        VALUES(departure_id,tour_package_id,CURRENT_DATE+14,CURRENT_DATE+15,24,2400,'Scheduled',org_id)
        ON CONFLICT (id) DO NOTHING;
      INSERT INTO hotel.tour_bookings(id,organization_id,tour_departure_id,customer_id,booking_number,persons_count,total_amount,status)
        VALUES(md5('hotelix-dev-tour-book-'||seed_key)::uuid,org_id,departure_id,md5('hotelix-dev-customer-'||seed_key||'-1')::uuid,'HXT-'||oi||'-'||hi,2,4800,'Confirmed')
        ON CONFLICT (id) DO NOTHING;

      -- A minimal chart of accounts and balanced posted journal entry.
      account_cash := md5('hotelix-dev-account-cash-'||oi)::uuid;
      account_revenue := md5('hotelix-dev-account-revenue-'||oi)::uuid;
      INSERT INTO hotel.accounts(id,organization_id,account_code,account_name,account_type,is_active)
        VALUES(account_cash,org_id,'1000','Cash and Bank','Asset',true),
              (account_revenue,org_id,'4000','Accommodation Revenue','Revenue',true)
        ON CONFLICT (id) DO NOTHING;
      journal_id := md5('hotelix-dev-journal-'||seed_key)::uuid;
      INSERT INTO hotel.journal_entries(id,organization_id,entry_number,entry_date,description,status,created_by_id)
        VALUES(journal_id,org_id,'HX-JE-'||oi||'-'||hi,CURRENT_DATE,'Sample accommodation revenue','Posted',manager_id)
        ON CONFLICT (id) DO NOTHING;
      INSERT INTO hotel.journal_entry_lines(id,journal_entry_id,account_id,debit,credit,description,organization_id)
        VALUES(md5('hotelix-dev-jline-debit-'||seed_key)::uuid,journal_id,account_cash,4800,0,'Cash receipt',org_id),
              (md5('hotelix-dev-jline-credit-'||seed_key)::uuid,journal_id,account_revenue,0,4800,'Room revenue',org_id)
        ON CONFLICT (id) DO NOTHING;

      INSERT INTO hotel.hotel_settings(organization_id,branch_id,hotel_id,setting_key,setting_value,updated_by)
        VALUES(org_id,branch_id,hotel_id,'currency','"EGP"'::jsonb,manager_id),
              (org_id,branch_id,hotel_id,'timezone','"Africa/Cairo"'::jsonb,manager_id)
        ON CONFLICT (hotel_id,setting_key) DO NOTHING;
    END LOOP;
  END LOOP;
END $$;
COMMIT;

-- Demo sign-in accounts (development/staging only):
-- hx_owner_1 / hx_manager_1 / hx_reception_1 (same suffix 2 for org 2)
-- Password for every seeded account: HotelixDemo!2026
