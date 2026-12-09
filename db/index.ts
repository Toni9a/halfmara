import { neon } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL is not configured");
    this.name = "DatabaseNotConfiguredError";
  }
}

let database: ReturnType<typeof createDb> | null = null;
let schemaSetup: Promise<void> | null = null;

function createDb() {
  const url = process.env.DATABASE_URL;

  if (!url) {
    throw new DatabaseNotConfiguredError();
  }

  return drizzle(neon(url), { schema });
}

export function getDb() {
  if (!database) {
    database = createDb();
  }

  return database;
}

export function ensureDatabaseSchema() {
  if (!schemaSetup) {
    schemaSetup = (async () => {
      const db = getDb();

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS app_users (
          id uuid PRIMARY KEY NOT NULL,
          name text NOT NULL,
          normalized_name text NOT NULL,
          pin_hash text NOT NULL,
          failed_attempts integer DEFAULT 0 NOT NULL,
          locked_until timestamp with time zone,
          created_at timestamp with time zone DEFAULT now() NOT NULL
        )
      `);

      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS app_users_normalized_name_idx
          ON app_users (normalized_name)
      `);

      await db.execute(sql`
        ALTER TABLE app_users
          ADD COLUMN IF NOT EXISTS public_slug text,
          ADD COLUMN IF NOT EXISTS is_public boolean DEFAULT false NOT NULL
      `);

      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS app_users_public_slug_idx
          ON app_users (public_slug)
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS app_sessions (
          token_hash text PRIMARY KEY NOT NULL,
          user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
          expires_at timestamp with time zone NOT NULL,
          created_at timestamp with time zone DEFAULT now() NOT NULL
        )
      `);

      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS app_sessions_user_id_idx
          ON app_sessions (user_id)
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS user_progress (
          user_id uuid PRIMARY KEY NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
          completed jsonb DEFAULT '{}'::jsonb NOT NULL,
          notes jsonb DEFAULT '{}'::jsonb NOT NULL,
          updated_at timestamp with time zone DEFAULT now() NOT NULL
        )
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS weekly_progress (
          user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
          week_start text NOT NULL,
          completed jsonb DEFAULT '{}'::jsonb NOT NULL,
          notes jsonb DEFAULT '{}'::jsonb NOT NULL,
          updated_at timestamp with time zone DEFAULT now() NOT NULL,
          PRIMARY KEY (user_id, week_start)
        )
      `);

      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS weekly_progress_user_updated_idx
          ON weekly_progress (user_id, updated_at)
      `);

      await db.execute(sql`
        ALTER TABLE weekly_progress
          ADD COLUMN IF NOT EXISTS weights jsonb DEFAULT '{}'::jsonb NOT NULL
      `);

      await db.execute(sql`
        ALTER TABLE weekly_progress
          ADD COLUMN IF NOT EXISTS weight_logged_at jsonb DEFAULT '{}'::jsonb NOT NULL
      `);

      await db.execute(sql`
        ALTER TABLE weekly_progress
          ADD COLUMN IF NOT EXISTS exercise_selections jsonb DEFAULT '{}'::jsonb NOT NULL
      `);

      await db.execute(sql`
        ALTER TABLE weekly_progress
          ADD COLUMN IF NOT EXISTS additional_exercises jsonb DEFAULT '{}'::jsonb NOT NULL
      `);

      await db.execute(sql`
        ALTER TABLE weekly_progress
          ADD COLUMN IF NOT EXISTS routine_overrides jsonb DEFAULT '{"moves":{},"replacements":{}}'::jsonb NOT NULL
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS planner_progress (
          client_id text PRIMARY KEY NOT NULL,
          completed jsonb DEFAULT '{}'::jsonb NOT NULL,
          notes jsonb DEFAULT '{}'::jsonb NOT NULL,
          updated_at timestamp with time zone DEFAULT now() NOT NULL
        )
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS health_sync_tokens (
          id uuid PRIMARY KEY NOT NULL,
          user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
          token_hash text NOT NULL,
          label text DEFAULT 'iPhone Shortcut' NOT NULL,
          created_at timestamp with time zone DEFAULT now() NOT NULL,
          last_used_at timestamp with time zone,
          revoked_at timestamp with time zone
        )
      `);

      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS health_sync_tokens_token_hash_idx
          ON health_sync_tokens (token_hash)
      `);

      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS health_sync_tokens_user_id_idx
          ON health_sync_tokens (user_id)
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS chatgpt_data_tokens (
          id uuid PRIMARY KEY NOT NULL,
          user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
          token_hash text NOT NULL,
          created_at timestamp with time zone DEFAULT now() NOT NULL,
          last_used_at timestamp with time zone,
          revoked_at timestamp with time zone
        )
      `);

      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS chatgpt_data_tokens_token_hash_idx
          ON chatgpt_data_tokens (token_hash)
      `);

      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS chatgpt_data_tokens_user_id_idx
          ON chatgpt_data_tokens (user_id)
      `);

      await db.execute(sql`
        ALTER TABLE chatgpt_data_tokens
          ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'link'
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS health_daily (
          user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
          local_date text NOT NULL, weight_kg real, resting_hr real, avg_hr real,
          active_calories real, calories real, protein_g real, carbs_g real, fat_g real,
          extra jsonb, updated_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (user_id, local_date)
        )
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS health_workouts (
          id uuid PRIMARY KEY NOT NULL,
          user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
          dedupe_key text NOT NULL,
          client_workout_id text,
          workout_type text NOT NULL,
          local_date text NOT NULL,
          started_at timestamp with time zone NOT NULL,
          ended_at timestamp with time zone NOT NULL,
          duration_seconds integer NOT NULL,
          distance_meters integer,
          active_calories integer,
          source_app text NOT NULL,
          average_heart_rate integer,
          maximum_heart_rate integer,
          match_status text NOT NULL,
          match_key text,
          matched_task_ids jsonb DEFAULT '[]'::jsonb NOT NULL,
          match_confidence integer DEFAULT 0 NOT NULL,
          match_reason text NOT NULL,
          raw_payload jsonb NOT NULL,
          created_at timestamp with time zone DEFAULT now() NOT NULL,
          updated_at timestamp with time zone DEFAULT now() NOT NULL
        )
      `);

      await db.execute(sql`ALTER TABLE health_workouts ADD COLUMN IF NOT EXISTS heart_rate_zones jsonb`);
      await db.execute(sql`ALTER TABLE health_workouts ADD COLUMN IF NOT EXISTS private_archive boolean NOT NULL DEFAULT false`);

      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS health_workouts_user_dedupe_idx
          ON health_workouts (user_id, dedupe_key)
      `);

      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS health_workouts_user_started_idx
          ON health_workouts (user_id, started_at DESC)
      `);
    })()
      .then(() => undefined)
      .catch((error) => {
        schemaSetup = null;
        throw error;
      });
  }

  return schemaSetup;
}
