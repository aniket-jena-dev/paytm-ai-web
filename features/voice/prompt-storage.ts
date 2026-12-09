import "server-only";

import { createHash } from "node:crypto";
import { Storage } from "@google-cloud/storage";

const bucketName = process.env.GCS_AGENT_PROMPTS_BUCKET;
const storage = bucketName ? new Storage({ retryOptions: { maxRetries: 2, totalTimeout: 12 } }) : undefined;

export async function archiveAgentPrompt(organizationId: string, prompt: string) {
  if (!storage || !bucketName) return;

  const content = Buffer.from(prompt, "utf8");
  const digest = createHash("sha256").update(content).digest("hex");
  // Identical prompts share an immutable object only within the same workspace.
  const file = storage.bucket(bucketName).file(`workspaces/${organizationId}/prompts/${digest}.txt`);
  try {
    await file.save(content, {
      resumable: false,
      preconditionOpts: { ifGenerationMatch: 0 },
      metadata: { contentType: "text/plain; charset=utf-8", cacheControl: "private, no-store" },
    });
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === 412)) throw error;
  }
}
