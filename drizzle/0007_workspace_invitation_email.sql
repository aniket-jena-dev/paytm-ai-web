CREATE TABLE "invitation_email" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invitation_id" uuid NOT NULL,
	"workspace_name" text NOT NULL,
	"queued_at" timestamp with time zone,
	"provider_message_id" text,
	"failed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitation_email_invitation_id_unique" UNIQUE("invitation_id")
);
--> statement-breakpoint
ALTER TABLE "invitation_email" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "invitation_email" ADD CONSTRAINT "invitation_email_invitation_id_invitation_id_fk" FOREIGN KEY ("invitation_id") REFERENCES "public"."invitation"("id") ON DELETE cascade ON UPDATE no action;