ALTER TABLE "weekly_progress" ADD COLUMN "routine_overrides" jsonb DEFAULT '{"moves":{},"replacements":{}}'::jsonb NOT NULL;
