import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDatabaseSchema, getDb } from "@/db";
import {
  healthSyncTokens,
  healthWorkouts,
  weeklyProgress,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { authenticateHealthRequest } from "@/lib/health-auth";
import {
  isHealthWorkoutInput,
  matchHealthWorkout,
  type HealthWorkoutInput,
} from "@/lib/health-workouts";
import { getWeekKeyFromLocalDate } from "@/lib/week-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  await ensureDatabaseSchema();

  const workouts = await getDb()
    .select()
    .from(healthWorkouts)
    .where(eq(healthWorkouts.userId, user.id))
    .orderBy(desc(healthWorkouts.startedAt))
    .limit(100);

  return NextResponse.json({
    workouts: workouts.map(serializeWorkout),
  });
}

export async function POST(request: Request) {
  const identity = await authenticateHealthRequest(request);
  if (!identity) return unauthorized();
  await ensureDatabaseSchema();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const workouts = normalizePayload(body);
  if (!workouts) {
    console.warn("Invalid health workout payload", describePayload(body));
    return NextResponse.json(
      {
        error: "Invalid workout payload",
        expected:
          "A workout object or { workouts: [workout, ...] }",
        received: describePayload(body),
      },
      { status: 400 },
    );
  }

  const db = getDb();
  const matchedTasksByWeek = new Map<string, Set<string>>();
  const results: Array<{
    id: string | null;
    duplicate: boolean;
    status: string;
    matchKey: string | null;
  }> = [];
  let imported = 0;
  let duplicates = 0;
  let matched = 0;
  let needsConfirmation = 0;

  for (const workout of workouts) {
    const match = matchHealthWorkout(workout);
    const id = randomUUID();
    const dedupeKey = createDedupeKey(workout);
    const [inserted] = await db
      .insert(healthWorkouts)
      .values({
        id,
        userId: identity.userId,
        dedupeKey,
        clientWorkoutId: workout.id ?? null,
        workoutType: workout.workoutType.trim(),
        localDate: workout.localDate,
        startedAt: new Date(workout.startDate),
        endedAt: new Date(workout.endDate),
        durationSeconds: Math.round(workout.durationSeconds),
        distanceMeters: nullableRounded(workout.distanceMeters),
        activeCalories: nullableRounded(workout.activeCalories),
        sourceApp: workout.sourceApp.trim(),
        averageHeartRate: nullableRounded(workout.averageHeartRate),
        maximumHeartRate: nullableRounded(workout.maximumHeartRate),
        matchStatus: match.status,
        matchKey: match.matchKey,
        matchedTaskIds: match.taskIds,
        matchConfidence: match.confidence,
        matchReason: match.reason,
        rawPayload: workout as unknown as Record<string, unknown>,
      })
      .onConflictDoNothing({
        target: [healthWorkouts.userId, healthWorkouts.dedupeKey],
      })
      .returning({ id: healthWorkouts.id });

    if (!inserted) {
      duplicates += 1;
      results.push({
        id: null,
        duplicate: true,
        status: "duplicate",
        matchKey: null,
      });
      continue;
    }

    imported += 1;
    if (match.status === "matched") {
      matched += 1;
      const weekStart = getWeekKeyFromLocalDate(workout.localDate);
      const taskIds = matchedTasksByWeek.get(weekStart) ?? new Set<string>();
      for (const taskId of match.taskIds) taskIds.add(taskId);
      matchedTasksByWeek.set(weekStart, taskIds);
    } else {
      needsConfirmation += 1;
    }
    results.push({
      id,
      duplicate: false,
      status: match.status,
      matchKey: match.matchKey,
    });
  }

  const now = new Date();
  for (const [weekStart, matchedTaskIds] of matchedTasksByWeek) {
    const [currentProgress] = await db
      .select()
      .from(weeklyProgress)
      .where(
        and(
          eq(weeklyProgress.userId, identity.userId),
          eq(weeklyProgress.weekStart, weekStart),
        ),
      )
      .limit(1);
    const completed = { ...(currentProgress?.completed ?? {}) };
    for (const taskId of matchedTaskIds) completed[taskId] = true;

    await db
      .insert(weeklyProgress)
      .values({
        userId: identity.userId,
        weekStart,
        completed,
        notes: currentProgress?.notes ?? {},
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [weeklyProgress.userId, weeklyProgress.weekStart],
        set: { completed, updatedAt: now },
      });
  }

  await db
    .update(healthSyncTokens)
    .set({ lastUsedAt: now })
    .where(eq(healthSyncTokens.id, identity.tokenId));

  return NextResponse.json({
    ok: true,
    received: workouts.length,
    imported,
    duplicates,
    matched,
    needsConfirmation,
    results,
    syncedAt: now.toISOString(),
  });
}

