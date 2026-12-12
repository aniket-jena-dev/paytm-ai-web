import assert from "node:assert/strict";
import test from "node:test";
import { canManageWorkspaceMember, hasWorkspacePermission, manageableRoles, workspacePermissions } from "../lib/workspace-permissions.ts";
import { visibleWorkspaceNavigation } from "../lib/workspace-navigation.ts";

test("read-only and operational roles get only their workspace grants", () => {
  assert.deepEqual(workspacePermissions.filter((permission) => hasWorkspacePermission("viewer", permission)), [
    "workspace:view",
  ]);
  assert.deepEqual(workspacePermissions.filter((permission) => hasWorkspacePermission("member", permission)), [
    "workspace:view", "contacts:import", "leads:edit", "leads:opt-out", "campaigns:manage", "calls:artifacts",
  ]);
  for (const role of ["owner", "admin"]) {
    assert.ok(workspacePermissions.every((permission) => hasWorkspacePermission(role, permission)));
  }
});

test("privileged destinations follow the active workspace role", () => {
  const slugs = (role) => visibleWorkspaceNavigation(role).flatMap(({items}) => items.map(({slug}) => slug));
  for (const role of ["owner", "admin"]) {
    assert.ok(slugs(role).includes("members"));
    assert.ok(slugs(role).includes("agents"));
  }
  for (const role of ["member", "viewer", undefined]) {
    assert.ok(!slugs(role).includes("members"));
    assert.ok(!slugs(role).includes("agents"));
    assert.ok(slugs(role).includes("calls"));
  }
});

test("only owners can manage privileged roles", () => {
  assert.deepEqual(manageableRoles("admin"), ["member", "viewer"]);
  assert.deepEqual(manageableRoles("owner"), ["owner", "admin", "member", "viewer"]);
  assert.deepEqual(manageableRoles("viewer"), []);
  assert.deepEqual(manageableRoles("member"), []);
  const owner = { userId: "first", role: "owner" };
  const admin = { userId: "second", role: "admin" };
  assert.equal(canManageWorkspaceMember(owner, admin), true);
  assert.equal(canManageWorkspaceMember(admin, owner), false);
  assert.equal(canManageWorkspaceMember(owner, owner), false);
  assert.equal(canManageWorkspaceMember(admin, { userId: "third", role: "viewer" }), true);
});

test("unknown, composite, and prototype values receive no grants", () => {
  for (const role of [null, undefined, "guest", "owner,viewer", "__proto__", "constructor"]) {
    assert.ok(workspacePermissions.every((permission) => !hasWorkspacePermission(role, permission)));
  }
});
