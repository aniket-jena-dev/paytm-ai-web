import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { cloudPool } from "./cloud-sql";
import * as schema from "./schema";

function databasePool() {
  if (process.env.PAI_CLOUD_SQL !== undefined) return cloudPool(process.env.PAI_CLOUD_SQL);
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Database configuration required");

  // Keep one pool across Next development module reloads. Never reuse it
  // when the developer switches between the proxy and a test database.
  const local = globalThis as typeof globalThis & { paiDevPool?: Pool };
  const dev = process.env.NODE_ENV === "development";
  if (dev && local.paiDevPool?.options.connectionString === connectionString) return local.paiDevPool;
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 5_000 });
  // An idle proxy connection can close independently of the current request.
  pool.on("error", () => console.error("Idle PostgreSQL connection closed"));
  if (dev) {
    void local.paiDevPool?.end();
    local.paiDevPool = pool;
  }
  return pool;
}

export const db = drizzle(databasePool(), { schema });
