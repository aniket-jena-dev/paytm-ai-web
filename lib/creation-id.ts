import { createHash } from "node:crypto";

// Stable for retries by one operator, without accepting arbitrary primary keys.
export function creationId(workspace: string, user: string, requestId: string) {
  const bytes = createHash("sha256").update([workspace, user, requestId].join("/")).digest();
  bytes[6] = (bytes[6] & 15) | 0x80;
  bytes[8] = (bytes[8] & 63) | 0x80;
  const hex = bytes.toString("hex");
  return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20,32)].join("-");
}
