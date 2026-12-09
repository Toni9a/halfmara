ALTER TABLE weekly_progress ADD COLUMN IF NOT EXISTS weight_logged_at jsonb DEFAULT '{}'::jsonb NOT NULL;
