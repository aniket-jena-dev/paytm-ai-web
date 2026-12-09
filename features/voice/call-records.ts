import "server-only";

import { sql } from "drizzle-orm";
import { calls } from "@/db/schema";

export const simulatedCall = sql<boolean>`coalesce(${calls.extractedData}->>'simulated', '') = 'true'`;
