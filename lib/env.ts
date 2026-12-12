import { z } from "zod";

const serverEnvironment = z.object({
  DATABASE_URL: z.string().url().optional(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
});

export function getServerEnvironment() {
  return serverEnvironment.parse(process.env);
}
