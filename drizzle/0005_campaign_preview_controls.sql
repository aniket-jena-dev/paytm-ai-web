CREATE TABLE "campaign_preview_leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"lead_id" uuid NOT NULL,
	"result" text
);
--> statement-breakpoint
ALTER TABLE "campaign_preview_leads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "control_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "audience_filters" jsonb;--> statement-breakpoint
ALTER TABLE "campaign_preview_leads" ADD CONSTRAINT "preview_campaign_tenant_fk" FOREIGN KEY ("organization_id","campaign_id") REFERENCES "public"."campaigns"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_preview_leads" ADD CONSTRAINT "preview_lead_tenant_fk" FOREIGN KEY ("organization_id","lead_id") REFERENCES "public"."leads"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "preview_campaign_lead_idx" ON "campaign_preview_leads" USING btree ("organization_id","campaign_id","lead_id");--> statement-breakpoint
CREATE INDEX "preview_progress_idx" ON "campaign_preview_leads" USING btree ("organization_id","campaign_id","result");--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_window_order" CHECK ("campaigns"."starts_at" is null or "campaigns"."ends_at" is null or "campaigns"."starts_at" < "campaigns"."ends_at");