# PAI (Paytm AI)

An organization workspace for the Paytm Build for India AI Hackathon. The overview reads lead, campaign, call, and conversion records from PostgreSQL.

[One-page proposal](https://paytm-ai-web.vercel.app/pai-pitch.html) · [Download PDF](public/pai-pitch.pdf) · [Dashboard](https://paytm-ai-web.vercel.app/) · [Voice service source](https://github.com/aniket-jena-dev/paytm-ai-voice-agent-service)

The proposal focuses on first-time investors. The working prototype demonstrates an English and Hinglish browser conversation and a separate campaign rehearsal. Follow the [demo steps](docs/pitch-readiness.md) with synthetic contacts. The dashboard requires sign-in and a workspace. No real investment order or campaign call is placed during a rehearsal.

## Workspace controls

In Settings, owners can limit member imports, lead edits and notes, campaign management, and access to recordings and transcripts independently. Members retain the ability to record opt-outs. Owners can set a lifetime of 12, 24, 48 or 72 hours for new invitations. Turning off public recording links revokes existing links for that workspace. Sign-in and private playback permissions remain separate.

Settings use the `paiPolicy` key in Better Auth organization metadata. Workspaces without this key keep the existing role grants, 48-hour invitation lifetime and one-hour public recording links. Concurrent edits are checked under the workspace lock.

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

Run `pnpm lint`, `pnpm exec tsc --noEmit`, and `pnpm build`. To exercise authentication, workspace switching, the seed, and database tenant constraints, run `node scripts/smoke.mjs` with `BETTER_AUTH_URL` and `DATABASE_URL` pointing to a running local app and a disposable migrated database. The smoke test creates sample accounts and workspaces. Run `node scripts/contact-campaign-smoke.mjs` with the same local configuration to check the import-to-campaign journey.

## Pitch workflow

Follow the [pitch rehearsal and production checklist](docs/pitch-readiness.md) for the synthetic demo and release gates.

1. In **Settings**, manage the workspace and team. Owners and admins can issue 48-hour invitation links to share with the intended recipient. Members can import contacts and create campaign drafts. Viewers can browse workspace records.
2. In **Leads → Import contacts**, upload a UTF-8 CSV or `.xlsx` workbook (2 MB, 1,000 rows), choose a worksheet and default country, and map the contact fields. Choose **Voice campaign audience** for mandatory name and phone, or **General lead list** for email-only records. Keep or exclude extra columns before saving them as lead profile fields. Review normalized phone numbers and email addresses, skipped duplicates, and held rows before confirming. Correct held rows in the source file and upload it again. PAI retains import receipts and lead provenance without storing the original workbook. Enrichment is deterministic and does not send contact data to an external AI provider.
3. Publish a saved revision in **AI Agents**, then create a draft in **Campaigns** that uses that revision. The audience preview checks phone format and workspace Do Not Call status. Record requests to stop outbound calls in the lead profile. Do Not Call applies to the number across the workspace. From **Leads**, apply search, stage, source, product, import batch or voice eligibility filters, then choose **Create campaign with N leads** to reuse those matching leads.
4. Set the start and end in IST on the campaign. **Start dry run** saves the matching lead IDs. **Check next** checks up to 25 contacts against current eligibility within the time window. Pause and resume retain the saved audience and checked rows across reloads. The lead profile shows its result. A running dry run advances when an operator checks a batch.

Use synthetic contact data for pitch demos. Live telephony is disabled. Before promotional dialing, validate the recipient’s applicable calling preferences or registered consent with the telecom provider and apply the workspace Do Not Call list. Campaign rehearsals are stored separately from calls and active production campaigns. Migration `0003_workspace_contact_imports_campaigns` adds import receipts and campaign audience configuration. Migration `0004_protect_workspace_tables` enables PostgreSQL row-level security on PAI tables. The Next.js database connection uses the table-owner role and authorizes workspace operations on the server. Public API roles have no row policies.

## Voice integration

Configure the optional voice variables in `.env.local` and implement the [voice service v1 contract](docs/voice-service-v1.md) in your Pipecat service. Apply the additive migration to a disposable local database first.

For a control-plane smoke test, run PAI with `VOICE_SERVICE_URL=http://127.0.0.1:3045` and distinct `VOICE_SERVICE_TOKEN` and `VOICE_WEBHOOK_SECRET` values of at least 32 characters. Run `node scripts/voice-smoke.mjs` with the same voice variables, `BETTER_AUTH_URL`, and local `DATABASE_URL`. The test starts its own fake service and validates provisioning and callbacks without audio.

## Agent prompt files

In **AI Agents → New agent**, choose **Start a Meera draft** for the Paytm gold, silver and mutual fund rehearsal. Select **Indian English and Hindi** with a bilingual voice, save the draft and choose a synthetic interest under **Browser voice test**. PAI fills the language and product interest automatically. The other three fields hold editable sample context. No offer, transfer or callback is authorized by a sample value.

Existing drafts retain their prompt. To try [Meera v7](public/prompts/meera-paytm-investments.md) in one, upload the file and save the draft. Try asking “SIP क्या है?” and interrupting with “Wait, can I lose money?” Listen for a direct English answer without a second introduction.

Before changing product claims, check [Paytm Gold terms](https://paytm.com/company/terms-and-conditions), [Paytm’s silver guide](https://paytm.com/blog/investment/how-to-buy-digital-silver-on-paytm-2026/), [Paytm Money’s investment options](https://passcode.paytmmoney.com/care/investment-options), [stopping a SIP](https://www.paytmmoney.com/blog/stopping-sip-midway-what-happens/), [SEBI’s digital gold caution](https://www.sebi.gov.in/media-and-notifications/press-releases/nov-2025/caution-to-public-regarding-dealing-in-digital-gold-_97676.html) and [Riskometer guidance](https://investor.sebi.gov.in/riskometer.html). The rehearsal uses India’s [emergency number](https://www.mha.gov.in/emergency-response-support-system-erss) and [financial fraud helpline](https://police.py.gov.in/Puducherry_Police_Citizen_Tips.php).

In **AI Agents**, choose a UTF-8 `.txt` or Markdown file, review or copy the imported system prompt, and save the draft. The file can be up to 1 MiB, and another upload replaces it. The voice service uses the saved prompt snapshot. With `GCS_AGENT_PROMPTS_BUCKET` set, PAI also archives saved prompt text in the private Cloud Storage bucket using Application Default Credentials. This is a server-side upload with workspace-scoped immutable object names. Keep the bucket private and give the runtime identity `storage.objects.create` permission on that bucket. Local prompt import also works without a bucket.

## Vercel deployment

Import the frontend GitHub repository as a Next.js project with `main` as the production branch. In Vercel's **Production** environment, set `DATABASE_URL` to the migrated production PostgreSQL database, use a fresh server-only `BETTER_AUTH_SECRET`, and set `BETTER_AUTH_URL` to the canonical HTTPS production origin.

Enable voice after the Cloud Run relay is configured. Set `VOICE_SERVICE_URL` to the voice service origin and set `VOICE_SERVICE_TOKEN` and `VOICE_WEBHOOK_SECRET` to their matching production Secret Manager values. The voice service's `PAI_ORIGIN` must equal `BETTER_AUTH_URL`. Set `GCS_AGENT_PROMPTS_BUCKET` only when the Vercel runtime has a Google identity with permission to write to that bucket.
