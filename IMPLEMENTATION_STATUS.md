# Hotelix implementation status — 2026-11-28

This handoff contains the existing Hotelix React/TanStack frontend and FastAPI backend plus the implementation updates listed below. It is a substantial integrated source update, but it is **not certified production-ready** until the manual SQL is reviewed/applied and the deployment-specific checks listed at the end are completed.

## Implemented in this source update

### Existing product foundation retained
- Existing FastAPI backend, PostgreSQL `hotel` schema, email OTP login, HTTP-only `hotel_session` cookie, session lifecycle, CSRF protections, tenant context, PostgreSQL RLS and permission dependencies retained.
- Lovable/TanStack React frontend retained as the UI foundation; Hotelix branding used in active app code.
- Existing reservation, guest, room, room-type, front-desk, finance, reports, inventory, profile and account-security workflows retained.
- Existing frontend API client uses cookies, `/api/v1`, structured errors and no implicit mock fallback.

### Added in this implementation pass
- Tours backend: list/create/update packages; list/create/update departures; list/create/update bookings; status changes; organization-scoped SQL and permission checks; departure capacity is locked and checked before booking changes.
- Warehouse backend: branch-scoped warehouse list/create/update, stock ledger, product list/create and stock movement recording. Warehouse/product stock is kept distinct from hotel-scoped `inventory_items`.
- Warehouse frontend: warehouse listing/creation, product creation, stock ledger display and stock movement form.
- Staff provisioning: invite Manager/Receptionist by email, accept one-time expiring invitation, create user with the existing Argon2id hasher, assign the existing organization role and branch membership; staff listing and role changes, with owner/self-role-change protection and security-event audit records. Requires `users.manage`, existing role templates and Brevo delivery configuration.
- Persistent notifications: read/unread list, unread count, mark one/all read; additive SQL table with recipient/organization RLS; reservation-created/cancelled, low-stock threshold and finance-transaction trigger notifications. Low-stock/finance notifications are scoped to matching branches and relevant permission grants.
- Global search: added tour package/destination and permission-gated finance transaction/category search; frontend adds finance results and debounced input.
- Avatar storage: added private Supabase Storage adapter with server-only service-role key, private object proxy, per-user object keys, validation and local development fallback.
- Arabic UI localization: added a shared Arabic copy dictionary and DOM text/attribute translation observer so static labels across route modules are covered, with restoration when switching back to English; table headers and status badges use explicit translation paths.
- Added manual additive SQL migration `apps/api/migrations/hotelix_notifications_staff.sql`.
- Added deterministic, repeatable development/staging seed `apps/api/migrations/hotelix_development_seed.sql` for exactly 2 organizations and 3 hotels per organization, with related users, roles, permissions, guests, rooms, reservations, invoices, payments, finance, inventory, warehouses, products, suppliers, tours, accounts and journal entries.

## New/extended API surface

- `GET/POST /api/v1/tours/packages`
- `PATCH /api/v1/tours/packages/{package_id}`
- `GET/POST /api/v1/tours/departures`
- `PATCH /api/v1/tours/departures/{departure_id}`
- `GET/POST /api/v1/tours/bookings`
- `PATCH /api/v1/tours/bookings/{booking_id}`
- `PATCH /api/v1/tours/bookings/{booking_id}/status?new_status=...`
- `GET/POST /api/v1/warehouses`
- `PATCH /api/v1/warehouses/{warehouse_id}`
- `GET /api/v1/warehouses/{warehouse_id}/stock`
- `GET/POST /api/v1/products`
- `POST /api/v1/warehouses/{warehouse_id}/movements`
- `GET /api/v1/notifications`, `GET /api/v1/notifications/unread-count`
- `PATCH /api/v1/notifications/{notification_id}/read`, `POST /api/v1/notifications/read-all`
- `GET /api/v1/staff/members`, `PATCH /api/v1/staff/members/{membership_id}/role`
- `GET/POST /api/v1/staff/invitations`, `POST /api/v1/staff/invitations/accept`
- Existing `GET /api/v1/hotels/{hotel_id}/search` now includes permission-gated tour and finance results.

## Manual database setup required

1. Review and apply `apps/api/migrations/hotelix_account_settings.sql` if not already applied.
2. Review and apply `apps/api/migrations/hotelix_notifications_staff.sql` to add persistent notifications, staff invitations, RLS policies, grants and reservation notification trigger.
3. Run `apps/api/migrations/hotelix_development_seed.sql` **only against a development/staging database**. It is deterministic and non-destructive, but it creates sample users and business/financial records. Do not run it in production.
4. The seed users all use the development-only password `HotelixDemo!2026`; change or delete those accounts before any non-demo use.
5. No database script was executed against the user's Supabase database in this workspace.

## Supabase Storage setup for persistent avatars

Create a **private** Storage bucket named `hotelix-avatars` (or set `SUPABASE_AVATAR_BUCKET`). Configure these backend-only environment variables on the API host:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` — secret; never expose it in `VITE_*` variables or the browser.
- `SUPABASE_AVATAR_BUCKET=hotelix-avatars`

When configured, profile objects are stored under `avatars/{user_uuid}.{png|jpg|webp}` and served through the authenticated API route. Without these settings the backend falls back to local filesystem storage, which is development-only and not durable on ephemeral hosting.

## Verification actually performed

- Python `compileall` over backend app — passed.
- Backend unit tests — 43 passed. Updated the cookie assertion to verify `SameSite=lax` in DEBUG and `SameSite=none; Secure` for the production cross-site Vercel/API setup.
- TypeScript/TSX syntax transpilation — 110 source files, zero syntax diagnostics.

## Not verified / remaining deployment work

- Full frontend dependency installation, strict TypeScript type-check and Vite production build were not completed; `npm install` timed out in this environment.
- FastAPI application import/OpenAPI startup could not be verified because the runtime environment lacks the `psycopg` driver, although it is declared in `requirements.txt`.
- No live Supabase database, RLS, SQL migration or seed execution was performed. Review the SQL against the current database before applying.
- No browser-based desktop/mobile or Arabic/RTL visual QA was performed. Static UI copy is covered by the shared Arabic dictionary/DOM translator and explicit table/status translations, but dynamic content, chart internals and all edge-case strings still need visual bilingual review.
- Supabase Storage must be provisioned and its server-side secrets configured before durable production avatar storage is available.
- Email invitation delivery requires the existing Brevo configuration (`BREVO_API_KEY`, `EMAIL_FROM`).
- Existing auth cookie behavior is configured for cross-site deployment (`SameSite=None; Secure` outside DEBUG); verify HTTPS and exact CORS origins on the deployed API/frontend.
- Full audit of all legacy API contracts, production data constraints, role-specific workflows and RLS policies remains necessary before describing the deployment as production-certified.
