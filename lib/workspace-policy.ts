import { z } from "zod";
import { hasWorkspacePermission, type WorkspacePermission } from "./workspace-permissions";

export const memberControls = {
  "contacts:import": "Import contacts",
  "leads:edit": "Edit lead details and add notes",
  "campaigns:manage": "Manage campaigns and dry runs",
  "calls:artifacts": "Listen to recordings and read transcripts",
} as const;

export const invitationHours = [12, 24, 48, 72] as const;
export const policySchema = z.strictObject({
  member: z.strictObject({
    "contacts:import": z.boolean(),
    "leads:edit": z.boolean(),
    "campaigns:manage": z.boolean(),
    "calls:artifacts": z.boolean(),
  }),
  invitationHours: z.literal(invitationHours),
  recordingLinks: z.boolean(),
});
export type WorkspacePolicy = z.infer<typeof policySchema>;
export const defaultPolicy: WorkspacePolicy = {
  member: { "contacts:import": true, "leads:edit": true, "campaigns:manage": true, "calls:artifacts": true },
  invitationHours: 48,
  recordingLinks: true,
};

// Better Auth stores organization metadata as JSON text. Preserve keys belonging to other features.
function metadataObject(raw: string | null) {
  const data: unknown = raw === null ? {} : JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid workspace metadata");
  return data as Record<string, unknown>;
}

export function readPolicy(raw: string | null): WorkspacePolicy {
  const metadata = metadataObject(raw);
  return Object.hasOwn(metadata, "paiPolicy") ? policySchema.parse(metadata.paiPolicy) : defaultPolicy;
}

export function updatePolicy(raw: string | null, expected: WorkspacePolicy, next: WorkspacePolicy) {
  if (JSON.stringify(readPolicy(raw)) !== JSON.stringify(policySchema.parse(expected))) return null;
  return JSON.stringify({ ...metadataObject(raw), paiPolicy: policySchema.parse(next) });
}

export function canAccess(role: string | undefined, permission: WorkspacePermission, policy: WorkspacePolicy) {
  if (!hasWorkspacePermission(role, permission)) return false;
  if (permission === "calls:share") return policy.recordingLinks;
  if (role === "member" && Object.hasOwn(policy.member, permission)) {
    return policy.member[permission as keyof WorkspacePolicy["member"]];
  }
  return true;
}
