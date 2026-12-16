# PAI local review, 16 December 2026

The web review starts at `1fb7c85` on `review/reliability-20261216`. The voice review starts at `bdfdcb0` on `review/reliability-20261214`. The app and service still use version 1 of the voice contract. The local production build excluded the separate, uncommitted Settings form changes.

## What to check

| Area | Review scenario | Expected result |
| --- | --- | --- |
| Sessions | Open Leads and Campaigns in separate tabs, change workspace, then sign out | Both tabs return to Overview for the selected workspace and both go to login on sign-out |
| Overview | Inspect a lead with two verified events, samples and a future-dated lead | One verified lead, samples excluded from the rate, future events excluded, dry runs shown separately from active campaigns |
| Imports | Review repeated phone numbers, ambiguous contacts and a worksheet with repeated long text | Duplicates are explained, conflicting contacts stay out of the ready set, oversized expanded worksheet or preview data is rejected |
| Leads | Filter by source, readiness and an older import | Counts reflect the filtered rows and the selected batch stays available. Read-only viewers only need the assigned owner's details |
| Campaigns | Submit the same draft twice, pause and resume, then retry a simulated result | An identical request returns the existing record. Changing the draft or outcome under the same identity returns a conflict. A pause blocks further batches |
| Agents | Save during navigation, return, edit again, test and leave during connection | The editor retains the saved identity. The microphone stops, and Test becomes usable when returning. If audio storage is unavailable the default falls back to transcript only |
| Recordings | Change between two share links in the same tab. Retry an out-of-order transcript part with a corrected count | Old audio is released. The invalid part gets a conflict without consuming its event ID. A corrected retry completes the transcript |

## Performance and cost

Measurements below are buffer accesses from individual PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` runs. The disposable cluster had 40,000 synthetic leads, 40,000 preview rows, 40,000 simulation calls across 20 campaigns and 10,000 synthetic accounts, sessions and verification rows. The same data was analyzed before and after migration 0010. Buffer counts include hits and reads for the execution plan, excluding planning.

| Scoped query | Before | After | Index |
| --- | ---: | ---: | --- |
| First 51 pending recipients ordered by ID | 227 | 3 | preview_pending_idx |
| Simulation lead IDs for one campaign | 656 | 21 | calls_simulation_idx |
| Account by user | 164 | 3 | account_user_idx |
| Session by user and active workspace | 182 | 3 | session_user_workspace_idx |
| Verification by identifier | 104 | 3 | verification_identifier_idx |

The batch benchmark requested 51 IDs. The application currently fetches 26 to process up to 25 recipients. The two partial indexes only cover pending recipients and phone simulations. All five indexes require storage and maintenance on writes. Production latency, capacity and billing changes remain unmeasured.

Overview now issues three data queries instead of five after authorization. An unfiltered lead directory combines facets and counts. Each dry-run batch updates its recipient results in one SQL statement. Import normalization runs outside the workspace lock while duplicate checks remain inside. The dashboard bounds call refresh, avoids redundant legacy audio downloads and skips sending stored transcripts back through late webhook updates. The voice service frees raw recording buffers before upload, drops completed session secrets and prompts, and drains late callbacks during shutdown. Recovery still depends on storage availability and the shutdown deadline.

## Local configuration

Run `pnpm check:local` from web. It checks files and cross-service settings without printing values or calling providers. Keep all three local environment files out of Git, builds and support attachments.

- Web uses `.env.local`. The limited local database login connects to the **live Mumbai database** over the proxy described in [Cloud SQL local access](cloud-sql-india.md#local-access-to-mumbai). Local writes affect deployed data. The development login origin and voice service URL stay on loopback. The public share origin points to the deployed site.
- Voice uses `../services/voice-agent-service/server/.env.local`. The local origins must agree with web. The local service still needs Google Application Default Credentials for private storage. Real provider use may incur costs.
- The invitation worker uses `services/invite-email/.env.local` when explicitly loaded. It contains a real sender, Resend key and deployed callback origin. Keep it private. The deployed worker is authenticated by Cloud Run. Use the mocked worker tests for local QA. Sending an invitation from the ordinary dashboard can queue a real email.

Vercel masked six production settings. The three shared voice and invitation credentials were matched using the deployed Secret Manager versions. The protected auth secret could not be compared. The existing local auth secret and limited proxy URL remain in place. The production-only Cloud SQL identity configuration and temporary Vercel OIDC token are excluded from local overrides.

## Verification and release order

1. Compare each review branch to its own local main with `git diff --stat main...HEAD`. Check `git status --short` separately before including any additional edits.
2. Run `pnpm check`, then `pnpm build` from web. The checks include lint, type checking, web and worker tests and Drizzle journal validation. The voice service has its own offline tests under `server`.
3. Run data-writing tests only with a disposable app and database. The [fixture guard](../scripts/fixture.mjs) requires matching random fixture credentials and a high-port loopback test database. Use synthetic auth, voice and callback secrets, an unused local voice port, a reserved HTTPS share origin such as `https://review.example.test`, and disabled external integrations. Run `node scripts/smoke.mjs`, `node scripts/invite-email-smoke.mjs`, `node scripts/contact-campaign-smoke.mjs` and `node scripts/voice-smoke.mjs` individually. Allow the test server's sign-up rate window to reset between runs. The last two suites each start a local voice simulator on the same port.
4. After manual approval, confirm the target database, migration journal through 0009 and backup readiness. Review [0010](../drizzle/0010_review_query_indexes.sql). It only creates indexes. Standard index builds can block writes, so use a low-traffic window and the migration identity. No migration runs as part of the web build. Verify the journal and index validity before deploying application changes.
5. Fast-forward each reviewed branch onto its corresponding main if still current. If main advanced, integrate and rerun checks first. Publish only the reviewed commits through the existing Git deployments. Monitor errors, pool waits, voice shutdowns and recording delivery. The worker source has no runtime change. Previous dashboard and voice builds remain compatible with the added indexes.

## Follow-up measurements

Collect query latency percentiles and index usage under real traffic before changing pool sizes or removing indexes. Measure bytes served per recording, Cloud Run instance time and surface-specific error rates before changing storage retention, concurrency or model defaults. Live carrier calls, provider billing, real invitation delivery and production migrations were outside this local review.
