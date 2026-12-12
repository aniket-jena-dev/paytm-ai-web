import { z } from "zod";
import { workspaceRoles } from "@/lib/workspace-permissions";
import { policySchema } from "@/lib/workspace-policy";

const role = z.enum(workspaceRoles);
export const inviteRoles = ["admin", "member", "viewer"] as const;

export const settingsCommand = z.discriminatedUnion("operation", [
  z.strictObject({ operation: z.literal("policy"), organizationId: z.uuid(), expected: policySchema, policy: policySchema }),
  z.object({ operation: z.literal("rename"), organizationId: z.uuid(), name: z.string().trim().min(2).max(80) }),
  z.object({ operation: z.literal("role"), organizationId: z.uuid(), memberId: z.uuid(), role }),
  z.object({ operation: z.literal("remove"), organizationId: z.uuid(), memberId: z.uuid() }),
  z.object({ operation: z.literal("invite"), organizationId: z.uuid(), email: z.string().trim().toLowerCase().max(254).pipe(z.email()), role: z.enum(inviteRoles) }),
  z.object({ operation: z.literal("email"), organizationId: z.uuid(), invitationId: z.uuid() }),
  z.object({ operation: z.literal("revoke"), organizationId: z.uuid(), invitationId: z.uuid() }),
]);

export type SettingsCommand = z.infer<typeof settingsCommand>;

export type SettingsResult = {
  message?: string;
  error?: string;
  deliveryId?: string;
  requiresPassword?: boolean;
};
