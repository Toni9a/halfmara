ALTER TABLE health_workouts ADD COLUMN IF NOT EXISTS private_archive boolean NOT NULL DEFAULT false;
