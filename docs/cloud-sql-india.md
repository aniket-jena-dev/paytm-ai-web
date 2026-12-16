# Fresh PostgreSQL deployment in Mumbai

## Deployment

The production target is `portfolio-projects-500804:asia-south1:pai-mumbai`, database `pai`, with Vercel functions in `bom1`. The pilot uses a single-zone PostgreSQL 17 Enterprise instance, db-g1-small, 10 GB SSD with growth, backups, PITR and deletion protection. This incurs ongoing charges. Availability, restore drills, capacity under concurrent load and provider data residency need separate validation.

Production uses `PAI_CLOUD_SQL`, a server-only JSON object with `instance`, `database`, `audience` (the full Workload Identity Federation provider resource prefixed by //iam.googleapis.com/) and `serviceAccount`. Vercel production OIDC impersonates `pai-web-db` for IAM database login via the Cloud SQL connector. A configured connector fails closed. Local development and migration tooling use `DATABASE_URL` separately.

## Fresh start

Nine migrations were checked against the Drizzle journal. No Supabase data was copied. Register again, create a workspace, reinvite members and recreate agents. Old sessions, links, transcripts, suppression lists and recordings do not carry over. Keep real dispatch disabled pending review of historical opt-outs and live checks.

## Local access to Mumbai

The development server can override the proxy with `DATABASE_URL` in ignored `.env.development.local`. Run `pnpm check:local` to check which port the development files select. Environment variables inherited from the shell take precedence.

The separate limited login in `.env.local` connects to **live data** through port 5433. Production builds and tools that load only `.env.local` can still use this connection. Do not seed, run smoke scripts, or apply test migrations through the proxy. For authorized access to Mumbai, run this PowerShell command in a separate terminal.

```powershell
& "$env:LOCALAPPDATA\PAI\cloud-sql-proxy.exe" --address 127.0.0.1 --port 5433 --enable-builtin-metrics=false portfolio-projects-500804:asia-south1:pai-mumbai
```

Local authentication and voice callbacks use localhost. Local and hosted browser sessions are separate. The local voice service reads `server/.env.local` before the original `.env`. For access to private Cloud Storage, use Application Default Credentials with permissions to read and create recording objects.

## Future migrations

Use the migration admin through a Cloud SQL connector or authenticated loopback proxy. Verify the target with `current_database()` and `current_user`, rehearse changes on disposable PostgreSQL and compare the migration journal after applying reviewed migrations. Never point the seed scripts at production.

Review every new table's grants and policies. The non-owner IAM runtime has explicit operation grants and a role-specific RLS policy on application tables. These allow the server to access multiple workspaces. Server queries and transactions enforce tenant isolation. Do not give end users direct database access. The connection pool allows four connections per function instance. Monitor total connections as deployment concurrency grows.

## Cutover and recovery

Pause invitations and stop new sessions. Wait for calls, artifacts and outstanding tasks to finish. Check there are no active jobs that depend on old IDs. Keep a rollback deployment and protected references to the previous environment. Point only the new production deployment at Cloud SQL, rotate auth signing material for the fresh environment and verify the deployment target before enabling writes. Use one deployment at a time. Recheck session handling, roles, the synthetic call flow and backups. Record downtime and results.

If validation fails, freeze writes, drain callbacks, restore the previous deployment with its original database and auth settings, and investigate. Writes made on the new database will remain there and require explicit reconciliation. Schedule retention review of the old data and orphaned recording objects independently. Decommissioning requires a separate decision.

## References

- [Cloud SQL locations](https://cloud.google.com/sql/docs/postgres/locations)
- [Cloud SQL Language Connectors](https://cloud.google.com/sql/docs/postgres/connect-connectors)
- [Vercel regions](https://vercel.com/docs/regions)
- [Vercel federation with Google Cloud](https://vercel.com/docs/oidc/gcp)
