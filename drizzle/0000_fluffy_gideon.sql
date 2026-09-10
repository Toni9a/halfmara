CREATE TABLE "planner_progress" (
	"client_id" text PRIMARY KEY NOT NULL,
	"completed" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"notes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
