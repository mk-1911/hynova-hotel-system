# Hotelix verification record — 2026-11-29

This file records what was actually run in this pass, what it proved, and what remains unverified.
It replaces guesswork: anything not listed as verified below has not been checked.

## Environment used

- Node 22 with Bun 1.3 for frontend dependency installation (`bun install`, using the committed `bun.lock`).
- Python 3.12 virtual environment in `apps/api/.venv` created from `requirements.txt`.
- No PostgreSQL server and no Supabase connection were available. The archive contains only incremental SQL scripts, not the base `hotel` schema, so no database could be created or migrated here.

## Checks that passed

| Check | Command | Result |
| --- | --- | --- |
| Frontend type-check (strict) | `npx tsc --noEmit -p tsconfig.json` | 0 errors (was 31 errors before this pass) |
| Frontend production build | `npm run build` | Success, Nitro server + client output generated |
| Frontend unit tests | `npm test` | 9 tests passed across 3 files |
| Backend unit tests | `python -m pytest` | 43 passed, 10 skipped |
| Backend app import + OpenAPI | `python -c "from app.main import app; app.openapi()"` | App imports, 88 API paths generated |
| Frontend → backend route parity | static comparison of every `http()` path in `src/services/api.ts` against the generated OpenAPI paths | Every frontend call maps to an existing backend route |
| Arabic copy coverage | static scan of route/component string literals against the Arabic dictionary | No untranslated English UI literal remains outside prefix-handled dynamic strings |

## Backend tests skipped on purpose

`apps/api/tests/conftest.py` skips database fixtures because no dedicated test database is configured:

```
pytest.skip("Database integration tests are disabled: no dedicated test database is configured.")
```

The 10 skipped tests are the session and auth integration suites. They have not been run against a real database in this pass.

## Lint status

`npx eslint .` after `npx prettier --write .`:

- 72 errors: `@typescript-eslint/no-explicit-any`. 65 are in `src/services/api.ts` and the rest in older mapping sites (`warehouse-panel.tsx`, `new-reservation-dialog.tsx`, `staff-invitations.tsx`), where untyped backend payloads are mapped to typed view models. `manage-dialogs.tsx` and the new test file are lint-clean.
- 10 warnings: `react-refresh/only-export-components` in shadcn/ui component files that export style variants alongside the component.

Formatting is clean. The remaining `any` usage is pre-existing technical debt, not introduced by this pass; typing those payloads properly requires converting roughly sixty mapping sites and was not done here.

## Fixed in this pass

- 31 TypeScript errors under `strict` + `exactOptionalPropertyTypes`, including duplicate keys in `src/lib/arabic-ui.tsx`, `import.meta.env` index access, and `string | null` avatar sources.
- `tourService.updateDeparture` was missing although the Tours page called it; the call would have thrown at runtime. Added, matching `PATCH /api/v1/tours/departures/{departure_id}`.
- Optional payload fields in the service layer now accept explicit `undefined` so `exactOptionalPropertyTypes` is satisfied without changing what is sent on the wire.
- Session expiry: a `401` from any authenticated request now emits a session-expired event, the session provider clears the user, and the app layout redirects to `/login`. Authentication endpoints are excluded so a wrong password does not look like an expiry.

## Added in this pass

