# Fresh PostgreSQL deployment in Mumbai

## Scope

Create a clean database in project `portfolio-projects-500804` in Cloud SQL region `asia-south1`. Keep the voice service and private recording bucket there and deploy the Next.js functions in Vercel `bom1`. The current local Supabase connection uses a Tokyo pooler. Measure deployment and database timings separately from WebRTC, model and synthesis times. This is a cutover plan. Provisioning creates ongoing charges.

No rows will be copied. Users must register again. Recreate the workspace, invite members, configure Meera from the checked-in prompt and publish a fresh revision. Existing sessions, links, leads, call records, object references, transcripts and campaigns will be unavailable in the new app. Leave Supabase and existing storage untouched during validation. Treat previously suppressed numbers as blocked until a reviewed suppression process is in place. Keep outbound calling disabled.

## Provision and rehearse

1. Select the monthly budget and availability target. Start with a small Enterprise PostgreSQL 17 instance for the pilot. Compare zonal and regional HA pricing before enabling production traffic. Enable automated backups, point-in-time recovery, deletion protection and storage alerts. Check restore to a separate instance.
2. Create an empty database named `pai`, a migration owner and a separate runtime user. Use the Cloud SQL Auth Proxy on loopback for migrations. Set a temporary shell-scoped `DATABASE_URL` pointing only at that proxy and database. Verify `current_database()`, `current_user` and an empty public schema first. Run `pnpm exec drizzle-kit migrate` and compare the migration journal with `drizzle/meta/_journal.json`. No Supabase dump, schema push or production seed.
3. Review row-level security before using the runtime role. Existing migrations enable RLS without app-role policies. Test a non-owner runtime identity with explicit policies for the required auth and tenant operations. A blanket grant on tables alone will not suffice. Keep server-side membership checks and transaction locks. Never grant superuser to a web function.
4. Implement a Cloud SQL Node connector in the server-only pool factory with a small per-instance pool and a connection budget across concurrent Vercel functions. Use the Vercel production project's exact OIDC issuer, audience and subject in Google Workload Identity Federation. Use a dedicated identity with Cloud SQL Client and, for IAM database authentication, Cloud SQL Instance User plus a corresponding database user. No downloaded service account keys or unrestricted authorized networks. Use the connector's public IP path unless dedicated private networking is available. Keep migrations independent of the runtime connector.
5. Test from an isolated environment against a disposable Mumbai instance, with its own restricted identity and callback URLs. Run the localhost-only smoke suites against disposable local PostgreSQL without relaxing their host checks. In the remote staging deployment verify registration, role changes, tenant boundaries, imports, dry runs, signed events and seeking a private recording. Compare cold and warm p50 and p95 for login, lead filters, call history and session creation under matching load. Check pool saturation, timeouts and error rates. Validate provider processing locations separately before making any data residency claims.

## Cutover and recovery

Pause invitations and stop new sessions. Wait for calls, artifacts and outstanding tasks to finish. Check there are no active jobs that depend on old IDs. Keep a rollback deployment and protected references to the previous environment. Point only the new production deployment at Cloud SQL, rotate auth signing material for the fresh environment and verify the deployment target before enabling writes. Use one deployment at a time. Recheck session handling, roles, the synthetic call flow and backups. Record downtime and results.

If validation fails, freeze writes, drain callbacks, restore the previous deployment with its original database and auth settings, and investigate. Writes made on the new database will remain there and require explicit reconciliation. Schedule retention review of the old data and orphaned recording objects independently. Decommissioning requires a separate decision.

## References

- [Cloud SQL locations](https://cloud.google.com/sql/docs/postgres/locations)
- [Cloud SQL Language Connectors](https://cloud.google.com/sql/docs/postgres/connect-connectors)
- [Vercel regions](https://vercel.com/docs/regions)
- [Vercel federation with Google Cloud](https://vercel.com/docs/oidc/gcp)
