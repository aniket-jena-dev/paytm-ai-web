import "server-only";
import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { after } from "next/server";
import type { z } from "zod";
import { db } from "@/db";
import { member, pushSubscriptions as subscriptions, session } from "@/db/schema";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";
import { notification, testNotification, type WorkspaceEvent } from "./events";
import { deliver, vapid, type pushCommand } from "./transport";

type Device = typeof subscriptions.$inferSelect;
type Config = NonNullable<ReturnType<typeof vapid>>;

async function sendToDevice(device: Device, message: ReturnType<typeof notification>, config: Config) {
  const result = await deliver({
    endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth },
  }, message, config);
  if (result === "expired") {
    await db.delete(subscriptions).where(and(eq(subscriptions.id, device.id),
      eq(subscriptions.organizationId, device.organizationId), eq(subscriptions.endpoint, device.endpoint)));
  }
  return result;
}

// Schedule only after a transaction has committed. A failed delivery must
// never make clients retry an import, a call or a campaign command.
export function notifyWorkspace(organizationId: string, event: WorkspaceEvent) {
  const config = vapid();
  if (!config) return;
  after(async () => {
    try {
      const rows = await db.select({ device: subscriptions, role: member.role }).from(subscriptions)
        .innerJoin(session, and(eq(session.id, subscriptions.sessionId), eq(session.userId, subscriptions.userId),
          eq(session.activeOrganizationId, organizationId), gt(session.expiresAt, sql`now()`)))
        .innerJoin(member, and(eq(member.organizationId, organizationId), eq(member.userId, subscriptions.userId)))
        // Local and hosted sessions can share a database. Each deployment uses its own VAPID pair.
        .where(and(eq(subscriptions.organizationId, organizationId), eq(subscriptions.applicationKey, config.publicKey),
          sql`${subscriptions.preferences} ->> ${event.category} = 'true'`));
      const message = notification(event);
      const recipients = rows.filter(row => hasWorkspacePermission(row.role, "workspace:view"));
      for (let i = 0; i < recipients.length; i += 8) {
        const results = await Promise.allSettled(recipients.slice(i, i + 8).map(({ device }) =>
          sendToDevice(device, message, config)));
        if (results.some(r => r.status === "rejected" || r.value === "unavailable")) {
          console.warn("Some workspace push notifications could not be delivered");
        }
      }
    } catch { console.error("Workspace push delivery unavailable"); }
  });
}

export async function managePush(userId: string, sessionId: string, command: z.infer<typeof pushCommand>, config: Config) {
  const organizationId = command.organizationId;
  const scope = and(eq(subscriptions.organizationId, organizationId), eq(subscriptions.userId, userId),
    eq(subscriptions.sessionId, sessionId));
  if (command.action === "save") {
    const { endpoint, keys } = command.subscription;
    const fields = { endpoint, ...keys, applicationKey: config.publicKey, preferences: command.preferences, updatedAt: new Date() };
    await db.insert(subscriptions).values({ ...fields, organizationId, userId, sessionId })
      .onConflictDoUpdate({ target: [subscriptions.organizationId, subscriptions.sessionId], set: fields });
    return { preferences: command.preferences };
  }
  const device = and(scope, eq(subscriptions.applicationKey, config.publicKey), eq(subscriptions.endpoint, command.endpoint));
  if (command.action === "disable") {
    await db.delete(subscriptions).where(device);
    return { preferences: null };
  }
  if (command.action === "status") {
    const [row] = await db.select({ preferences: subscriptions.preferences }).from(subscriptions).where(device);
    return { preferences: row?.preferences ?? null };
  }
  const [target] = await db.update(subscriptions).set({ lastTestAt: sql`now()` })
    .where(and(device, or(isNull(subscriptions.lastTestAt), lt(subscriptions.lastTestAt, sql`now() - interval '30 seconds'`))))
    .returning();
  return { delivery: target ? await sendToDevice(target, testNotification, config) : "wait" };
}
