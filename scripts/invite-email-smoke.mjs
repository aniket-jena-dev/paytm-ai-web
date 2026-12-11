import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import pg from "pg";

const base = new URL(process.env.BETTER_AUTH_URL);
const database = new URL(process.env.DATABASE_URL);
const secret = process.env.BETTER_AUTH_SECRET;
const callbackToken = process.env.INVITE_EMAIL_CALLBACK_TOKEN;
assert.ok(["localhost", "127.0.0.1"].includes(base.hostname) &&
  ["localhost", "127.0.0.1"].includes(database.hostname) && database.pathname.includes("test"),
"Use a local app and a disposable test database.");
assert.ok(secret?.length >= 32 && callbackToken?.length >= 32);
const pool = new pg.Pool({ connectionString: database.href });

function post(path, body, options = {}) {
  return fetch(new URL(path, base), {
    method: "POST",
    headers: { "content-type": "application/json", origin: base.origin, ...options },
    body: JSON.stringify(body),
  });
}

const callback = (action, deliveryId) => post("/api/internal/invite-email", { action, deliveryId },
  { authorization: `Bearer ${callbackToken}` });
const testPassword = "synthetic-invite-password-123";
const redeem = (token, cookie, password) => post("/api/workspace-invites/redeem", { token, name: "Synthetic Invitee", password },
  cookie ? { cookie } : {});
const cookies = (response) => response.headers.getSetCookie().map((header) => header.split(";", 1)[0]).join("; ");

async function seedInvite(org, sender, email, status = "pending", validForMs = 60_000) {
  const id = randomUUID();
  const invitation = randomUUID();
  await pool.query(
    "insert into invitation (id, organization_id, inviter_id, email, role, status, expires_at) values ($1,$2,$3,$4,$5,$6,$7)",
    [invitation, org, sender, email, "member", status, new Date(Date.now() + validForMs)],
  );
  await pool.query("insert into invitation_email (id, invitation_id, workspace_name) values ($1,$2,$3)", [id, invitation, "Synthetic PAI"]);
  return { id, invitation };
}

try {
  const owner = randomUUID();
  const workspace = randomUUID();
  await pool.query('insert into "user" (id,name,email,email_verified) values ($1,$2,$3,true)',
    [owner, "Synthetic Admin", `${owner}@example.com`]);
  await pool.query("insert into organization (id,name,slug) values ($1,$2,$3)", [workspace, "Synthetic PAI", workspace]);
  await pool.query("insert into member (organization_id,user_id,role) values ($1,$2,'owner')", [workspace, owner]);

  const email = `${randomUUID()}@example.com`;
  const { id, invitation } = await seedInvite(workspace, owner, email);
  assert.equal((await post("/api/internal/invite-email", { action: "prepare", deliveryId: id })).status, 401);
  assert.equal((await post("/api/auth/sign-in/magic-link", { email })).status, 404);
  const prepared = await callback("prepare", id);
  assert.equal(prepared.status, 200);
  const delivered = await prepared.json();
  assert.equal(delivered.email, email);
  const inviteUrl = new URL(delivered.inviteUrl);
  const token = inviteUrl.hash.slice(1);
  assert.equal(inviteUrl.pathname, "/join/email");
  assert.equal((await fetch(inviteUrl)).status, 200);
  const { rows: [afterPreview] } = await pool.query("select status from invitation where id = $1", [invitation]);
  assert.equal(afterPreview.status, "pending");
  const normalSignature = createHmac("sha256", secret).update("pai-workspace-invite:v1:" + invitation).digest("base64url");
  assert.equal((await redeem(invitation + "." + normalSignature)).status, 409);
  assert.equal((await post("/api/workspace-invites/redeem", { token, name: "Untrusted" },
    { origin: "https://outside.invalid" })).status, 403);

  const wrong = await post("/api/auth/sign-up/email", {
    name: "Other Account", email: `${randomUUID()}@example.com`, password: "test-passwd-do-not-use",
  });
  assert.ok(wrong.ok);
  assert.equal((await redeem(token, cookies(wrong))).status, 409);

  const needsPassword = await redeem(token);
  assert.equal(needsPassword.status, 409);
  assert.equal((await needsPassword.json()).requiresPassword, true);
  const attempts = await Promise.all([redeem(token, undefined, testPassword), redeem(token, undefined, testPassword)]);
  assert.deepEqual(attempts.map((response) => response.status).sort(), [200, 409]);
  const sessionCookie = cookies(attempts.find((response) => response.ok));
  assert.ok(sessionCookie);
  const active = await fetch(new URL("/api/auth/get-session", base), { headers: { cookie: sessionCookie } });
  const signedIn = await active.json();
  assert.equal(signedIn.user.email, email);
  assert.equal(signedIn.user.name, "Synthetic Invitee");
  assert.equal(signedIn.user.emailVerified, true);
  assert.equal(signedIn.session.activeOrganizationId, workspace);
  assert.equal((await post("/api/auth/sign-in/email", { email, password: testPassword })).status, 200);
  const { rows } = await pool.query("select role from member where organization_id = $1 and user_id = $2", [workspace, signedIn.user.id]);
  assert.deepEqual(rows, [{ role: "member" }]);
  assert.equal((await callback("prepare", id)).status, 204);

  const revocable = await seedInvite(workspace, owner, `${randomUUID()}@example.com`);
  const revokedLink = new URL((await (await callback("prepare", revocable.id)).json()).inviteUrl);
  await pool.query("update invitation set status='canceled' where id = $1", [revocable.invitation]);
  assert.equal((await redeem(revokedLink.hash.slice(1))).status, 409);
  const expired = await seedInvite(workspace, owner, `${randomUUID()}@example.com`, "pending", -1);
  assert.equal((await callback("prepare", expired.id)).status, 204);
  console.log("Verified scanner-safe links, email-bound sign-in, single use, workspace membership, revocation, and expiry.");
} finally {
  await pool.end();
}
