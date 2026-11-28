# Hotelix API

FastAPI backend for Hotelix. The API uses PostgreSQL, SQLAlchemy, signed tenant context, row-level security, Argon2id password hashing, email OTP and secure HTTP-only session cookies.

## Configuration

Copy `.env.example` to `.env` and configure PostgreSQL, the database schema, independent authentication secrets, the tenant-context secret, CORS origins and Brevo email delivery. Never commit `.env` or share its contents.

## Run locally

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
uvicorn app.main:app --reload
```

Interactive API documentation is available at `/docs` only when `DEBUG=true`.

## Database scripts

Review and execute SQL scripts in `migrations/` as the database owner. They are manual PostgreSQL scripts; this project does not require Alembic. Confirm the schema name and application database role before running them.

## Tests

```powershell
$env:DATABASE_URL="postgresql+psycopg://..."
$env:DB_SCHEMA="hotel"
$env:AUTH_IDENTIFIER_HASH_KEY="<random-secret-at-least-32-characters>"
$env:AUTH_OTP_HASH_KEY="<different-random-secret-at-least-32-characters>"
$env:TENANT_CONTEXT_SECRET="<64-hex-characters>"
pytest -q
```

Use a dedicated test database. Never run integration tests against production data.