function normalizePayload(value: unknown): HealthWorkoutInput[] | null {
  if (!value || typeof value !== "object") return null;
  const single = normalizeShortcutWorkout(value);
  if (single) return [single];

  const workouts = (value as Record<string, unknown>).workouts;
  if (
    !Array.isArray(workouts) ||
    workouts.length > 50 ||
    JSON.stringify(value).length > 250_000
  ) return null;

  const normalized = workouts.map(normalizeShortcutWorkout);
  return normalized.every((workout): workout is HealthWorkoutInput => workout !== null)
    ? normalized
    : null;
}

function normalizeShortcutWorkout(value: unknown): HealthWorkoutInput | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  const isDistanceProxy =
    typeof item.sourceApp === "string" &&
    item.sourceApp.trim() === "Apple Health distance proxy";
  const normalized: Record<string, unknown> = {
    ...item,
    durationSeconds: shortcutDurationSeconds(item.durationSeconds),
    distanceMeters: shortcutDistanceMeters(item.distanceMeters),
    activeCalories: shortcutOptionalNumber(item.activeCalories),
    averageHeartRate: shortcutOptionalNumber(item.averageHeartRate),
    maximumHeartRate: shortcutOptionalNumber(item.maximumHeartRate),
  };
  if (isDistanceProxy) {
    const localDate = normalizeLocalDate(item.localDate) ?? londonDate();
    const fallbackDate = `${localDate}T12:00:00.000Z`;
    normalized.localDate = localDate;
    normalized.workoutType = "Running";
    normalized.sourceApp = "Apple Health distance proxy";
    if (typeof item.startDate !== "string" || !Number.isFinite(Date.parse(item.startDate))) {
      normalized.startDate = fallbackDate;
    }
    if (typeof item.endDate !== "string" || !Number.isFinite(Date.parse(item.endDate))) {
      normalized.endDate = fallbackDate;
    }
    if (typeof normalized.durationSeconds !== "number") normalized.durationSeconds = 1;
  }
  return isHealthWorkoutInput(normalized) ? normalized : null;
}

function normalizeLocalDate(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoDate && getValidLocalDate(isoDate[1], isoDate[2], isoDate[3])) {
    return `${isoDate[1]}-${isoDate[2]}-${isoDate[3]}`;
  }
  const britishDate = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(trimmed);
  if (britishDate) {
    const day = britishDate[1].padStart(2, "0");
    const month = britishDate[2].padStart(2, "0");
    if (getValidLocalDate(britishDate[3], month, day)) {
      return `${britishDate[3]}-${month}-${day}`;
    }
  }
  return null;
}

function getValidLocalDate(year: string, month: string, day: string) {
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return (
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
  );
}

function londonDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function shortcutNumber(value: unknown) {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return value;
  const match = value.replaceAll(",", "").match(/-?\d+(?:\.\d+)?/);
  const parsed = match ? Number(match[0]) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : value;
}

function shortcutOptionalNumber(value: unknown) {
  if (value === undefined || value === null || value === "") return null;
  return shortcutNumber(value);
}

function shortcutDurationSeconds(value: unknown) {
  const parsed = shortcutOptionalNumber(value);
  if (typeof parsed !== "number" || typeof value !== "string") return parsed;
  const unit = value.toLocaleLowerCase("en-GB");
  if (unit.includes("hour") || /\bhrs?\b/.test(unit)) return parsed * 3_600;
  if (unit.includes("min")) return parsed * 60;
  return parsed;
}

function shortcutDistanceMeters(value: unknown) {
  const parsed = shortcutOptionalNumber(value);
  if (typeof parsed !== "number" || typeof value !== "string") return parsed;
  const unit = value.toLocaleLowerCase("en-GB");
  if (unit.includes("kilomet") || /\bkm\b/.test(unit)) return parsed * 1_000;
  if (unit.includes("mile") || /\bmi\b/.test(unit)) return parsed * 1_609.344;
  return parsed;
}

function describePayload(value: unknown) {
  if (!value || typeof value !== "object") return { type: typeof value };
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [
      key,
      Array.isArray(item) ? `array(${item.length})` : typeof item,
    ]),
  );
}

function createDedupeKey(workout: HealthWorkoutInput) {
  const stableValue =
    workout.id?.trim() ||
    [
      workout.workoutType.trim().toLocaleLowerCase("en-GB"),
      new Date(workout.startDate).toISOString(),
      new Date(workout.endDate).toISOString(),
      Math.round(workout.durationSeconds),
      Math.round(workout.distanceMeters ?? 0),
      workout.sourceApp.trim().toLocaleLowerCase("en-GB"),
    ].join("|");
  return createHash("sha256").update(stableValue).digest("hex");
}

function nullableRounded(value: number | null | undefined) {
  return value === null || value === undefined ? null : Math.round(value);
}

function serializeWorkout(workout: typeof healthWorkouts.$inferSelect) {
  return {
    ...workout,
    startedAt: workout.startedAt.toISOString(),
    endedAt: workout.endedAt.toISOString(),
    createdAt: workout.createdAt.toISOString(),
    updatedAt: workout.updatedAt.toISOString(),
    rawPayload: undefined,
  };
}

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
