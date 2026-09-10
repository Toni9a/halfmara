CREATE TABLE IF NOT EXISTS "weekly_progress" (
	"user_id" uuid NOT NULL,
	"week_start" text NOT NULL,
	"completed" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"notes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weekly_progress_user_id_week_start_pk" PRIMARY KEY("user_id","week_start"),
	CONSTRAINT "weekly_progress_user_id_app_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_users"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "weekly_progress_user_updated_idx" ON "weekly_progress" USING btree ("user_id","updated_at");
