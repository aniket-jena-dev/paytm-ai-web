# Customer engagement platform

Phase 1 foundation for an omnichannel customer engagement application. The business pages are placeholders and integrations are not connected.

## Local setup

Use Node.js and pnpm 10.11.0. Start a local PostgreSQL instance and create a database, then copy `.env.example` to `.env.local` and set `DATABASE_URL`, `BETTER_AUTH_URL`, and a unique random `BETTER_AUTH_SECRET` of at least 32 characters.

```powershell
pnpm install
Copy-Item .env.example .env.local
```

Edit `.env.local` before starting the app. Drizzle Kit reads the process environment, so supply the same database URL when applying the generated migration:

```powershell
$env:DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/paytm_ai'
pnpm exec drizzle-kit migrate
pnpm dev
```

Open http://localhost:3000. No migration is applied automatically.

## Current status

The schema, initial migration, email/password authentication wiring, organization plugin, and session-gated navigation are a foundation in progress. Database-backed authentication and organization flows have not been verified without a running PostgreSQL instance. Tenant authorization checks, comprehensive tenant-safe foreign keys and indexes, synthetic seed data, production error handling, dark mode, and automated authorization tests remain to be completed before this foundation is ready for use. Do not use real customer data yet.
