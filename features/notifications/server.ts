import "server-only";
import { and, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { after } from "next/server";
import type { z } from "zod";
import { db } from "@/db";
import { member, notifications, pushSubscriptions as subscriptions, session } from "@/db/schema";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";
import { notification, type InboxItem, type WorkspaceEvent } from "./events";
import { deliver, vapid, type inboxCommand, type pushCommand } from "./transport";

type Device = typeof subscriptions.$inferSelect;
type Config = NonNullable<ReturnType<typeof vapid>>;

async function sendToDevice(device: Device, message: ReturnType<typeof notification>, id: string, config: Config) {
  const payload = { ...message, notificationId: id, organizationId: device.organizationId };
  const result = await deliver({
    endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth },
  }, payload, config);
  if (result === "expired") {
    await db.delete(subscriptions).where(and(eq(subscriptions.id, device.id),
      eq(subscriptions.organizationId, device.organizationId), eq(subscriptions.endpoint, device.endpoint)));
  }
  return result;
}

// Schedule only after a transaction has committed. A failed delivery must
// never make clients retry an import, a call or a campaign command.
export function notifyWorkspace(organizationId: string, event: WorkspaceEvent) {
  after(async () => {
    try {
      const message = notification(event);
      const created = await db.execute<{ id: string; user_id: string }>(sql`
        insert into ${notifications} (organization_id, user_id, event_key, event)
        select ${member.organizationId}, ${member.userId}, ${message.tag}, ${JSON.stringify(event)}::jsonb
        from ${member} where ${member.organizationId} = ${organizationId}
        on conflict (organization_id, user_id, event_key) do nothing
        returning id, user_id`);
      const config = vapid();
      if (!config || !created.rowCount) return;
      const ids = new Map(created.rows.map(row => [row.user_id, row.id]));
      const rows = await db.select({ device: subscriptions, role: member.role }).from(subscriptions)
        .innerJoin(session, and(eq(session.id, subscriptions.sessionId), eq(session.userId, subscriptions.userId),
          eq(session.activeOrganizationId, organizationId), gt(session.expiresAt, sql`now()`)))
        .innerJoin(member, and(eq(member.organizationId, organizationId), eq(member.userId, subscriptions.userId)))
        // Local and hosted sessions can share a database. Each deployment uses its own VAPID pair.
        .where(and(eq(subscriptions.organizationId, organizationId), eq(subscriptions.applicationKey, config.publicKey),
          sql`${subscriptions.preferences} ->> ${event.category} = 'true'`));
      const recipients = rows.flatMap(({ device, role }) => {
        const id = ids.get(device.userId);
        return id && hasWorkspacePermission(role, "workspace:view") ? [{ device, id }] : [];
      });
      for (let i = 0; i < recipients.length; i += 8) {
        const results = await Promise.allSettled(recipients.slice(i, i + 8).map(({ device, id }) =>
          sendToDevice(device, message, id, config)));
        if (results.some(r => r.status === "rejected" || r.value === "unavailable")) {
          console.warn("Some workspace push notifications could not be delivered");
        }
      }
    } catch { console.error("Workspace notification delivery unavailable"); }
  });
}

export async function manageInbox(userId: string, command: z.infer<typeof inboxCommand>) {
  const scope = and(eq(notifications.organizationId, command.organizationId), eq(notifications.userId, userId));
  const unread = and(scope, isNull(notifications.readAt));
  if (command.action === "read" || command.action === "readAll") {
    await db.update(notifications).set({ readAt: sql`now()` })
      .where(and(unread, command.action === "read" ? eq(notifications.id, command.id) : undefined));
    return { ok: true };
  }
  const total = db.$count(notifications, unread);
  if (command.action === "unread") return { unread: await total };
  const rows = await db.select({
    id: notifications.id, event: notifications.event, createdAt: notifications.createdAt, readAt: notifications.readAt,
    total,
  }).from(notifications).where(scope).orderBy(desc(notifications.createdAt), desc(notifications.id)).limit(30);
  const items: InboxItem[] = rows.map(({ id, event, createdAt, readAt }) => {
    const { title, path } = notification(event);
    return { id, title, path, category: event.category, createdAt: createdAt.toISOString(), unread: !readAt };
  });
  return { items, unread: rows[0]?.total ?? 0 };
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
  if (!target) return { delivery: "wait" };
  const event = { category: "test", id: crypto.randomUUID() } as const;
  const message = notification(event);
  await db.insert(notifications).values({ id: event.id, organizationId, userId, event, eventKey: message.tag });
  return { delivery: await sendToDevice(target, message, event.id, config) };
}
