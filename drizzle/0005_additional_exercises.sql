ALTER TABLE "weekly_progress" ADD COLUMN "additional_exercises" jsonb DEFAULT '{}'::jsonb NOT NULL;
