# Workspace notifications

The dashboard bell shows the 30 latest alerts in your active workspace. New events create a separate inbox entry for each current member. You can open an item, mark it as read, or mark all alerts as read. Read state follows your account. Removing a member clears that member’s inbox.

The inbox works without browser permission or VAPID credentials. It refreshes when opened, on a new browser push, when a tab becomes visible and once per minute in visible tabs. Opening a browser alert marks its inbox entry as read. Reading it in PAI dismisses a matching system notification where the browser supports that operation.

Open **Settings → Browser notifications** and choose which events to receive. Click **Enable notifications**, allow the browser prompt, then use **Send test**. **Turn off** affects this workspace and session. Other devices and workspaces retain their preferences. Signing out removes the session subscription.

| Category | When PAI sends an alert | Opens |
| --- | --- | --- |
| Call results | A browser test or IVR test reaches a recorded terminal state, or a new simulation result is saved | Call details |
| Campaign dry runs | A run starts, pauses, resumes or finishes | Campaign details |
| Contact imports | A new import is confirmed and committed | Leads filtered by import batch |

Messages contain a generic result and an internal destination. They omit contact details, campaign names, transcripts and media links. The destination requires workspace access. The active workspace, session expiry, membership, deployment public key and selected categories are checked when dispatching. Already accepted alerts may still arrive after signing out.

## Local development

For `pnpm dev`, keep the on-device database URL and a dedicated development VAPID pair together in ignored `.env.development.local`. Check the selected port and key pair with `pnpm check:local`. Refresh the page and sign in to a local workspace after changing databases. Each browser origin needs its own opt-in, including localhost and the hosted dashboard.

## Enable in a reviewed environment

1. Verify the target database and migration journal. The localhost proxy on port 5433 connects to live data. Rehearse on disposable PostgreSQL first. Review all pending migrations, including [0011](../drizzle/0011_workspace_push.sql) for browser subscriptions and [0012](../drizzle/0012_notification_inbox_and_agent_idle_timeout.sql) for inbox entries. Use `pnpm exec drizzle-kit migrate` with the migration identity after approval.
2. Both tables have row-level security enabled. Follow the [Cloud SQL runtime policy](cloud-sql-india.md#future-migrations) for each dashboard server login. Grant select, insert and update on `public.notifications` and `public.push_subscriptions`, plus delete on `public.push_subscriptions`. Add role-specific RLS policies matching existing application tables. Verify access as the runtime login. Keep subscription endpoints and authentication keys private.
3. Generate a stable, distinct key pair per environment with `pnpm exec web-push generate-vapid-keys` in a private terminal. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a monitored mailto address or HTTPS contact URL) in the server environment. Store local values only in ignored `.env.local`. Never reuse production keys on localhost. Restart the app. Missing or mismatched keys disable push.
4. On HTTPS or localhost, enable notifications and send a test. Check the operating system notification settings if the provider accepts it but no banner appears. Verify a synthetic import opens the matching batch, a dry run does not alert on every progress update, and replaying the same call event does not send a second result. Confirm a second workspace gets no alert. When rotating keys, clear the old site subscription in the browser and opt in again.

Delivery runs after the response with eight concurrent sends per request, a five-second provider timeout and a five-minute message lifetime. Expired endpoints are removed on HTTP 404 or 410. Delivery is best effort with no persistent retry queue. The dashboard remains the source of record if a provider or server is unavailable.
