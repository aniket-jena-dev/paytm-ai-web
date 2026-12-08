# PAI (Paytm AI)

An organization workspace for the Paytm Build for India AI Hackathon. The overview reads lead, campaign, call, and conversion records from PostgreSQL.

## Local setup

Use Node.js 22.18+ and pnpm 10.11.0. Start PostgreSQL and create a database. Copy `.env.example` to `.env.local` and configure `DATABASE_URL`, `BETTER_AUTH_URL`, and a random `BETTER_AUTH_SECRET` of at least 32 characters.

```powershell
pnpm install
Copy-Item .env.example .env.local
```

After configuring the environment, apply the migrations and start the app:

```powershell
$env:DATABASE_URL = node --env-file=.env.local -p 'process.env.DATABASE_URL'
pnpm exec drizzle-kit migrate
pnpm dev
```

Open http://localhost:3000. Register, then create a workspace through the top bar. Migrations are applied only when you run the command.

## Sample journey

Create an empty workspace with a name beginning with “Demo ”. Find its slug in the `organization` table, then run:

```powershell
node --env-file=.env.local --import tsx scripts/seed.ts demo-your-workspace-slug
```

The seed adds five labeled sample leads and a simulated Demat onboarding conversion. It can be rerun safely in the same workspace. The verified conversion rate excludes simulated conversions.

## Checks

Run `pnpm lint`, `pnpm exec tsc --noEmit`, and `pnpm build`. To exercise authentication, workspace switching, the seed, and database tenant constraints, run `node scripts/smoke.mjs` with `BETTER_AUTH_URL` and `DATABASE_URL` pointing to a running local app and a disposable migrated database. The smoke test creates sample accounts and workspaces.

Leads can be browsed and opened within the active workspace. Lead mutations, campaigns, agents, the inbox, calls, and workflows still need their operational screens. External providers are disconnected.
