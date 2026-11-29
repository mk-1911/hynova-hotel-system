# Hotelix — Hotel Management System

Hotelix is a multi-property hotel management application. The repository contains the React/TypeScript frontend and the FastAPI/PostgreSQL backend.

## Project layout

- `apps/web` — React 19, TypeScript, TanStack Router and Vite frontend (Hotelix design system).
- `Designs/` — original design references.
- `apps/api` — FastAPI API, SQLAlchemy repositories, authentication and business modules.
- `apps/api/migrations` — manual PostgreSQL scripts. This project does not require Alembic.

## Local development (frontend http://localhost:8081, backend http://127.0.0.1:8000)

Backend (`apps/api`, Python 3.11+):
1. `python -m venv .venv`, activate it, then `python -m pip install -r requirements.txt`.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL`, `DB_SCHEMA`, the three secrets and the Brevo values. Keep `DEBUG=true` locally so the session cookie works over plain HTTP, and keep `CORS_ORIGINS=http://localhost:8081,http://127.0.0.1:8081`.
3. Review and run the SQL scripts in `apps/api/migrations` as the database owner (see "Database changes").
4. Start: `uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`.

Frontend (`apps/web`):
1. `npm install --legacy-peer-deps`.
2. Leave `VITE_API_BASE_URL` empty. `npm run dev` serves http://localhost:8081 and proxies `/api` to http://127.0.0.1:8000 (override with `DEV_API_PROXY_TARGET`). The browser only talks to localhost:8081, so the HttpOnly `hotel_session` cookie stays first-party. Do not call 127.0.0.1:8000 directly from the page: `localhost` and `127.0.0.1` are different sites and the cookie would be dropped.
3. Open http://localhost:8081 (use `localhost`, not `127.0.0.1`).

Production: set `DEBUG=false`, serve over HTTPS, keep `VITE_API_BASE_URL` empty on Vercel and keep the `/api` rewrite in `apps/web/vercel.json`.

## Security notes

- Never commit `.env`, database credentials, Brevo keys or generated secrets.
- The browser authenticates with the `hotel_session` HTTP-only cookie; it does not store bearer tokens in localStorage.
- Configure the backend `CORS_ORIGINS` to include the exact deployed frontend origin.
- Use HTTPS and enable HSTS in production.
- Use a dedicated test database for automated integration tests.

## Database changes

Read each SQL file before execution. `hotelix_account_settings.sql` adds the account phone field and verification challenge tables, and adds case-insensitive uniqueness indexes. Existing duplicate usernames/emails may need cleanup before those indexes can be created. The script assumes schema `hotel` and database role `hotel_app`; adjust it only after checking the actual deployment schema and role.

## Deployment proxy

`apps/web/vercel.json` rewrites `/api/:path*` to the backend origin so the browser can use the same-origin `/api/v1` path with cookie authentication. Update the destination if the backend host changes, and keep `VITE_API_BASE_URL` empty in production so requests stay relative.

## Verification

`VERIFICATION.md` records exactly what was run, what passed and what remains unverified. Read it before describing the project as production-ready.

## Known integration limitations

- Tour tables exist in the broader database design, but this source archive contains no tour API routes. The frontend now reports that honestly instead of silently presenting demo records when connected to the backend.
- The receptionist permission editor requires an existing `receptionist` or `front_desk` role in the organization.
- Profile photos are stored on the API server filesystem. Production hosting must provide persistent storage or replace this with object storage before relying on durable avatars.
- Full frontend production build and live PostgreSQL integration tests must be run in the deployment environment; they could not be verified in this workspace without installing the frontend dependencies and connecting the target database.

## Current handoff status (2026-11-28)

Implemented in this source update:

- Hotelix branding replaces the previous product names in active application code.
- Frontend API client now uses the `/api/v1` prefix, includes cookies, handles 204 responses and does not silently fall back to mock data unless `VITE_USE_MOCKS=true`.
- Login now follows password → email OTP → authenticated session. Registration sends the backend's actual organization/property fields. Password reset consumes the token from the email link.
- Account settings support verified email changes, username changes with password re-authentication and email OTP, phone changes with password re-authentication and email OTP, password changes, personal details, avatar upload and session listing/revocation.
- Email, username and password changes preserve the current session and revoke other sessions. Phone changes do not revoke sessions.
- Account-change challenge storage, phone-number column, email-change challenge table and case-insensitive username/email indexes are included in the manual SQL script.
- New organizations receive Owner, Manager and Receptionist role templates. Manager and Receptionist have distinct default permission grants; Owners can configure additional receptionist module visibility.
- Frontend hotel selection is based on hotels returned by the API. Dashboard, reservations, guests, rooms, finance, inventory, reports, notifications and settings use real API paths when the backend is configured.
- New reservation, guest, room, room-type, finance transaction, inventory item and stock movement forms submit to the API. Room status changes use the guarded backend endpoint; occupied status is controlled by check-in/out.
- Reports use backend metrics and can export the occupancy series as CSV.
- Repository hardening covers reservation date/guest validation, room-status guards, reservation transition rules, room conflict checks, duplicate-phone normalization, OTP/session/password-reset input validation and dashboard date/revenue handling.

Not fully completed or verified in this handoff:

- **Tours:** the database design contains tour tables, but the supplied backend source has no tour endpoints. The UI now states this instead of displaying demo data. Implementing the endpoints safely requires the exact live table definitions.
- **Staff provisioning:** Manager and Receptionist role templates and permission checks are present, but this archive does not yet contain a complete employee invitation/user-assignment screen and workflow.
- **Arabic:** the existing language/RTL infrastructure remains, but every newly touched and legacy screen has not yet been fully translated into Arabic. Do not treat localization as complete.
- **Avatar persistence:** uploads use the API server filesystem. Configure persistent storage or object storage before production use on an ephemeral host.
- **Frontend verification:** dependency installation could not complete in this workspace. All 106 TypeScript/TSX files passed syntax transpilation, but a full TypeScript type-check and Vite production build were not run.
- **Database verification:** the manual SQL script has not been run against your Supabase database. Review it first, especially the case-insensitive unique indexes; resolve existing duplicate usernames/emails before executing if necessary.
- **Integration tests:** 43 backend tests passed; 10 integration tests were skipped because no target PostgreSQL database was connected. Live API/database behavior is not certified by these tests.

This is a substantially updated working source tree, not a claim that every item above is production-certified. Run the SQL script and complete the frontend build and live integration checks before deployment.

## Added modules and database scripts

The backend now includes organization-scoped Tours APIs, branch-scoped warehouse/product/stock movement APIs, staff invitation and membership-role APIs, and persistent notifications. Global search also searches tours and finance records when the current user has the corresponding permissions.

Review and apply these scripts manually in a development/staging database:

- `apps/api/migrations/hotelix_notifications_staff.sql` — persistent notifications, staff invitations, RLS and reservation event trigger.
- `apps/api/migrations/hotelix_development_seed.sql` — idempotent sample dataset for exactly two organizations and three hotels per organization. It creates sample users with the development password `HotelixDemo!2026`. Never run this against production.

For persistent avatars, create a private Supabase Storage bucket (default `hotelix-avatars`) and configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_AVATAR_BUCKET` on the backend only. The service-role key must never be exposed in frontend variables. Local filesystem avatar storage is a development fallback only.

See `IMPLEMENTATION_STATUS.md` for the precise verification record and remaining deployment blockers.

## Run the API locally (PowerShell)

```powershell
cd "<project-root>\apps\api"
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000/docs` when `DEBUG=true`.
