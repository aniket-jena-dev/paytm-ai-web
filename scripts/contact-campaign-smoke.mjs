import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { verifyFixture } from "./fixture.mjs";
import { startVoiceFixture } from "./voice-fixture.mjs";

const base = new URL(process.env.BETTER_AUTH_URL);
const database = new URL(process.env.DATABASE_URL);
await verifyFixture(base);
assert([base.hostname, database.hostname].every((host) => ["localhost", "127.0.0.1"].includes(host)),
  "Use a disposable local dashboard and database.");
const db = new pg.Client({ connectionString: database.href });

function session() {
  const cookies = new Map();
  return async (path, input, method = "POST") => {
    const headers = { origin: base.origin, cookie: [...cookies].map(([key, value]) => key + "=" + value).join("; ") };
    const body = input instanceof FormData ? input : input === undefined ? undefined : JSON.stringify(input);
    if (typeof body === "string") headers["content-type"] = "application/json";
    const response = await fetch(new URL(path, base), { method, headers, body, redirect: "manual" });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0];
      cookies.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
    }
    return response;
  };
}

async function json(response, status = 200) {
  assert.equal(response.status, status, await response.clone().text());
  return response.json();
}

const owner = session();
const other = session();
const viewer = session();
const fixture = randomUUID().slice(0, 10);
const signup = async (request, prefix) => json(await request("/api/auth/sign-up/email", {
  name: "Import Fixture", email: prefix + fixture + "@example.test", password: randomUUID(),
}));
const createWorkspace = async (request, prefix) => json(await request("/api/auth/organization/create", {
  name: prefix + " " + fixture, slug: prefix + "-" + fixture,
}));
const path = "/api/leads/import";
const csv = [
  "Name,phone_number,Email,Product,City",
  "Riya Synthetic,9876543210,RIYA@example.test,Demat,Pune",
  "Riya Synthetic,+919876543210,riya@example.test,Demat",
  "Kiran Synthetic,not-a-number,kiran@example.test,Demat",
  "Mina Synthetic,+919812345678,mina@example.test,Demat",
].join("\n");
const mapping = { name: 0, phone: 1, email: 2, productInterest: 3 };
function upload(action, token) {
  const data = new FormData();
  data.append("file", new File([csv], "synthetic.csv", { type: "text/csv" }));
  data.append("action", action);
  if (action === "preview") data.append("options", JSON.stringify({ sheet: 1, country: "IN", mode: "voice", mapping }));
  if (token) data.append("token", token);
  return data;
}

