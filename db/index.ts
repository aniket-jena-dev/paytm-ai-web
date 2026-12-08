import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getServerEnvironment } from "@/lib/env";
import * as schema from "./schema";

export const db = drizzle(new Pool({ connectionString: getServerEnvironment().DATABASE_URL }), { schema });
