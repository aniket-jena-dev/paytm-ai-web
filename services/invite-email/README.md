# PAI invitation email worker

This worker deploys independently of the dashboard and voice service. An owner or admin creates a workspace invitation in Members, then chooses **Send email**. The dashboard queues an ID through Cloud Tasks. Cloud Tasks invokes the private worker with Google OIDC. The worker loads the recipient, role and one-time link from PAI, sends the branded HTML and plain-text email through Resend, and reports the provider result. A stable task name and Resend idempotency key protect retries.

The email link carries its token in the URL fragment. Opening or scanning the link leaves the invitation pending. A same-origin confirmation POST consumes it. New users provide their name and choose a password for future sign-ins. Existing verified users can sign in directly. An existing unverified profile requires its normal password sign-in first. Revocation, expiry and acceptance are checked against the invite while holding the workspace lock.

The worker stores no database credentials. Its token is only accepted by the invitation callback. Keep tracking disabled for the transactional sender so delivery does not rely on a tracking redirect.

## Troubleshooting

To diagnose production delivery, check dashboard logs for token exchange or CreateTask errors, then the private worker's POST status and provider rejection status. An anonymous browser GET on the Cloud Tasks collection calls ListTasks and returns 401. The dashboard uses authenticated CreateTask and needs only the enqueuer role. For a read-only queue check use an authorized operator account with `gcloud tasks list --queue=pai-workspace-invitations --location=asia-south1`. An empty queue can mean all tasks have already finished.

To test the deployed enqueuer, POST `{"action":"probe"}` to the dashboard's `/api/internal/invite-email` with the existing worker callback bearer credential. The server chooses a fresh random ID, with no recipient, role or invitation. HTTP 202 confirms task creation. Verify a matching 204 on the private worker. This check never tests Resend delivery.

## Test sender

Use `PAI <onboarding@resend.dev>` to test sending to the email address on the Resend account. Store a Resend sending key as a new version of `pai-invite-resend-api-key` in Secret Manager. Verify a domain before sending invitations to team members from an address on that domain.

## Separate deployment

For local testing against the deployed database, set `INVITE_EMAIL_LOCAL_ADC=enabled`, `INVITE_EMAIL_QUEUE` and `INVITE_EMAIL_WORKER_URL` in the ignored dashboard `.env.local`. Run Next in development with a localhost origin and Google Application Default Credentials authorized to enqueue on that queue. The worker resolves the delivery ID against the deployed database and generates a deployed link. This sends real email when you choose Send email. Leave this disabled for disposable databases. Local development needs neither the Resend key nor the production callback secret.

Apply the dashboard migration and deploy the dashboard before enabling email. The app continues to support manual invitation links before email is enabled.

1. Deploy this directory to a private Cloud Run service in the Cloud Tasks region. Use a dedicated runtime service account with access to the Resend key and the worker callback token only. Use `--no-allow-unauthenticated`.
2. Use a separate service account as the Cloud Tasks OIDC caller. Grant it Cloud Run Invoker on this worker only. Allow the Cloud Tasks service agent to use that identity as described in the Cloud Tasks HTTP target documentation.
3. Set a queue-level OIDC override using the dispatch account and the worker origin as audience. Pin the queue's URI to the worker host and `/internal/workspace-invitations`, with an `ALWAYS` override. Keep retries within 10 minutes. The worker accepts a delivery ID and ignores jobs for invitations that are expired, revoked, or already sent.
4. Federate the Vercel production project's OIDC identity with Google Cloud. Restrict the provider to the exact Vercel project, team, and production environment using the token's subject claim. PAI uses `@vercel/oidc` and `google-auth-library` to exchange that token for a short-lived Google access token. It sends this as a bearer token on the Cloud Tasks REST CreateTask request. The production principal needs two separate IAM bindings.
   - Grant `roles/cloudtasks.enqueuer` on the invitation queue only.
   - With the queue's OIDC override, CreateTask also checks `iam.serviceAccounts.actAs`. Grant `roles/iam.serviceAccountUser` on the dedicated dispatch account only, scoped to the same production principal. A project-wide grant would allow attaching unrelated service accounts. Keep worker runtime and database identities separate.
   - If CreateTask returns 403 with `iam.serviceAccounts.actAs`, verify the second binding and the queue's configured OIDC account. A successful operator CLI task does not verify Vercel's permissions.
5. Set the dashboard and worker variables below. Verify authenticated GET `/internal/health` returns 204 and anonymous requests are denied, resume the queue, then queue one synthetic invitation to the Resend account address.

| Runtime | Variable | Value |
| --- | --- | --- |
| PAI | `INVITE_EMAIL_QUEUE` | `projects/PROJECT_ID/locations/REGION/queues/pai-workspace-invitations` |
| PAI | `INVITE_EMAIL_WORKER_URL` | Private worker HTTPS origin, with no path or trailing slash |
| PAI | `INVITE_EMAIL_GCP_AUDIENCE` | `//iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER` |
| PAI and worker | `INVITE_EMAIL_CALLBACK_TOKEN` | Same dedicated random secret of at least 32 characters |
| Worker | `PAI_ORIGIN` | Dashboard HTTPS origin |
| Worker | `RESEND_API_KEY` | Secret Manager reference to the sending key |
| Worker | `INVITE_EMAIL_FROM` | Resend-verified sender or the test sender above |

The worker Dockerfile can be deployed from the dashboard repository root with `gcloud run deploy pai-invite-email --source services/invite-email`, using the private worker's service account and the environment and secret mappings above. Deploying the dashboard does not deploy this image.

For local smoke tests, set the same random 64-character lowercase hex `PAI_FIXTURE_TOKEN` on both processes. Use a loopback PostgreSQL database called `qa`, `pai_qa` or `pai_test` on an explicit port above 9999. Leave this token unset in production.

Run `node --test services/invite-email/server.test.mjs` for worker tests. To verify redemption, run the dashboard locally with a disposable migrated PostgreSQL database and run `node scripts/invite-email-smoke.mjs` with the same `DATABASE_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, and `INVITE_EMAIL_CALLBACK_TOKEN`. These tests use synthetic recipients and send no emails.
