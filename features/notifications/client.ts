import type { Preferences } from "./events";

export async function request<T = { preferences?: Preferences | null; delivery?: string }>(
  organizationId: string, command: object,
): Promise<T> {
  const response = await fetch("/api/notifications", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ organizationId, ...command }), signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Notifications unavailable");
  return response.json();
}
