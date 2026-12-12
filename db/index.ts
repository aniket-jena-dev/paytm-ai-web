import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { cloudPool } from "./cloud-sql";
import * as schema from "./schema";

const pool = process.env.PAI_CLOUD_SQL !== undefined ? cloudPool(process.env.PAI_CLOUD_SQL)
  : new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5_000 });
if (!process.env.PAI_CLOUD_SQL && !process.env.DATABASE_URL) throw new Error("Database configuration required");
export const db = drizzle(pool, { schema });
