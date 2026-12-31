import { and, desc, eq, lt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDatabaseSchema, getDb } from "@/db";
import { weeklyProgress } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import type { AdditionalExercises } from "@/lib/exercise-library";
import type { RoutineOverrides } from "@/lib/routine-ai";
import { TRAINING_DAYS } from "@/lib/routine-ai";
import { recoverCompletedStrengthExercises } from "@/lib/strength-progress";
import { canReopenWeek } from "@/lib/training-plan";
import { getWeekKey } from "@/lib/week-key";
import { stampWeightLoggedAt } from "@/lib/weight-logged-at";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** This week, or an earlier marathon week the planner asked for. Null when it may not be opened. */
function resolveWeek(request: Request) {
  const currentWeek = getWeekKey();
  const requested = new URL(request.url).searchParams.get("week") ?? currentWeek;
  return requested === currentWeek || canReopenWeek(requested, currentWeek) ? requested : null;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const weekStart = resolveWeek(request);
  if (!weekStart) return NextResponse.json({ error: "That week cannot be opened" }, { status: 400 });
  await ensureDatabaseSchema();

  const [currentRows, historyRows] = await Promise.all([
    getDb()
      .select()
      .from(weeklyProgress)
      .where(
        and(
          eq(weeklyProgress.userId, user.id),
          eq(weeklyProgress.weekStart, weekStart),
        ),
      )
      .limit(1),
    getDb()
      .select({
        weekStart: weeklyProgress.weekStart,
        weights: weeklyProgress.weights,
        exerciseSelections: weeklyProgress.exerciseSelections,
        additionalExercises: weeklyProgress.additionalExercises,
      })
      .from(weeklyProgress)
      .where(
        and(
          eq(weeklyProgress.userId, user.id),
          lt(weeklyProgress.weekStart, weekStart),
        ),
      )
      .orderBy(desc(weeklyProgress.weekStart)),
  ]);

  const progress = currentRows[0];
  const recovered = progress
    ? recoverCompletedStrengthExercises({
        weekStart,
        completed: progress.completed,
        weights: progress.weights,
        exerciseSelections: progress.exerciseSelections,
        additionalExercises: progress.additionalExercises,
        prescriptions: progress.routineOverrides?.prescriptions,
      })
    : { completed: {}, recoveredIds: [] };
  let recoveredAt: Date | null = null;
  if (progress && recovered.recoveredIds.length > 0) {
    recoveredAt = new Date();
    await getDb()
      .update(weeklyProgress)
      .set({ completed: recovered.completed, updatedAt: recoveredAt })
      .where(
        and(
          eq(weeklyProgress.userId, user.id),
          eq(weeklyProgress.weekStart, weekStart),
        ),
      );
  }
  return NextResponse.json({
    completed: recovered.completed,
    notes: progress?.notes ?? {},
    weights: progress?.weights ?? {},
    exerciseSelections: progress?.exerciseSelections ?? {},
    additionalExercises: progress?.additionalExercises ?? {},
    routineOverrides: progress?.routineOverrides ?? { moves: {}, replacements: {} },
    updatedAt: recoveredAt?.getTime() ?? progress?.updatedAt.getTime() ?? 0,
    weekStart,
    weightHistory: historyRows,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!isProgressPayload(body)) {
    return NextResponse.json(
      { error: "Invalid progress payload" },
      { status: 400 },
    );
  }

  const weekStart = resolveWeek(request);
  if (!weekStart) return NextResponse.json({ error: "That week cannot be changed" }, { status: 400 });
  await ensureDatabaseSchema();
  const updatedAt = new Date(body.updatedAt);
  const weights = body.weights ?? {};
  const exerciseSelections = body.exerciseSelections ?? {};
  const additionalExercises = body.additionalExercises ?? {};
  const routineOverrides = body.routineOverrides ?? { moves: {}, replacements: {} };
  const [previous] = await getDb()
    .select({ weights: weeklyProgress.weights, weightLoggedAt: weeklyProgress.weightLoggedAt })
    .from(weeklyProgress)
    .where(
      and(
        eq(weeklyProgress.userId, user.id),
        eq(weeklyProgress.weekStart, weekStart),
      ),
    )
    .limit(1);
  const weightLoggedAt = stampWeightLoggedAt(
    previous?.weights,
    previous?.weightLoggedAt,
    weights,
    new Date(),
  );

  await getDb()
    .insert(weeklyProgress)
    .values({
      userId: user.id,
      weekStart,
      completed: body.completed,
      notes: body.notes,
      weights,
      weightLoggedAt,
      exerciseSelections,
      additionalExercises,
      routineOverrides,
      updatedAt,
    })
    .onConflictDoUpdate({
      target: [weeklyProgress.userId, weeklyProgress.weekStart],
      set: {
        completed: body.completed,
        notes: body.notes,
        // The planner clears a set by saving it empty, so a key it leaves out is one it has not
        // seen yet, such as a set added through the gym log. Keep those.
        weights: sql`${weeklyProgress.weights} || excluded.weights`,
        weightLoggedAt: sql`(${weeklyProgress.weightLoggedAt} - array(select jsonb_object_keys(excluded.weights))) || excluded.weight_logged_at`,
        exerciseSelections,
        additionalExercises,
        routineOverrides,
        updatedAt,
      },
    });

  return NextResponse.json({ ok: true, updatedAt: updatedAt.getTime(), weekStart });
}

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

function isProgressPayload(
  value: unknown,
): value is {
  completed: Record<string, boolean>;
  notes: Record<string, string>;
  weights?: Record<string, string>;
  exerciseSelections?: Record<string, string>;
  additionalExercises?: AdditionalExercises;
  routineOverrides?: RoutineOverrides;
  updatedAt: number;
} {
  if (!value || typeof value !== "object") return false;

  const input = value as Record<string, unknown>;
  if (
    typeof input.updatedAt !== "number" ||
    !Number.isFinite(input.updatedAt) ||
    input.updatedAt <= 0 ||
    !isBooleanRecord(input.completed) ||
    !isStringRecord(input.notes, 5_000) ||
    (input.weights !== undefined && !isStringRecord(input.weights, 16)) ||
    (input.exerciseSelections !== undefined &&
      !isStringRecord(input.exerciseSelections, 16)) ||
    (input.additionalExercises !== undefined &&
      !isAdditionalExercises(input.additionalExercises)) ||
    (input.routineOverrides !== undefined &&
      !isRoutineOverrides(input.routineOverrides))
  ) {
    return false;
  }

  return JSON.stringify(input).length <= 50_000;
}

function isRoutineOverrides(value: unknown): value is RoutineOverrides {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  if (!input.moves || typeof input.moves !== "object" || Array.isArray(input.moves)) return false;
  if (!input.replacements || typeof input.replacements !== "object" || Array.isArray(input.replacements)) return false;
  const validDays = new Set<string>(TRAINING_DAYS);
  const movesValid = Object.entries(input.moves as Record<string, unknown>).every(
    ([key, day]) => key.length <= 80 && typeof day === "string" && validDays.has(day),
  );
  const replacementsValid = Object.entries(input.replacements as Record<string, unknown>).every(
    ([key, replacement]) => {
      if (key.length > 80 || !replacement || typeof replacement !== "object" || Array.isArray(replacement)) return false;
      const item = replacement as Record<string, unknown>;
      return typeof item.title === "string" && item.title.length <= 160 &&
        typeof item.detail === "string" && item.detail.length <= 200;
    },
  );
  const prescriptionsValid = input.prescriptions === undefined || (
    isStringRecord(input.prescriptions, 40) &&
    Object.keys(input.prescriptions as Record<string, string>).every((key) => key.length <= 80)
  );
  return movesValid && replacementsValid && prescriptionsValid;
}

function isAdditionalExercises(value: unknown): value is AdditionalExercises {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;

  return Object.values(value as Record<string, unknown>).every(
    (session) =>
      Array.isArray(session) &&
      session.length <= 20 &&
      session.every((exercise) => {
        if (!exercise || typeof exercise !== "object" || Array.isArray(exercise)) {
          return false;
        }
        const item = exercise as Record<string, unknown>;
        return (
          typeof item.id === "string" &&
          item.id.length <= 80 &&
          typeof item.exerciseId === "string" &&
          item.exerciseId.length <= 16 &&
          typeof item.prescription === "string" &&
          item.prescription.length <= 40 &&
          (item.metric === "kg" || item.metric === "reps")
        );
      }),
  );
}

function isBooleanRecord(value: unknown): value is Record<string, boolean> {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value as Record<string, unknown>).every(
      (item) => typeof item === "boolean",
    )
  );
}

function isStringRecord(
  value: unknown,
  maxItemLength: number,
): value is Record<string, string> {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value as Record<string, unknown>).every(
      (item) => typeof item === "string" && item.length <= maxItemLength,
    )
  );
}
