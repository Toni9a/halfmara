ALTER TABLE "app_users" ADD COLUMN IF NOT EXISTS "public_slug" text;--> statement-breakpoint
ALTER TABLE "app_users" ADD COLUMN IF NOT EXISTS "is_public" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_users_public_slug_idx" ON "app_users" USING btree ("public_slug");
