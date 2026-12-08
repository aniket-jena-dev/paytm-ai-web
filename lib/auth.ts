import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { defaultAc, defaultRoles } from "better-auth/plugins/organization/access";
import { db } from "@/db";
import { getServerEnvironment } from "@/lib/env";

const env = getServerEnvironment();
export const auth = betterAuth({
  appName: "PAI (Paytm AI)",
  database: drizzleAdapter(db, { provider: "pg" }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  emailAndPassword: { enabled: true },
  advanced: { database: { generateId: "uuid" } },
  plugins: [organization({ roles: { ...defaultRoles, viewer: defaultAc.newRole({}) } })],
});
