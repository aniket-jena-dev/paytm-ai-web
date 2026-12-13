import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { verifyFixture } from "./fixture.mjs";
import { Pool } from "pg";
import {
  agents, calls, campaigns, communicationConsents, conversations,
  conversions, leads, messages, organization,
} from "../db/schema";

const databaseUrl = process.env.DATABASE_URL;
const slug = process.argv[2];

async function seed() {
  if (!databaseUrl || !slug?.startsWith("demo-")) {
    throw new Error("Set DATABASE_URL and pass the slug of a dedicated workspace beginning with demo-.");
  }
  await verifyFixture();
  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool);
  try {
    await db.transaction(async (tx) => {
      const [workspace] = await tx.select().from(organization).where(eq(organization.slug, slug)).for("update");
      if (!workspace) throw new Error("Demo workspace does not exist. Create it in PAI (Paytm AI) first.");
      const organizationId = workspace.id;
      const [existing] = await tx.select({
        seeded: sql<boolean>`${leads.metadata}->>'fixture' = 'onboarding-demo-v1'`,
      }).from(leads).where(eq(leads.organizationId, organizationId)).limit(1);
      if (existing) {
        if (existing.seeded) { console.log("Demo workspace is already seeded."); return; }
        throw new Error("Seed into an empty demo workspace.");
      }

      const [agent] = await tx.insert(agents).values({
        organizationId, name: "Onboarding support", agentType: "outbound",
        status: "draft", supportedLanguages: ["en", "hi"],
        firstMessage: "Hi, I’m an AI onboarding assistant. Is now a good time to talk?",
      }).returning({ id: agents.id });
      const [campaign] = await tx.insert(campaigns).values({
        organizationId, name: "Demat onboarding demo", product: "demat",
        acquisitionSource: "demo", agentId: agent.id, status: "draft",
      }).returning({ id: campaigns.id });

      const samples = [
        ["Riya", "Demat", "onboarding_completed"],
        ["Kabir", "Digital gold", "qualified"],
        ["Meera", "Mutual funds", "contacted"],
        ["Arjun", "Stocks", "new"],
        ["Asha", "Digital silver", "onboarding_started"],
      ];
      const metadata = { simulated: true, fixture: "onboarding-demo-v1" };
      const now = Date.now();
      const entries = await tx.insert(leads).values(samples.map(([firstName, productInterest, status], index) => ({
        organizationId, firstName, lastName: "Demo", productInterest, status,
        acquisitionSource: "Demo form", preferredLanguage: index % 2 ? "hi" : "en",
        campaignId: productInterest === "Demat" ? campaign.id : null,
        createdAt: new Date(now - (index + 1) * 86_400_000),
        metadata,
      }))).returning({ id: leads.id, campaignId: leads.campaignId, createdAt: leads.createdAt });
      const sample = entries.find((lead) => lead.campaignId === campaign.id);
      if (!sample) throw new Error("Demat lead was not created.");
      const startedAt = new Date(sample.createdAt.getTime() + 15 * 60_000);
      const endedAt = new Date(startedAt.getTime() + 96_000);
      const [voice, whatsapp] = await tx.insert(conversations).values([
        { organizationId, leadId: sample.id, agentId: agent.id, channel: "voice", status: "closed", startedAt, endedAt, summary: "Sample lead requested the onboarding checklist.", metadata },
        { organizationId, leadId: sample.id, channel: "whatsapp", status: "closed", startedAt: endedAt, summary: "A synthetic checklist follow-up was recorded.", metadata },
      ]).returning({ id: conversations.id });
      await tx.insert(calls).values({
        organizationId, leadId: sample.id, agentId: agent.id, campaignId: campaign.id,
        conversationId: voice.id, direction: "outbound", status: "completed", duration: 96,
        startedAt, endedAt, extractedData: { ...metadata, requestedFollowUp: true },
      });
      await tx.insert(messages).values({
        conversationId: whatsapp.id, direction: "outbound", senderType: "assistant",
        messageType: "text", content: "Demo checklist follow-up.", deliveryStatus: "delivered",
        createdAt: endedAt, metadata,
      });
      await tx.insert(communicationConsents).values((["voice", "whatsapp"] as const).map((channel) => ({
        organizationId, leadId: sample.id, channel, purpose: "onboarding",
        status: "granted", source: "synthetic_demo_form", grantedAt: sample.createdAt,
      })));
      await tx.insert(conversions).values({
        organizationId, leadId: sample.id, campaignId: campaign.id, type: "demat_onboarding",
        verificationStatus: "simulated", attributionMetadata: metadata, createdAt: new Date(now),
      });
      console.log("Created five synthetic leads and one simulated onboarding journey.");
    });
  } finally {
    await pool.end();
  }
}

seed().catch((error: unknown) => {
  console.error(error instanceof Error && !("code" in error) ? error.message : "Demo seed failed.");
  process.exitCode = 1;
});