- **Finance invoices and payments.** `InvoicesPanel` lists invoices from `GET /api/v1/hotels/{hotel_id}/finance/invoices`, creates invoices through `POST /finance/invoices` (guest, dates, currency, multiple line items, tax rate) and records payments through `POST /finance/invoices/{invoice_id}/payments`. Totals and balances come from the backend; the UI only previews an estimated total before submit.
- **Inventory suppliers.** `SuppliersPanel` lists `GET /inventory/suppliers` and creates suppliers through `POST /inventory/suppliers`, gated on `inventory.manage`.
- **Reports.** Date range (`date_from` / `date_to`) now drives the overview, occupancy and reservation figures. Added "Top guests by spend" (`GET /reports/guests`) and "Inventory valuation" (`GET /reports/inventory`) sections, plus CSV export for occupancy and guest activity.
- **Arabic coverage.** The dictionary grew from 302 to roughly 530 entries covering the new panels, every page description, dialog copy, validation message, toast and empty state in the route modules.
- **Deployment proxy.** `apps/web/vercel.json` rewrites `/api/:path*` to the backend origin so the browser keeps same-origin cookie auth.
- **Guest and inventory editing.** Guests can be edited (name, email, phone, nationality) through `PATCH /customers/{id}` gated on `guests.update`; inventory items can be edited (name, SKU, unit, minimum quantity, unit cost, location) through `PATCH /inventory/items/{id}` gated on `inventory.manage`. Quantities stay movement-driven.
- **Reservation actions.** The Reservations table now exposes confirm, check-in, check-out, cancel and no-show, each calling its guarded backend endpoint and gated on `reservations.update`, `reservations.cancel`, `reservations.check_in` or `reservations.check_out`. Cancel and no-show require an inline confirmation. `no_show` is now a first-class status instead of being displayed as cancelled.

## Not verified

- **Browser visual QA.** No desktop, tablet, mobile, RTL or dark-mode rendering was inspected in a browser. Layout, chart, dropdown and modal positioning in Arabic is untested by eye.
- **Live database.** Migrations, RLS policies, the seed script and every SQL query were not executed. The scripts assume an existing `hotel` schema that this archive does not contain.
- **Real API behaviour.** No request was made to a running backend: login, OTP, reservations, invoices, payments, suppliers, notifications and search are unexercised against real data.
- **Email delivery.** Brevo OTP and staff invitation email was not sent or received.
- **Avatar storage.** The Supabase Storage adapter was not exercised; without configuration it falls back to the API server filesystem.
- **Deployment.** Nothing was deployed. The Vercel rewrite target (`https://hynova-hotel-system.ethiodeploy.app`) is taken from the brief and must be confirmed against the current backend host.
- **Backend error copy in Arabic.** Messages returned by FastAPI (validation, conflict, permission) are English and are displayed as returned. The Arabic dictionary covers frontend copy only.


## Final pass — 2026-11-29

Commands run in `apps/web` after the last edit:

- `npx tsc --noEmit -p tsconfig.json` — 0 errors under `strict` + `exactOptionalPropertyTypes`.
- `npx vitest run` — 4 files, 15 tests passed. The new `src/test/manage-dialogs.test.tsx` mounts the four management flows against mocked services and asserts the request payloads, the permission gating and the delete confirmation.
- `npm run build` — production build succeeded (nitro output, worker name `hotelix-hotel-management`).
- Arabic coverage scan over `src/routes` and `src/components/app` — no untranslated UI copy left except a sample email placeholder and TypeScript identifiers caught by the scanner.

Backend: `pytest -q` in `apps/api` — 43 passed, 10 skipped (unchanged; no backend file was modified in this pass).

Added in this pass, all calling existing routes with the same permission codes the backend enforces:

| UI | Endpoint | Permission |
| --- | --- | --- |
| Reservation dates dialog | `PATCH /api/v1/reservations/{id}?hotel_id=` | `reservations.update` |
| Room type edit | `PATCH /api/v1/room-types/{id}?hotel_id=` | `rooms.manage` |
| Room type deactivate | `DELETE /api/v1/room-types/{id}?hotel_id=` | `rooms.manage` |
| Transaction edit | `PATCH /hotels/{hotel_id}/finance/transactions/{id}` | `accounting.manage` |
| Transaction delete | `DELETE /hotels/{hotel_id}/finance/transactions/{id}` | `accounting.manage` |
| Finance categories list/create | `GET`/`POST /hotels/{hotel_id}/finance/categories` | `accounting.view` / `accounting.manage` |
| Inventory categories list/create | `GET`/`POST /hotels/{hotel_id}/inventory/categories` | `inventory.view` / `inventory.manage` |

Not verified: none of these requests was sent to a running backend, so the request/response shapes are matched against the route signatures and Pydantic models in `apps/api` rather than observed traffic. Browser QA was not performed.
