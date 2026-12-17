import { sql, type SQLWrapper } from "drizzle-orm";
import {
  check,
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").defaultRandom().primaryKey();
const created = () =>
  timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updated = () =>
  timestamp("updated_at", { withTimezone: true }).defaultNow().notNull();
export const role = pgEnum("organization_role", [
  "owner",
  "admin",
  "member",
  "viewer",
]);
export const channel = pgEnum("channel", ["voice", "whatsapp", "email", "sms"]);
export const user = pgTable("user", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: created(),
  updatedAt: updated(),
}).enableRLS();
export const organization = pgTable("organization", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  logo: text("logo"),
  metadata: text("metadata"),
  createdAt: created(),
}).enableRLS();
export const session = pgTable("session", {
  id: id(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: created(),
  updatedAt: updated(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: uuid("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  activeOrganizationId: uuid("active_organization_id").references(
    () => organization.id,
    { onDelete: "set null" },
  ),
}, (t) => [index("session_user_workspace_idx").on(t.userId, t.activeOrganizationId)]).enableRLS();
export const account = pgTable("account", {
  id: id(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: uuid("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", {
    withTimezone: true,
  }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
    withTimezone: true,
  }),
  scope: text("scope"),
  password: text("password"),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [index("account_user_idx").on(t.userId)]).enableRLS();
export const verification = pgTable("verification", {
  id: id(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [index("verification_identifier_idx").on(t.identifier)]).enableRLS();
export const member = pgTable(
  "member",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: role("role").default("member").notNull(),
    createdAt: created(),
  },
  (t) => [index("member_user_idx").on(t.userId), uniqueIndex("member_org_user_idx").on(t.organizationId, t.userId)],
).enableRLS();
export const notifications = pgTable("notifications", {
  id: id(),
  organizationId: uuid("organization_id").notNull(),
  userId: uuid("user_id").notNull(),
  eventKey: text("event_key").notNull(),
  event: jsonb("event").$type<import("@/features/notifications/events").InboxEvent>().notNull(),
  createdAt: created(),
  readAt: timestamp("read_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("notification_recipient_event_idx").on(t.organizationId, t.userId, t.eventKey),
  index("notification_inbox_idx").on(t.organizationId, t.userId, t.createdAt.desc(), t.id.desc()),
  index("notification_unread_idx").on(t.organizationId, t.userId).where(sql`${t.readAt} is null`),
  foreignKey({
    name: "notification_membership_fk", columns: [t.organizationId, t.userId],
    foreignColumns: [member.organizationId, member.userId],
  }).onDelete("cascade"),
]).enableRLS();

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: id(),
  organizationId: uuid("organization_id").notNull(),
  userId: uuid("user_id").notNull(),
  sessionId: uuid("session_id").notNull().references(() => session.id, { onDelete: "cascade" }),
  applicationKey: text("application_key").notNull(),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  preferences: jsonb("preferences").$type<import("@/features/notifications/events").Preferences>().notNull(),
  lastTestAt: timestamp("last_test_at", { withTimezone: true }),
  updatedAt: updated(),
}, (t) => [
  uniqueIndex("push_workspace_session_idx").on(t.organizationId, t.sessionId),
  index("push_session_idx").on(t.sessionId),
  foreignKey({
    name: "push_membership_fk", columns: [t.organizationId, t.userId],
    foreignColumns: [member.organizationId, member.userId],
  }).onDelete("cascade"),
]).enableRLS();

export const invitation = pgTable("invitation", {
  id: id(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: role("role"),
  status: text("status").notNull().default("pending"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  inviterId: uuid("inviter_id")
    .notNull()
    .references(() => user.id),
  createdAt: created(),
}).enableRLS();

export const invitationEmail = pgTable("invitation_email", {
  id: id(),
  invitationId: uuid("invitation_id").notNull().unique()
    .references(() => invitation.id, { onDelete: "cascade" }),
  workspaceName: text("workspace_name").notNull(),
  queuedAt: timestamp("queued_at", { withTimezone: true }),
  providerMessageId: text("provider_message_id"),
  failedAt: timestamp("failed_at", { withTimezone: true }),
  failureCode: text("failure_code"),
  createdAt: created(),
}).enableRLS();

export const agents = pgTable(
  "agents",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    name: text("name").notNull(),
    description: text("description"),
    agentType: text("agent_type").notNull(),
    systemPrompt: text("system_prompt"),
    firstMessage: text("first_message"),
    idleTimeoutSeconds: integer("idle_timeout_seconds"),
    supportedLanguages: jsonb("supported_languages"),
    llmConfiguration: jsonb("llm_configuration"),
    sttConfiguration: jsonb("stt_configuration"),
    ttsConfiguration: jsonb("tts_configuration"),
    extractionSchema: jsonb("extraction_schema"),
    toolConfiguration: jsonb("tool_configuration"),
    status: text("status").notNull().default("draft"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("agents_org_idx").on(t.organizationId),
    uniqueIndex("agents_org_id_idx").on(t.organizationId, t.id),
  ],
).enableRLS();
export const agentRevisions = pgTable(
  "agent_revisions",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    agentId: uuid("agent_id").notNull(),
    version: integer("version").notNull(),
    configuration: jsonb("configuration").notNull(),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("agent_revisions_agent_version_idx").on(
      t.organizationId,
      t.agentId,
      t.version,
    ),
    uniqueIndex("agent_revisions_tenant_agent_id_idx").on(
      t.organizationId,
      t.agentId,
      t.id,
    ),
    foreignKey({
      name: "agent_revisions_agent_tenant_fk",
      columns: [t.organizationId, t.agentId],
      foreignColumns: [agents.organizationId, agents.id],
    }),
  ],
).enableRLS();
export const workflows = pgTable(
  "workflows",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    name: text("name").notNull(),
    description: text("description"),
    triggerType: text("trigger_type"),
    definition: jsonb("definition"),
    version: integer("version").notNull().default(1),
    status: text("status").notNull().default("draft"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [uniqueIndex("workflows_org_id_idx").on(t.organizationId, t.id)],
).enableRLS();
export const campaigns = pgTable(
  "campaigns",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    name: text("name").notNull(),
    description: text("description"),
    product: text("product"),
    status: text("status").notNull().default("draft"),
    acquisitionSource: text("acquisition_source"),
    restrictToImports: boolean("restrict_to_imports").notNull().default(false),
    agentId: uuid("agent_id").references(() => agents.id),
    agentRevisionId: uuid("agent_revision_id"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    controlVersion: integer("control_version").default(0).notNull(),
    audienceFilters:
      jsonb("audience_filters").$type<
        import("@/features/leads/filters").AudienceFilters
      >(),
    workflowId: uuid("workflow_id").references(() => workflows.id),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("campaigns_org_idx").on(t.organizationId),
    check(
      "campaigns_window_order",
      sql`${t.startsAt} is null or ${t.endsAt} is null or ${t.startsAt} < ${t.endsAt}`,
    ),
    uniqueIndex("campaigns_org_id_idx").on(t.organizationId, t.id),
    foreignKey({
      name: "campaigns_agents_tenant_fk",
      columns: [t.organizationId, t.agentId],
      foreignColumns: [agents.organizationId, agents.id],
    }),
    foreignKey({
      name: "campaigns_revision_tenant_fk",
      columns: [t.organizationId, t.agentId, t.agentRevisionId],
      foreignColumns: [
        agentRevisions.organizationId,
        agentRevisions.agentId,
        agentRevisions.id,
      ],
    }),
    foreignKey({
      name: "campaigns_workflows_tenant_fk",
      columns: [t.organizationId, t.workflowId],
      foreignColumns: [workflows.organizationId, workflows.id],
    }),
  ],
).enableRLS();
// Keep the indexed expression identical in directory and campaign searches.
export function leadSearchText(t: { firstName: SQLWrapper; lastName: SQLWrapper; email: SQLWrapper; phone: SQLWrapper }) {
  return sql<string>`lower(${t.firstName} || ' ' || coalesce(${t.lastName}, '') || ' ' ||
    coalesce(${t.email}, '') || ' ' || coalesce(regexp_replace(${t.phone}, '[^0-9]', '', 'g'), ''))`;
}

export const leads = pgTable(
  "leads",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    firstName: text("first_name").notNull(),
    lastName: text("last_name"),
    phone: text("phone"),
    email: text("email"),
    preferredLanguage: text("preferred_language"),
    acquisitionSource: text("acquisition_source"),
    externalSourceId: text("external_source_id"),
    productInterest: text("product_interest"),
    status: text("status").notNull().default("new"),
    score: integer("score"),
    campaignId: uuid("campaign_id").references(() => campaigns.id),
    assignedUserId: uuid("assigned_user_id").references(() => user.id),
    substage: text("substage"),
    metadata: jsonb("metadata"),
    createdAt: created(),
    updatedAt: updated(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("leads_org_status_idx").on(t.organizationId, t.status),
    index("leads_active_search_idx").using("gin", sql`${leadSearchText(t)} gin_trgm_ops`).where(sql`${t.deletedAt} is null`),
    index("leads_org_digits_idx").on(t.organizationId, sql`regexp_replace(${t.phone}, '[^0-9]', '', 'g')`),
    index("leads_org_email_idx").on(t.organizationId, sql`lower(btrim(${t.email}))`),
    index("leads_active_recent_idx").on(t.organizationId, t.createdAt.desc(), t.id.desc()).where(sql`${t.deletedAt} is null`),
    index("leads_org_phone_idx").on(t.organizationId, t.phone),
    index("leads_org_created_idx").on(t.organizationId, t.createdAt),
    index("leads_campaign_idx").on(t.campaignId),
    uniqueIndex("leads_org_id_idx").on(t.organizationId, t.id),
    foreignKey({
      name: "leads_campaigns_tenant_fk",
      columns: [t.organizationId, t.campaignId],
      foreignColumns: [campaigns.organizationId, campaigns.id],
    }),
  ],
).enableRLS();
export const leadActivities = pgTable("lead_activities", {
  id: id(),
  organizationId: uuid("organization_id").notNull(),
  leadId: uuid("lead_id").notNull(),
  actorId: uuid("actor_id").references(() => user.id, { onDelete: "set null" }),
  kind: text("kind").notNull(),
  detail: text("detail").notNull(),
  createdAt: created(),
}, t => [
  foreignKey({ name: "lead_activity_tenant_fk", columns: [t.organizationId, t.leadId],
    foreignColumns: [leads.organizationId, leads.id] }),
  index("lead_activity_time_idx").on(t.organizationId, t.leadId, t.createdAt),
]).enableRLS();

export const campaignPreviewLeads = pgTable(
  "campaign_preview_leads",
  {
    id: id(),
    organizationId: uuid("organization_id").notNull(),
    campaignId: uuid("campaign_id").notNull(),
    leadId: uuid("lead_id").notNull(),
    result: text("result"),
  },
  (t) => [
    uniqueIndex("preview_campaign_lead_idx").on(
      t.organizationId,
      t.campaignId,
      t.leadId,
    ),
    index("preview_lead_idx").on(t.organizationId, t.leadId),
    index("preview_progress_idx").on(t.organizationId, t.campaignId, t.result),
    index("preview_pending_idx").on(t.organizationId, t.campaignId, t.id).where(sql`${t.result} is null`),
    foreignKey({
      name: "preview_campaign_tenant_fk",
      columns: [t.organizationId, t.campaignId],
      foreignColumns: [campaigns.organizationId, campaigns.id],
    }),
    foreignKey({
      name: "preview_lead_tenant_fk",
      columns: [t.organizationId, t.leadId],
      foreignColumns: [leads.organizationId, leads.id],
    }),
  ],
).enableRLS();
export const contactImports = pgTable(
  "contact_imports",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    operatorId: uuid("operator_id")
      .notNull()
      .references(() => user.id),
    filename: text("filename").notNull(),
    sheet: text("sheet").notNull(),
    imported: integer("imported").notNull(),
    duplicate: integer("duplicate").notNull(),
    review: integer("review").notNull(),
    createdAt: created(),
  },
  (t) => [
    index("contact_imports_org_created_idx").on(t.organizationId, t.createdAt),
  ],
).enableRLS();
export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id),
    agentId: uuid("agent_id").references(() => agents.id),
    channel: channel("channel").notNull(),
    status: text("status").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    summary: text("summary"),
    metadata: jsonb("metadata"),
  },
  (t) => [
    uniqueIndex("conversations_org_id_idx").on(t.organizationId, t.id),
    foreignKey({
      name: "conversations_leads_tenant_fk",
      columns: [t.organizationId, t.leadId],
      foreignColumns: [leads.organizationId, leads.id],
    }),
    foreignKey({
      name: "conversations_agents_tenant_fk",
      columns: [t.organizationId, t.agentId],
      foreignColumns: [agents.organizationId, agents.id],
    }),
    index("conversations_org_started_idx").on(t.organizationId, t.startedAt),
  ],
).enableRLS();
export const messages = pgTable("messages", {
  id: id(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => conversations.id),
  direction: text("direction").notNull(),
  senderType: text("sender_type").notNull(),
  messageType: text("message_type").notNull(),
  content: text("content"),
  externalMessageId: text("external_message_id"),
  deliveryStatus: text("delivery_status"),
  metadata: jsonb("metadata"),
  createdAt: created(),
}).enableRLS();
export const calls = pgTable(
  "calls",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    leadId: uuid("lead_id").references(() => leads.id),
    conversationId: uuid("conversation_id").references(() => conversations.id),
    agentId: uuid("agent_id").references(() => agents.id),
    campaignId: uuid("campaign_id").references(() => campaigns.id),
    direction: text("direction").notNull(),
    kind: text("kind").notNull().default("production"),
    testConfiguration: jsonb("test_configuration"),
    testExpiresAt: timestamp("test_expires_at", { withTimezone: true }),
    status: text("status").notNull(),
    externalCallId: text("external_call_id"),
    duration: integer("duration"),
    recordingObjectKey: text("recording_object_key"),
    shareDigest: text("share_digest"),
    shareExpiresAt: timestamp("share_expires_at", { withTimezone: true }),
    transcript: jsonb("transcript"),
    summary: text("summary"),
    sentiment: text("sentiment"),
    extractedData: jsonb("extracted_data"),
    outcome: text("outcome"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      name: "calls_leads_tenant_fk",
      columns: [t.organizationId, t.leadId],
      foreignColumns: [leads.organizationId, leads.id],
    }),
    foreignKey({
      name: "calls_conversations_tenant_fk",
      columns: [t.organizationId, t.conversationId],
      foreignColumns: [conversations.organizationId, conversations.id],
    }),
    foreignKey({
      name: "calls_agents_tenant_fk",
      columns: [t.organizationId, t.agentId],
      foreignColumns: [agents.organizationId, agents.id],
    }),
    foreignKey({
      name: "calls_campaigns_tenant_fk",
      columns: [t.organizationId, t.campaignId],
      foreignColumns: [campaigns.organizationId, campaigns.id],
    }),
    index("calls_recent_idx").on(t.organizationId, sql`coalesce(${t.startedAt}, ${t.endedAt}, ((${t.testExpiresAt} at time zone 'UTC') - interval '15 minutes') at time zone 'UTC') desc nulls last`, t.id.desc()),
    index("calls_org_ended_idx").on(t.organizationId, t.endedAt),
    index("calls_lead_time_idx").on(t.organizationId, t.leadId, t.startedAt),
    index("calls_simulation_idx").on(t.organizationId, t.campaignId, t.leadId).where(sql`${t.kind} = 'phone_test'`),
    uniqueIndex("calls_share_digest_idx").on(t.shareDigest).where(sql`${t.shareDigest} is not null`),
  ],
).enableRLS();
export const workflowRuns = pgTable("workflow_runs", {
  id: id(),
  workflowId: uuid("workflow_id")
    .notNull()
    .references(() => workflows.id),
  leadId: uuid("lead_id").references(() => leads.id),
  workflowVersion: integer("workflow_version").notNull(),
  status: text("status").notNull(),
  context: jsonb("context"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  errorDetails: jsonb("error_details"),
}).enableRLS();
export const integrations = pgTable("integrations", {
  id: id(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organization.id),
  provider: text("provider").notNull(),
  type: text("type").notNull(),
  configuration: jsonb("configuration"),
  secretReference: text("secret_reference"),
  status: text("status").notNull().default("disconnected"),
  createdAt: created(),
  updatedAt: updated(),
}).enableRLS();
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: id(),
    organizationId: uuid("organization_id").references(() => organization.id),
    provider: text("provider").notNull(),
    externalEventId: text("external_event_id").notNull(),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").notNull(),
    status: text("status").notNull(),
    attempts: integer("attempts").notNull().default(0),
    receivedAt: created(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("webhook_provider_event_idx").on(t.provider, t.externalEventId),
  ],
).enableRLS();
export const conversions = pgTable(
  "conversions",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id),
    campaignId: uuid("campaign_id").references(() => campaigns.id),
    type: text("type").notNull(),
    externalEventId: text("external_event_id"),
    verificationStatus: text("verification_status").notNull(),
    attributionMetadata: jsonb("attribution_metadata"),
    createdAt: created(),
  },
  (t) => [
    foreignKey({
      name: "conversions_leads_tenant_fk",
      columns: [t.organizationId, t.leadId],
      foreignColumns: [leads.organizationId, leads.id],
    }),
    foreignKey({
      name: "conversions_campaigns_tenant_fk",
      columns: [t.organizationId, t.campaignId],
      foreignColumns: [campaigns.organizationId, campaigns.id],
    }),
    index("conversions_lead_time_idx").on(t.organizationId, t.leadId, t.createdAt),
    index("conversions_org_created_idx").on(t.organizationId, t.createdAt),
    uniqueIndex("conversions_org_event_idx").on(
      t.organizationId,
      t.externalEventId,
    ),
  ],
).enableRLS();
export const doNotCall = pgTable("do_not_call", {
  id: id(),
  organizationId: uuid("organization_id").notNull().references(() => organization.id),
  phone: text("phone").notNull(),
  recordedBy: uuid("recorded_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: created(),
}, t => [
  uniqueIndex("do_not_call_org_phone_idx").on(t.organizationId, t.phone),
  check("do_not_call_e164", sql`${t.phone} ~ '^[+][1-9][0-9]{7,14}$'`),
]).enableRLS();

export const communicationConsents = pgTable(
  "communication_consents",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id),
    channel: channel("channel").notNull(),
    purpose: text("purpose").notNull(),
    status: text("status").notNull(),
    source: text("source").notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      name: "communication_consents_leads_tenant_fk",
      columns: [t.organizationId, t.leadId],
      foreignColumns: [leads.organizationId, leads.id],
    }),
    index("consents_org_lead_idx").on(t.organizationId, t.leadId),
  ],
).enableRLS();
