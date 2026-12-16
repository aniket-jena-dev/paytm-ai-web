CREATE INDEX "account_user_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "calls_simulation_idx" ON "calls" USING btree ("organization_id","campaign_id","lead_id") WHERE "calls"."kind" = 'phone_test';--> statement-breakpoint
CREATE INDEX "preview_pending_idx" ON "campaign_preview_leads" USING btree ("organization_id","campaign_id","id") WHERE "campaign_preview_leads"."result" is null;--> statement-breakpoint
CREATE INDEX "session_user_workspace_idx" ON "session" USING btree ("user_id","active_organization_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");