const stopVoiceFixture = await startVoiceFixture();
try {
  await db.connect();
  await signup(owner, "first-");
  await signup(other, "other-");
  const reader = await signup(viewer, "viewer-");
  const workspace = await createWorkspace(owner, "import");
  const secondWorkspace = await createWorkspace(other, "other");
  await db.query("insert into member (organization_id, user_id, role) values ($1, $2, 'viewer')",
    [workspace.id, reader.user.id]);
  await json(await viewer("/api/auth/organization/set-active", { organizationId: workspace.id }));

  const inspected = await json(await owner(path, upload("inspect")));
  assert.deepEqual(inspected.headers, ["Name", "phone_number", "Email", "Product", "City"]);
  const preview = await json(await owner(path, upload("preview")));
  assert.deepEqual(preview.summary, { ready: 2, duplicate: 1, review: 1 });
  assert.equal((await other(path, upload("confirm", preview.token))).status, 409);
  assert.equal((await viewer(path, upload("preview"))).status, 403);

  const confirmations = await Promise.all([
    owner(path, upload("confirm", preview.token)),
    owner(path, upload("confirm", preview.token)),
  ]);
  const receipts = await Promise.all(confirmations.map((response) => json(response)));
  assert.equal(receipts[0].batchId, receipts[1].batchId);
  assert.equal(receipts[0].imported, 2);
  const repeated = await json(await owner(path, upload("preview")));
  assert.deepEqual(repeated.summary, { ready: 0, duplicate: 3, review: 1 });

  const { rows: contacts } = await db.query(
    "select id, first_name, phone, email, metadata from leads where organization_id = $1 order by first_name",
    [workspace.id],
  );
  assert.equal(contacts.length, 2);
  const riya = contacts.find(({ first_name }) => first_name === "Riya");
  assert.equal(riya.phone, "+919876543210");
  assert.equal(riya.email, "riya@example.test");
  assert.equal(riya.metadata.contactImport.batchId, receipts[0].batchId);
  assert.deepEqual(riya.metadata.customFields, { City: "Pune" });
  const html = async (client, path) => (await client(path, undefined, "GET")).text();
  const filtered = await html(owner, "/leads?batch=" + receipts[0].batchId + "&q=Riya&stage=new");
  assert(filtered.includes("Riya Synthetic") && !filtered.includes("Mina Synthetic"));
  for (const search of ["RIYA   Synthetic", "riya@EXAMPLE", "+91 (98765) 432-10"]) {
    const results = await html(owner, "/leads?q=" + encodeURIComponent(search));
    assert(results.includes("Riya Synthetic") && !results.includes("Mina Synthetic"));
  }
  assert((await html(owner, "/leads?q=%25_")).includes("No matching leads"));
  assert(!(await html(other, "/leads?q=Riya")).includes("Riya Synthetic"));
  assert(filtered.replaceAll("<!-- -->", "").includes("Create campaign with 1 lead"),
    "The campaign action must show the filtered audience count");
  assert((await html(owner, "/leads/" + riya.id)).includes("Pune"));
  assert(!(await html(other, "/leads/" + riya.id)).includes("Pune"));

  const { id: agentId, draftVersion } = await json(await owner("/api/voice/agents", { operation: "create", requestId: randomUUID(), config: {
    name: "Campaign fixture", systemPrompt: "Answer questions about the simulation.", language: "en-IN",
    stt: { provider: "deepgram", model: "test-model" },
    llm: { provider: "gemini", model: "test-model" },
    tts: { provider: "cartesia", voice: "default" },
  } }));
  await json(await owner("/api/voice/agents", { operation: "publish", agentId, draftVersion }));
  const { rows: [revision] } = await db.query(
    "select id from agent_revisions where organization_id = $1 and agent_id = $2", [workspace.id, agentId],
  );
  const campaign = { requestId: randomUUID(), name: "Pitch draft", product: "demat", restrictToImports: true, agentRevisionId: revision.id };
  assert.equal((await other("/api/campaigns", campaign)).status, 404);
  assert.equal((await viewer("/api/campaigns", campaign)).status, 403);
  const { id: campaignId } = await json(await owner("/api/campaigns", campaign), 201);
  const pagePath = "/campaigns/" + campaignId;
  const withoutConsent = await (await owner(pagePath, undefined, "GET")).text();
  assert.equal((await json(await owner("/api/campaigns", campaign), 201)).id, campaignId);
  assert.equal((await owner("/api/campaigns", { ...campaign, name: "Different draft" })).status, 409);
  assert(withoutConsent.includes("Pitch draft"), "The campaign heading must load");
  assert(withoutConsent.includes("Riya"), "Imported matching contacts must appear in the audience");
  assert(withoutConsent.includes("Ready for dry run"), "Imported contacts without consent can pass a dry run");
  assert(!withoutConsent.includes("Do not call"), "Imported contacts start without a workspace opt-out");
  assert(!(await (await other(pagePath, undefined, "GET")).text()).includes("Pitch draft"));

  const addConsent = (status, revokedAt) => db.query(
    "insert into communication_consents (organization_id, lead_id, channel, purpose, status, source, granted_at, revoked_at) values ($1, $2, 'voice', 'campaign_outreach', $3, 'synthetic_test', now() - interval '1 minute', $4)",
    [workspace.id, riya.id, status, revokedAt],
  );
  await addConsent("revoked", new Date());
  const revoked = await (await owner(pagePath, undefined, "GET")).text();
  assert(revoked.includes("Do not call"), "Historical voice revocations still block the lead");
  assert((await html(owner, "/leads/" + riya.id)).includes("Do not call"));
  assert(!(await html(viewer, "/leads/" + contacts[0].id)).includes("Record a Do Not Call request"));

  const origin = { audienceFilters: { batch: receipts[0].batchId }, ...campaign, requestId: randomUUID(), restrictToImports: false };
  const { id: runId } = await json(await owner("/api/campaigns", origin), 201);
  const change = (client, action, version, fields = {}) => client("/api/campaigns", { id: runId, action, version, ...fields }, "PATCH");
  const inHour = new Date(Date.now() + 3600000).toISOString();
  const tomorrow = new Date(Date.now() + 86400000).toISOString();
  assert.equal((await change(viewer, "start", 0)).status, 403);
  assert.equal((await change(other, "start", 0)).status, 404);
  assert.equal((await change(owner, "schedule", 0, { startsAt: tomorrow, endsAt: inHour })).status, 422);
  await json(await change(owner, "schedule", 0, { startsAt: inHour, endsAt: tomorrow }));
  // A second batch makes checkpoint preservation observable.
  await db.query(`insert into leads (organization_id, first_name, phone, product_interest, metadata)
    select $1, 'Window fixture ' || i, case when i <= 8 then '+1202555010' || i end, 'Demat', jsonb_build_object('contactImport', jsonb_build_object('batchId', $2::text))
    from generate_series(1,25) i`, [workspace.id, receipts[0].batchId]);
  assert.equal((await json(await change(owner, "start", 1))).status, "preview_running");
  assert.equal((await change(owner, "advance", 2)).status, 409, "future start must block processing");
  await json(await change(owner, "schedule", 2, { startsAt: null, endsAt: tomorrow }));
  const advances = await Promise.all([change(owner, "advance", 3), change(owner, "advance", 3)]);
  assert.deepEqual(advances.map((r) => r.status).sort(), [200,409]);
  await json(await change(owner, "pause", 4));
  const checked = (await db.query("select lead_id from campaign_preview_leads p join leads l on l.id=p.lead_id where p.campaign_id=$1 and result='eligible' and first_name like 'Window fixture%' limit 1", [runId])).rows[0].lead_id;
  const simulate = (actor, version, leadId = checked) => change(actor, "simulate", version, { leadId, outcome: "busy" });
  assert.equal((await simulate(owner, 5)).status, 409);
  assert.equal((await simulate(viewer, 5)).status, 403);
  assert.equal((await simulate(other, 5)).status, 404);
  assert.equal((await change(owner, "advance", 5)).status, 409, "a paused campaign cannot advance");
  const state = async () => (await db.query(
    "select count(*)::int as total, count(result)::int as checked from campaign_preview_leads where organization_id=$1 and campaign_id=$2",
    [workspace.id,runId])).rows[0];
  assert.deepEqual(await state(), { total: 27, checked: 25 });
  assert((await html(owner, "/campaigns/" + runId)).includes("Resume dry run"));
  await db.query("update campaigns set ends_at=now()-interval '1 second' where id=$1", [runId]);
  assert.equal((await change(owner, "resume", 5)).status, 409, "expired window must block resumption");
  await json(await change(owner, "schedule", 5, { startsAt: null, endsAt: tomorrow }));
  await json(await change(owner, "resume", 6));
  // Record a number-level opt-out after snapshot and prove the final batch rechecks it.
  const pending = (await db.query("select lead_id from campaign_preview_leads where campaign_id=$1 and result is null limit 1", [runId])).rows[0].lead_id;
  await db.query("update leads set phone=$2 where id=$1", [pending, "+12025550142"]);
  const duplicateIn = async (organizationId, name) => (await db.query(
    "insert into leads (organization_id, first_name, phone) values ($1,$2,$3) returning id",
    [organizationId, name, "+12025550142"])).rows[0].id;
  const sameTenant = await duplicateIn(workspace.id, "Local duplicate");
  const otherTenant = await duplicateIn(secondWorkspace.id, "Independent contact");
  const leadPage = "/leads/" + sameTenant;
  const beforeOptOut = await html(owner, leadPage);
  assert(beforeOptOut.includes("Record a Do Not Call request"));
  const dncForm = (markup) => {
    const action = new FormData();
    for (const match of markup.matchAll(/<input[^>]*name="(\$ACTION[^"]+)"[^>]*>/g)) {
      const value = / value="([^"]*)"/.exec(match[0])?.[1] ?? "";
      action.append(match[1], value.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
    }
    assert([...action.keys()].some((key) => key.startsWith("$ACTION_REF_")), "The Do Not Call form has a server action");
    action.set("confirm", "on");
    return action;
  };
  const action = dncForm(beforeOptOut);
  const totalSuppressions = async () => (await db.query(
    "select count(*)::int as n from do_not_call where organization_id=$1 and phone=$2", [workspace.id, "+12025550142"])).rows[0].n;
  await viewer(leadPage, action);
  await other(leadPage, action);
  assert.equal(await totalSuppressions(), 0);
  await owner(leadPage, action);
  await owner(leadPage, action);
  assert.equal(await totalSuppressions(), 1, "Repeated owner submissions create one suppression");
  assert((await html(owner, "/leads/" + pending)).includes("Do not call"), "Opt-out applies across duplicates");
  const independent = await html(other, "/leads/" + otherTenant);
  assert(independent.includes("Ready for dry run") && !independent.includes("Do not call"));
  assert.equal((await json(await change(owner, "advance", 7))).status, "preview_completed");
  assert.deepEqual(await state(), { total: 27, checked: 27 });
  const report = await html(owner, "/campaigns/" + runId);
  assert(report.includes("Missing or invalid phone") && report.includes("Simulate call"));
  assert.equal((await simulate(owner, 8, pending)).status, 409);
  const attempts = await Promise.all([simulate(owner, 8), simulate(owner, 8)]);
  assert.equal((await json(attempts[0])).id, (await json(attempts[1])).id);
  assert.equal((await change(owner, "simulate", 8, { leadId: checked, outcome: "answered" })).status, 409);
  assert.equal((await db.query("select count(*)::int as n from calls where campaign_id=$1 and kind='phone_test'", [runId])).rows[0].n, 1);
  assert((await html(owner, "/calls?kind=simulation")).includes("Simulated · busy"));
  assert((await html(owner, "/leads/" + checked)).includes("Simulated · busy"));
  assert.equal((await db.query("select result from campaign_preview_leads where campaign_id=$1 and lead_id=$2", [runId, pending])).rows[0].result, "opted_out");
  const blocked = await html(owner, leadPage);
  assert(blocked.includes("Remove from Do Not Call"));
  assert(!(await html(viewer, leadPage)).includes("Remove from Do Not Call"));
  const remove = dncForm(blocked);
  await owner(leadPage, remove);
  assert.equal(await totalSuppressions(), 1, "Removal requires a reason");
  remove.set("reason", "Confirmed correction during synthetic test");
  await other(leadPage, remove);
  await viewer(leadPage, remove);
  assert.equal(await totalSuppressions(), 1, "Cross-workspace and viewer attempts must fail");
  await owner(leadPage, remove);
  assert.equal(await totalSuppressions(), 0);
  const cleared = await html(owner, leadPage);
  assert(cleared.includes("Ready for dry run") && cleared.includes("Confirmed correction during synthetic test"));
  assert((await html(owner, "/leads/" + pending + "?activity=suppressed")).includes("Added to the workspace Do Not Call list."));
  await owner(leadPage, dncForm(cleared));
  await owner(leadPage, remove);
  assert.equal(await totalSuppressions(), 1, "A stale reversal cannot erase a newer block");
  assert.equal((await change(owner, "start", 8)).status, 409);
  assert.equal((await db.query("select count(*)::int as n from calls where organization_id=$1 and kind <> 'phone_test'", [workspace.id])).rows[0].n, 0);
  assert((await html(owner, "/leads/" + riya.id)).includes("Campaign dry runs"));
  const inbox = (client, command = { action: "inbox" }) => client("/api/notifications", {
    organizationId: workspace.id, ...command,
  }).then(response => json(response));
  const deadline = Date.now() + 5000;
  let alerts = await inbox(owner);
  while (alerts.unread < 6 && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 100));
    alerts = await inbox(owner);
  }
  assert.equal(alerts.unread, 6, "One import, four dry run transitions and one simulation despite retries");
  assert.equal(alerts.items.length, 6);
  assert.equal(alerts.items.filter(item => item.path === "/campaigns/" + runId).length, 4);
  assert(alerts.items.some(item => item.path === "/leads?batch=" + receipts[0].batchId));
  assert(alerts.items.some(item => item.path.startsWith("/calls/")));
  assert.equal((await other("/api/notifications", { organizationId: workspace.id, action: "inbox" })).status, 403);
  assert.deepEqual(await inbox(other, { organizationId: secondWorkspace.id, action: "inbox" }), { items: [], unread: 0 });
  const first = { action: "read", id: alerts.items[0].id };
  await inbox(viewer, first);
  await inbox(owner, first);
  await inbox(owner, first);
  assert.equal((await inbox(owner, { action: "unread" })).unread, 5);
  await inbox(owner, { action: "readAll" });
  assert((await inbox(owner)).items.every(item => !item.unread));
  assert.equal((await inbox(viewer)).unread, 6, "Read state belongs to the member across sessions");
  console.log("Passed workspace inbox delivery, deduplication, tenant isolation and per-member read state.");
  console.log("Passed filtered audience handoff, run windows, pause and resume, stale retries, eligibility checks and terminal state.");
  console.log("Passed contact review, tenant isolation, repeat confirmation, published campaign revisions, and phone-level Do Not Call checks.");
} finally {
  await db.end();
  await stopVoiceFixture();
}
