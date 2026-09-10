import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { AdditionalExercises } from "@/lib/exercise-library";
import type { RoutineOverrides } from "@/lib/routine-ai";

export const users = pgTable(
  "app_users",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    pinHash: text("pin_hash").notNull(),
    publicSlug: text("public_slug"),
    isPublic: boolean("is_public").notNull().default(false),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("app_users_normalized_name_idx").on(table.normalizedName),
    uniqueIndex("app_users_public_slug_idx").on(table.publicSlug),
  ],
);

export const sessions = pgTable(
  "app_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("app_sessions_user_id_idx").on(table.userId)],
);

export const userProgress = pgTable("user_progress", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  completed: jsonb("completed")
    .$type<Record<string, boolean>>()
    .notNull()
    .default({}),
  notes: jsonb("notes")
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const weeklyProgress = pgTable(
  "weekly_progress",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    weekStart: text("week_start").notNull(),
    completed: jsonb("completed")
      .$type<Record<string, boolean>>()
      .notNull()
      .default({}),
    notes: jsonb("notes")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    weights: jsonb("weights")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    exerciseSelections: jsonb("exercise_selections")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    additionalExercises: jsonb("additional_exercises")
      .$type<AdditionalExercises>()
      .notNull()
      .default({}),
    routineOverrides: jsonb("routine_overrides")
      .$type<RoutineOverrides>()
      .notNull()
      .default({ moves: {}, replacements: {} }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.weekStart] }),
    index("weekly_progress_user_updated_idx").on(
      table.userId,
      table.updatedAt,
    ),
  ],
);

export const healthSyncTokens = pgTable(
  "health_sync_tokens",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    label: text("label").notNull().default("iPhone Shortcut"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("health_sync_tokens_token_hash_idx").on(table.tokenHash),
    index("health_sync_tokens_user_id_idx").on(table.userId),
  ],
);

export const healthWorkouts = pgTable(
  "health_workouts",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    dedupeKey: text("dedupe_key").notNull(),
    clientWorkoutId: text("client_workout_id"),
    workoutType: text("workout_type").notNull(),
    localDate: text("local_date").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }).notNull(),
    durationSeconds: integer("duration_seconds").notNull(),
    distanceMeters: integer("distance_meters"),
    activeCalories: integer("active_calories"),
    sourceApp: text("source_app").notNull(),
    averageHeartRate: integer("average_heart_rate"),
    maximumHeartRate: integer("maximum_heart_rate"),
    matchStatus: text("match_status").notNull(),
    matchKey: text("match_key"),
    matchedTaskIds: jsonb("matched_task_ids")
      .$type<string[]>()
      .notNull()
      .default([]),
    matchConfidence: integer("match_confidence").notNull().default(0),
    matchReason: text("match_reason").notNull(),
    rawPayload: jsonb("raw_payload")
      .$type<Record<string, unknown>>()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("health_workouts_user_dedupe_idx").on(
      table.userId,
      table.dedupeKey,
    ),
    index("health_workouts_user_started_idx").on(table.userId, table.startedAt),
  ],
);

// Kept temporarily so anonymous progress rows from the first release are not
// destroyed. New application reads and writes use weeklyProgress.
export const plannerProgress = pgTable("planner_progress", {
  clientId: text("client_id").primaryKey(),
  completed: jsonb("completed")
    .$type<Record<string, boolean>>()
    .notNull()
    .default({}),
  notes: jsonb("notes")
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
