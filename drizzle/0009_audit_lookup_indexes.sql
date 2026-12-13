ALTER TABLE "invitation_email" ADD COLUMN "failure_code" text;--> statement-breakpoint
CREATE INDEX "calls_recent_idx" ON "calls" USING btree ("organization_id",coalesce("started_at", "ended_at", (("test_expires_at" at time zone 'UTC') - interval '15 minutes') at time zone 'UTC') desc nulls last,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "preview_lead_idx" ON "campaign_preview_leads" USING btree ("organization_id","lead_id");--> statement-breakpoint
CREATE INDEX "conversions_lead_time_idx" ON "conversions" USING btree ("organization_id","lead_id","created_at");--> statement-breakpoint
CREATE INDEX "leads_org_digits_idx" ON "leads" USING btree ("organization_id",regexp_replace("phone", '[^0-9]', '', 'g'));--> statement-breakpoint
CREATE INDEX "leads_org_email_idx" ON "leads" USING btree ("organization_id",lower(btrim("email")));--> statement-breakpoint
CREATE INDEX "leads_active_recent_idx" ON "leads" USING btree ("organization_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "leads"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "member_user_idx" ON "member" USING btree ("user_id");