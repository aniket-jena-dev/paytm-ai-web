import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const base = new URL(process.env.BETTER_AUTH_URL);
const database = new URL(process.env.DATABASE_URL);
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
  "Name,Phone,Email,Product",
  "Riya Synthetic,9876543210,RIYA@example.test,Demat",
  "Riya Synthetic,+919876543210,riya@example.test,Demat",
  "Kiran Synthetic,not-a-number,kiran@example.test,Demat",
  "Mina Synthetic,+919812345678,mina@example.test,Demat",
].join("\n");
const mapping = { name: 0, phone: 1, email: 2, productInterest: 3 };
function upload(action, token) {
  const data = new FormData();
  data.append("file", new File([csv], "synthetic.csv", { type: "text/csv" }));
  data.append("action", action);
  if (action === "preview") data.append("options", JSON.stringify({ sheet: 1, country: "IN", mapping }));
  if (token) data.append("token", token);
  return data;
}

try {
  await db.connect();
  await signup(owner, "first-");
  await signup(other, "other-");
  const reader = await signup(viewer, "viewer-");
  const workspace = await createWorkspace(owner, "import");
  await createWorkspace(other, "other");
  await db.query("insert into member (organization_id, user_id, role) values ($1, $2, 'viewer')",
    [workspace.id, reader.user.id]);
  await json(await viewer("/api/auth/organization/set-active", { organizationId: workspace.id }));

  const inspected = await json(await owner(path, upload("inspect")));
  assert.deepEqual(inspected.headers, ["Name", "Phone", "Email", "Product"]);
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

  const { id: agentId } = await json(await owner("/api/voice/agents", { operation: "create", config: {
    name: "Campaign fixture", systemPrompt: "Answer questions about the simulation.", language: "en-IN",
    stt: { provider: "deepgram", model: "test-model" },
    llm: { provider: "gemini", model: "test-model" },
    tts: { provider: "cartesia", voice: "default" },
  } }));
  await json(await owner("/api/voice/agents", { operation: "publish", agentId }));
  const { rows: [revision] } = await db.query(
    "select id from agent_revisions where organization_id = $1 and agent_id = $2", [workspace.id, agentId],
  );
  const campaign = { name: "Pitch draft", product: "demat", restrictToImports: true, agentRevisionId: revision.id };
  assert.equal((await other("/api/campaigns", campaign)).status, 404);
  assert.equal((await viewer("/api/campaigns", campaign)).status, 403);
  const { id: campaignId } = await json(await owner("/api/campaigns", campaign), 201);
  const pagePath = "/campaigns/" + campaignId;
  const withoutConsent = await (await owner(pagePath, undefined, "GET")).text();
  assert(withoutConsent.includes("Pitch draft"), "The campaign heading must load");
  assert(withoutConsent.includes("Riya"), "Imported matching contacts must appear in the audience");
  assert(withoutConsent.includes("No current voice consent"), "Imported contacts must start without voice consent");
  assert(!(await (await other(pagePath, undefined, "GET")).text()).includes("Pitch draft"));

  const addConsent = (status, revokedAt) => db.query(
    "insert into communication_consents (organization_id, lead_id, channel, purpose, status, source, granted_at, revoked_at) values ($1, $2, 'voice', 'campaign_outreach', $3, 'synthetic_test', now() - interval '1 minute', $4)",
    [workspace.id, riya.id, status, revokedAt],
  );
  await addConsent("granted", null);
  assert((await (await owner(pagePath, undefined, "GET")).text()).includes("Eligible for voice"));
  await addConsent("revoked", new Date());
  const revoked = await (await owner(pagePath, undefined, "GET")).text();
  assert(!revoked.includes("Eligible for voice") && revoked.includes("No current voice consent"));

  console.log("Passed contact review, tenant isolation, repeat confirmation, published campaign revisions, and consent-aware previews.");
} finally {
  await db.end();
}
