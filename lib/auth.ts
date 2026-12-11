import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink, organization } from "better-auth/plugins";
import { defaultAc, defaultRoles } from "better-auth/plugins/organization/access";
import { db } from "@/db";
import { getServerEnvironment } from "@/lib/env";
import { captureInviteSignInToken } from "@/features/settings/invite-sign-in-token";

const env = getServerEnvironment();
type AuthTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export const createPaiAuth = (database: typeof db | AuthTransaction = db) => betterAuth({
  appName: "PAI (Paytm AI)",
  database: drizzleAdapter(database, { provider: "pg" }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  logger: {
    level: "warn",
    log(level) {
      // The library can include database bindings and credentials in nested errors.
      if (level === "error") console.error("PAI authentication service error");
      else if (level === "warn") console.warn("PAI authentication service warning");
    },
  },
  emailAndPassword: { enabled: true },
  // Workspace Settings owns these operations so they all share the same role rules and transaction lock.
  disabledPaths: [
    "/sign-in/magic-link",
    "/magic-link/verify",
    "/organization/update",
    "/organization/delete",
    "/organization/update-member-role",
    "/organization/remove-member",
    "/organization/leave",
    "/organization/list-members",
    "/organization/invite-member",
    "/organization/accept-invitation",
    "/organization/reject-invitation",
    "/organization/cancel-invitation",
    "/organization/get-invitation",
    "/organization/list-invitations",
    "/organization/list-user-invitations",
    "/organization/get-full-organization",
  ],
  advanced: { database: { generateId: "uuid" } },
  plugins: [
    organization({ roles: { ...defaultRoles, viewer: defaultAc.newRole({}) } }),
    magicLink({ expiresIn: 60, storeToken: "hashed", sendMagicLink: captureInviteSignInToken }),
  ],
});
export const auth = createPaiAuth();
