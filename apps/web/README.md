# Hotelix — Hotel Management System

Hotelix is a premium, multi-property hotel management application with a React, TypeScript and TanStack frontend backed by the existing FastAPI and PostgreSQL backend.

## Product direction

- Brand: Hotelix
- Premium hospitality interface with light and dark themes
- English and Arabic interface support with RTL layout
- Organization, branch and hotel-aware access
- Backend-enforced roles and permissions
- Cookie-based authentication with email OTP

## Frontend setup

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_API_BASE_URL` to the backend origin (do not append `/api/v1`).
3. Install dependencies using the repository's Bun lockfile or your team's chosen package manager.
4. Run `bun run dev` or `npm run dev`.

Mock data is disabled by default. To explicitly enable the UI demo mode, set `VITE_USE_MOCKS=true`. Demo mode is not an authenticated or persistent application environment.

## Backend

See `../api/README.md` for configuration, database setup, SQL scripts, testing and deployment.
