CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX "leads_active_search_idx" ON "leads" USING gin (lower("first_name" || ' ' || coalesce("last_name", '') || ' ' ||
    coalesce("email", '') || ' ' || coalesce(regexp_replace("phone", '[^0-9]', '', 'g'), '')) gin_trgm_ops) WHERE "leads"."deleted_at" is null;
