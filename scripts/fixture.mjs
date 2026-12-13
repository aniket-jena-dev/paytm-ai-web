import { createHmac, randomUUID } from "node:crypto";
import pg from "pg";

export function fixtureProof(nonce, env = process.env) {
  const url = new URL(env.DATABASE_URL);
  if (env.PAI_CLOUD_SQL !== undefined || env.VERCEL || !/^[a-f0-9]{64}$/.test(env.PAI_FIXTURE_TOKEN ?? "") ||
      !["postgres:", "postgresql:"].includes(url.protocol) || url.search || url.hash ||
      !["localhost", "127.0.0.1"].includes(url.hostname) || Number(url.port) < 10000 ||
      !/^\/(qa|pai_test|pai_qa)$/.test(url.pathname)) throw Error("Disposable test database required");
  return createHmac("sha256", env.PAI_FIXTURE_TOKEN).update(nonce + ":" + url.href).digest("hex");
}

export async function verifyFixture(base = undefined) {
  const nonce = randomUUID();
  const proof = fixtureProof(nonce);
  const url = new URL(process.env.DATABASE_URL);
  const db = new pg.Client({ connectionString: url.href, connectionTimeoutMillis: 3000 });
  try {
    await db.connect();
    const { rows: [actual] } = await db.query("select current_database() as name, inet_server_port() as port");
    if (actual.name !== url.pathname.slice(1) || String(actual.port) !== url.port) throw Error("Unsafe database target");
  } finally { await db.end(); }
  if (base) {
    if (base.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(base.hostname)) throw Error("Local fixture app required");
    const r = await fetch(new URL("/api/internal/fixture", base), { method: "POST", body: nonce, redirect: "error" });
    if (!r.ok || await r.text() !== proof) throw Error("Fixture environment mismatch");
  }
}
