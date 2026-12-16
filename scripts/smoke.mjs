import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import pg from "pg";
import { verifyFixture } from "./fixture.mjs";

const base = new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3044");
const database = new URL(process.env.DATABASE_URL);
await verifyFixture(base);
const loopback = ["localhost", "127.0.0.1", "[::1]"];
assert(loopback.includes(base.hostname) && loopback.includes(database.hostname),
  "Use a disposable local application and database.");
const db = new pg.Client({ connectionString: database.toString() });

function browserSession() {
  const cookies = new Map();
  async function request(path, body) {
    const response = await fetch(new URL(path, base), {
      redirect: "manual",
      method: body ? "POST" : "GET",
      headers: {
        Origin: base.origin,
        Cookie: [...cookies].map(([key, value]) => key + "=" + value).join("; "),
        ...(body && { "Content-Type": "application/json" }),
      },
      body: body && JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0];
      const separator = pair.indexOf("=");
      cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
    return response;
  }

  return {
    request,
    async post(path, body) {
      const response = await request("/api/auth/" + path, body);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(path + " returned " + response.status + " (" + (error.code ?? "unknown") + ")");
      }
      return response.json();
    },
  };
}

const first = browserSession();
const second = browserSession();
const suffix = randomUUID().slice(0, 8);
const password = randomUUID();
const firstEmail = "demo-first-" + suffix + "@example.test";
const secondEmail = "demo-second-" + suffix + "@example.test";
const demoSlug = "demo-" + suffix;

try {
  await db.connect();
  const signedOutPage = await first.request("/overview");
  assert((await signedOutPage.text()).includes("/login") || signedOutPage.headers.get("location") === "/login");
  await first.post("sign-up/email", { name: "Demo Operator", email: firstEmail, password });
  assert.match(await (await first.request("/overview")).text(), /Set up your workspace/);
  const org = await first.post("organization/create", { name: "Demo Onboarding", slug: demoSlug });
  assert.match(await (await first.request("/overview")).text(), /Onboarding pipeline/);
  await first.post("sign-out", {});
  const inactive = await first.request("/api/auth/get-session");
  assert.equal(await inactive.json(), null);
  await first.post("sign-in/email", { email: firstEmail, password });
  const secondOrg = await first.post("organization/create", { name: "Empty Workspace", slug: "empty-" + suffix });

  const seed = () => {
    const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/seed.ts", demoSlug], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  assert.match(seed(), /Created five synthetic leads/);
  assert.match(seed(), /already seeded/);
  assert.doesNotMatch(await (await first.request("/overview")).text(), /Riya Demo/);
  await first.post("organization/set-active", { organizationId: org.id });
  const { rows: [eligible] } = await db.query(
    "insert into leads (organization_id, first_name, status) values ($1, 'Verified Fixture', 'qualified') returning id",
    [org.id],
  );
  await db.query(
    "insert into leads (organization_id, first_name, created_at) values ($1, 'Older Fixture', now() - interval '15 days')",
    [org.id],
  );
  await db.query(
    "insert into conversions (organization_id, lead_id, type, verification_status) values ($1, $2, 'demo', 'verified'), ($1, $2, 'repeat', 'verified')",
    [org.id, eligible.id],
  );
  await db.query("insert into campaigns (organization_id, name, status) values ($1, 'Live Fixture', 'active')", [org.id]);
  await db.query("insert into campaigns (organization_id, name, status) values ($1, 'Paused fixture', 'preview_paused')", [org.id]);
  await db.query("insert into leads (organization_id, first_name, created_at) values ($1, 'Future Fixture', now() + interval '1 day')", [org.id]);

  const week = await (await first.request("/overview?period=7")).text();
  assert.match(week, /Riya Demo/);
  assert.match(week, /1 of 1 non-sample leads/);
  assert.match(week, /Active campaigns now/);
  assert.match(week.replaceAll("<!-- -->", ""), /Dry runs · 0 running · 1 paused/);
  assert.doesNotMatch(week, /Future Fixture/);
  assert.doesNotMatch(week, /Older Fixture/);
  const month = await (await first.request("/overview?period=30")).text();
  assert(/1 of 2 non-sample leads/.test(month), "The 30-day cohort must include the older fixture");
  const list = await (await first.request("/leads")).text();
  assert(/Verified Fixture/.test(list) && /Older Fixture/.test(list), "Workspace leads must include both fixture records");
  assert.match(await (await first.request("/leads/" + eligible.id)).text(), /Contact and acquisition/);
  await first.post("organization/set-active", { organizationId: secondOrg.id });
  assert.doesNotMatch(await (await first.request("/leads/" + eligible.id)).text(), /Verified Fixture/);
  await second.post("sign-up/email", { name: "Other Operator", email: secondEmail, password });
  const denied = await second.request("/api/auth/organization/set-active", { organizationId: org.id });
  assert(denied.status >= 400 && denied.status < 500);
  assert.doesNotMatch(await (await second.request("/overview")).text(), /Riya Demo/);

  const { rows: [lead] } = await db.query("select id from leads where organization_id = $1 limit 1", [org.id]);
  await assert.rejects(db.query(
    "insert into conversions (organization_id, lead_id, type, verification_status) values ($1, $2, 'demo', 'simulated')",
    [secondOrg.id, lead.id],
  ), { code: "23503", constraint: "conversions_leads_tenant_fk" });

  console.log("Passed registration, login, logout, workspace switching, date cohorts, lead list and details, and tenant isolation checks.");
} finally {
  await db.end();
}
