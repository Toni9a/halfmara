CREATE TABLE IF NOT EXISTS health_daily (
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  local_date text NOT NULL, weight_kg real, resting_hr real, avg_hr real,
  active_calories real, calories real, protein_g real, carbs_g real, fat_g real,
  extra jsonb, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, local_date)
);
--> statement-breakpoint
ALTER TABLE health_workouts ADD COLUMN IF NOT EXISTS heart_rate_zones jsonb;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS chatgpt_data_tokens (
  id uuid PRIMARY KEY NOT NULL,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
--> statement-breakpoint
ALTER TABLE chatgpt_data_tokens ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'link';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS chatgpt_data_tokens_token_hash_idx ON chatgpt_data_tokens (token_hash);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS chatgpt_data_tokens_user_id_idx ON chatgpt_data_tokens (user_id);
