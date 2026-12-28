import { and, desc, eq, lt } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDatabaseSchema, getDb } from "@/db";
import { weeklyProgress } from "@/db/schema";
import {
  EXERCISE_LIBRARY,
  EXERCISE_OPTIONS,
  getExerciseMetric,
  getSelectedExerciseId,
  getWeightKey,
} from "@/lib/exercise-library";
import { getCurrentUser } from "@/lib/auth";
import {
  getTrainingWeek,
  isTaperWeek,
  getStrengthSessionId,
} from "@/lib/training-plan";
import { isSetExtraKey } from "@/lib/strength-progress";
import { getWeekKey } from "@/lib/week-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIME_ZONE = "Europe/London";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  await ensureDatabaseSchema();
  const weekStart = getWeekKey();
  const [progressRows, historyRows] = await Promise.all([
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
      .select({ weights: weeklyProgress.weights })
      .from(weeklyProgress)
      .where(
        and(
          eq(weeklyProgress.userId, user.id),
          lt(weeklyProgress.weekStart, weekStart),
        ),
      )
      .orderBy(desc(weeklyProgress.weekStart))
      .limit(26),
  ]);
  const progress = progressRows[0];
  const deload = isTaperWeek(weekStart);
  const selections = progress?.exerciseSelections ?? {};
  const additions = progress?.additionalExercises ?? {};
  const today = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    weekday: "long",
  }).format(new Date()).toUpperCase();

  const sessions = getTrainingWeek(weekStart).flatMap((day) => {
    const sessionId = getStrengthSessionId(weekStart, day.day);
    if (!sessionId) return [];

    const planned = day.tasks.flatMap((task) => {
      if (task.category !== "strength" && !EXERCISE_OPTIONS[task.id]) return [];
      const exerciseId = task.exerciseId ?? getSelectedExerciseId(task.id, selections);
      const guide = exerciseId ? EXERCISE_LIBRARY[exerciseId] : undefined;
      if (!exerciseId || !guide) return [];
      const prescription = progress?.routineOverrides?.prescriptions?.[task.id] ?? task.detail;
      return [{
        id: task.id,
        exerciseId,
        name: (task.exerciseId ? task.title : guide.name).toUpperCase(),
        prescription: prescription ?? "Complete",
        setCount: getSetCount(prescription),
        metric: task.metric ?? getExerciseMetric(task.id),
        weightKey: getWeightKey(task.id, exerciseId),
      }];
    });
    const extra = (additions[sessionId] ?? []).flatMap((exercise) => {
      const guide = EXERCISE_LIBRARY[exercise.exerciseId];
      return guide ? [{
        id: exercise.id,
        exerciseId: exercise.exerciseId,
        name: guide.name.toUpperCase(),
        prescription: exercise.prescription,
        setCount: getSetCount(exercise.prescription),
        metric: exercise.metric,
        weightKey: exercise.id,
      }] : [];
    });

    const exercises = [...planned, ...extra].map((exercise) => ({
      ...exercise,
      suggestedWeight:
        deload && exercise.metric === "kg"
          ? getDeloadTarget(historyRows, exercise.weightKey, exercise.setCount)
          : undefined,
    }));
    if (exercises.length === 0) return [];
    return [{
      id: sessionId,
      day: day.short,
      title: day.label,
      focus: day.focus,
      isToday: day.day === today,
      exercises,
    }];
  });

  return NextResponse.json({
    user,
    weekStart,
    isDeload: deload,
    completed: progress?.completed ?? {},
    weights: progress?.weights ?? {},
    sessions,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalidPayload();
  }
  if (!isSetPayload(body)) return invalidPayload();

  await ensureDatabaseSchema();
  const weekStart = getWeekKey();
  const [progress] = await getDb()
    .select()
    .from(weeklyProgress)
    .where(
      and(
        eq(weeklyProgress.userId, user.id),
        eq(weeklyProgress.weekStart, weekStart),
      ),
    )
    .limit(1);

  const setKey = `${body.weightKey}:set-${body.setNumber}`;
  const weights = { ...(progress?.weights ?? {}), [setKey]: body.value };
  const loggedLoads = Object.entries(weights)
    .filter(([key]) => key.startsWith(`${body.weightKey}:set-`) && !isSetExtraKey(key))
    .map(([, value]) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0);
  if (loggedLoads.length > 0) weights[body.weightKey] = String(Math.max(...loggedLoads));
  const completed = {
    ...(progress?.completed ?? {}),
    ...(body.completeTask ? { [body.taskId]: true } : {}),
  };
  const updatedAt = new Date();

  await getDb()
    .insert(weeklyProgress)
    .values({
      userId: user.id,
      weekStart,
      completed,
      notes: progress?.notes ?? {},
      weights,
      exerciseSelections: progress?.exerciseSelections ?? {},
      additionalExercises: progress?.additionalExercises ?? {},
      routineOverrides: progress?.routineOverrides ?? { moves: {}, replacements: {} },
      updatedAt,
    })
    .onConflictDoUpdate({
      target: [weeklyProgress.userId, weeklyProgress.weekStart],
      set: { completed, weights, updatedAt },
    });

  return NextResponse.json({ ok: true, setKey, completed: body.completeTask });
}

function getSetCount(prescription?: string) {
  const multiplied = prescription?.match(/(^|\s)(\d+)\s*[×x]/i)?.[2];
  const written = prescription?.match(/(^|\s)(\d+).*\bsets?\b/i)?.[2];
  const count = Number(multiplied ?? written);
  return Number.isFinite(count) && count > 0 ? Math.min(6, count) : 1;
}

function getDeloadTarget(
  history: Array<{ weights: Record<string, string> }>,
  weightKey: string,
  setCount: number,
) {
  const previousMax = history.reduce<number | undefined>((highest, row) => {
    const setLoads = Array.from({ length: setCount }, (_, index) =>
      Number(row.weights[`${weightKey}:set-${index + 1}`]),
    ).filter((value) => Number.isFinite(value) && value > 0);
    const legacyLoad = Number(row.weights[weightKey]);
    const rowMax = setLoads.length > 0
      ? Math.max(...setLoads)
      : Number.isFinite(legacyLoad) && legacyLoad > 0
        ? legacyLoad
        : undefined;
    if (rowMax === undefined) return highest;
    return highest === undefined ? rowMax : Math.max(highest, rowMax);
  }, undefined);
  return previousMax === undefined
    ? undefined
    : Math.round((previousMax * 0.6) / 2.5) * 2.5;
}

function isSetPayload(value: unknown): value is {
  taskId: string;
  weightKey: string;
  setNumber: number;
  value: string;
  completeTask: boolean;
} {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return typeof input.taskId === "string" && /^[a-zA-Z0-9:-]{1,80}$/.test(input.taskId) &&
    typeof input.weightKey === "string" && /^[a-zA-Z0-9:-]{1,100}$/.test(input.weightKey) &&
    typeof input.setNumber === "number" && Number.isInteger(input.setNumber) && input.setNumber >= 1 && input.setNumber <= 6 &&
    typeof input.value === "string" && /^\d{1,5}(\.\d{1,2})?$/.test(input.value) &&
    typeof input.completeTask === "boolean";
}

function invalidPayload() {
  return NextResponse.json({ error: "Invalid set payload" }, { status: 400 });
}

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
