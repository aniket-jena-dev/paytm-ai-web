import "server-only";
import { Connector, AuthTypes } from "@google-cloud/cloud-sql-connector";
import { getVercelOidcToken } from "@vercel/oidc";
import { IdentityPoolClient } from "google-auth-library";
import { Pool, type PoolClient } from "pg";
import { z } from "zod";

const config = z.strictObject({
  instance: z.string().regex(/^[a-z0-9-]+:asia-south1:[a-z0-9-]+$/),
  database: z.string().regex(/^[a-z0-9_]+$/),
  serviceAccount: z.string().regex(/^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/),
  audience: z.string().regex(/^\/\/iam\.googleapis\.com\/projects\/\d+\/locations\/global\/workloadIdentityPools\/[\w-]+\/providers\/[\w-]+$/),
});

type Connected = Parameters<Pool["connect"]>[0];

// pg routes both query() and checked-out transactions through connect(). Wait for
// the first request to get a Vercel identity. Build workers have no runtime token.
class CloudPool extends Pool {
  private ready?: Promise<void>;
  constructor(private readonly target: z.infer<typeof config>) {
    super({ database: target.database, user: target.serviceAccount.replace(".gserviceaccount.com", ""),
      max: 4, connectionTimeoutMillis: 10000, idleTimeoutMillis: 15000, maxLifetimeSeconds: 1800 });
    this.on("error", () => console.error("Cloud SQL idle connection closed"));
  }

  private async initialize() {
    const { audience, serviceAccount, instance } = this.target;
    const auth = new IdentityPoolClient({
      audience, type: "external_account", subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
      token_url: "https://sts.googleapis.com/v1/token",
      service_account_impersonation_url: "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/" +
        serviceAccount + ":generateAccessToken",
      subject_token_supplier: { getSubjectToken: () => getVercelOidcToken() },
    });
    const connector = new Connector({ auth });
    try {
      const options = await connector.getOptions({ instanceConnectionName: instance, authType: AuthTypes.IAM });
      Object.assign(this.options, options);
    } catch (error) {
      connector.close();
      this.ready = undefined;
      const code = error instanceof Error && "code" in error ? String(error.code) : "unknown";
      console.error("Cloud SQL connection initialization failed", code.slice(0, 40));
      throw new Error("Database connection unavailable");
    }
  }

  override connect(): Promise<PoolClient>;
  override connect(callback: Connected): void;
  override connect(callback?: Connected) {
    const ready = this.ready ??= this.initialize();
    if (!callback) return ready.then(() => super.connect());
    void ready.then(() => super.connect(callback), (error: Error) => callback(error, undefined, () => {}));
  }
}

export function cloudPool(value: string) {
  return new CloudPool(config.parse(JSON.parse(value)));
}
