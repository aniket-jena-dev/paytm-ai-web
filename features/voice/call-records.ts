import "server-only";

import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { calls } from "@/db/schema";

export const simulatedCall = sql<boolean>`coalesce(${calls.extractedData}->>'simulated', '') = 'true'`;
export const captureRequested = sql<boolean>`coalesce(${calls.extractedData}->>'captureRequested', '') = 'true'`;

export async function readCallArtifacts(organizationId: string, id: string) {
  const [call] = await db.select({
    id: calls.id, duration: calls.duration, status: calls.status, outcome: calls.outcome,
    transcript: calls.transcript, recordingObjectKey: calls.recordingObjectKey,
    captureRequested,
  }).from(calls).where(and(eq(calls.id, id), eq(calls.organizationId, organizationId), eq(calls.kind, "browser_test")));
  return call;
}
