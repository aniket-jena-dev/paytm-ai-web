import assert from "node:assert/strict";
import test from "node:test";
import { canAccess, defaultPolicy, memberControls, readPolicy, updatePolicy } from "../../lib/workspace-policy";
import { settingsCommand } from "./validation";

test("workspace overrides narrow individual grants without disabling Do Not Call", () => {
  for (const key of Object.keys(memberControls) as (keyof typeof memberControls)[]) {
    const limited = { ...defaultPolicy, member: { ...defaultPolicy.member, [key]: false } };
    assert.equal(canAccess("member", key, limited), false);
    assert.equal(canAccess("member", key, defaultPolicy), true);
    assert.equal(canAccess("admin", key, limited), true);
    assert.equal(canAccess("viewer", key, defaultPolicy), false);
    assert.equal(canAccess("member", "leads:opt-out", limited), true);
  }
  for (const role of ["viewer", "member", "admin", "owner"]) {
    assert.equal(canAccess(role, "calls:share", { ...defaultPolicy, recordingLinks: false }), false);
  }
  assert.equal(canAccess("member", "calls:share", defaultPolicy), false);
});

test("policies preserve metadata and reject stale updates", () => {
  assert.deepEqual(readPolicy(null), defaultPolicy);
  const next = { ...defaultPolicy, recordingLinks: false, invitationHours: 12 as const };
  const saved = updatePolicy('{"existing":7}', defaultPolicy, next);
  assert.ok(saved);
  assert.equal(JSON.parse(saved).existing, 7);
  assert.deepEqual(readPolicy(saved), next);
  assert.equal(updatePolicy(saved, defaultPolicy, defaultPolicy), null);
  assert.throws(() => readPolicy('{"paiPolicy":{"member":{}}}'));
});

test("settings cannot grant administrative privileges or allow an unbounded lifetime", () => {
  const command = { operation: "policy", organizationId: crypto.randomUUID(), expected: defaultPolicy };
  for (const change of [{ invitationHours: 0 }, { invitationHours: 999 }, { recordingLinks: "true" },
    { member: { ...defaultPolicy.member, "voice:manage": true } }]) {
    assert.equal(settingsCommand.safeParse({ ...command, policy: { ...defaultPolicy, ...change } }).success, false);
  }
});
