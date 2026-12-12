export const workspaceRoles = ["owner", "admin", "member", "viewer"] as const;
export type WorkspaceRole = (typeof workspaceRoles)[number];

export const workspacePermissions = [
  "workspace:view",
  "workspace:manage",
  "team:manage",
  "contacts:import",
  "leads:edit",
  "leads:opt-out",
  "campaigns:manage",
  "voice:manage",
  "calls:artifacts",
  "calls:share",
] as const;
export type WorkspacePermission = (typeof workspacePermissions)[number];

const grants = {
  owner: workspacePermissions,
  admin: workspacePermissions,
  member: ["workspace:view", "contacts:import", "leads:edit", "leads:opt-out", "campaigns:manage", "calls:artifacts"],
  viewer: ["workspace:view"],
} as const satisfies Record<WorkspaceRole, readonly WorkspacePermission[]>;

export function hasWorkspacePermission(
  role: string | null | undefined,
  permission: WorkspacePermission,
): boolean {
  if (!role || !Object.hasOwn(grants, role)) return false;
  const assigned: readonly WorkspacePermission[] = grants[role as WorkspaceRole];
  return assigned.includes(permission);
}

export function manageableRoles(actor: WorkspaceRole): readonly WorkspaceRole[] {
  if (actor === "owner") return workspaceRoles;
  if (actor === "admin") return ["member", "viewer"];
  return [];
}

export function canManageWorkspaceMember(
  actor: { userId: string; role: WorkspaceRole },
  target: { userId: string; role: WorkspaceRole },
): boolean {
  return actor.userId !== target.userId && manageableRoles(actor.role).includes(target.role);
}

export const roleLabels: Record<WorkspaceRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  viewer: "Viewer",
};
