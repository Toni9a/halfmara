import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";
import { ensureDatabaseSchema, getDb } from "@/db";
import { healthDaily, healthWorkouts, users, weeklyProgress } from "@/db/schema";
import {
  EXERCISE_LIBRARY,
  getDefaultExerciseId,
  getExerciseMetric,
  getSelectedExerciseId,
  type AdditionalExercise,
  type ExerciseMetric,
} from "@/lib/exercise-library";
import { getTrainingWeek } from "@/lib/training-plan";
import { getDrillLoadKey, isDrillKey, type DrillUnit } from "@/lib/drill-log";
import { getBaseWeightKey, getSetRepsKey, isSetExtraKey } from "@/lib/strength-progress";

export type ChatgptDataFilters = {
  from?: string;
  to?: string;
  exercise?: string;
  section: "all" | "summary" | "strength" | "runs" | "workouts" | "weeks" | "health" | "food";
  limit: number;
};

type LogMetric = ExerciseMetric | DrillUnit;
type LogKind = "strength" | "isometric" | "plyometric";

type StrengthLog = {
  key: string;
  exercise: string;
  kind: LogKind;
  metric: LogMetric;
  value: number;
  loadKg?: number;
  targetMuscle: string | null;
  loggedAt?: string;
  sets?: Array<{ setNumber: number; value: number; reps?: number; loggedAt?: string }>;
};

export async function buildChatgptDataExport(
  userId: string,
  filters: ChatgptDataFilters,
  detailed = false,
) {
  await ensureDatabaseSchema();
  const db = getDb();
  const [[user], progressRows, workoutRows, dailyRows] = await Promise.all([
    db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1),
    db
      .select()
      .from(weeklyProgress)
      .where(eq(weeklyProgress.userId, userId))
      .orderBy(asc(weeklyProgress.weekStart)),
    db
      .select({
        id: healthWorkouts.id,
        date: healthWorkouts.localDate,
        type: healthWorkouts.workoutType,
        startedAt: healthWorkouts.startedAt,
        endedAt: healthWorkouts.endedAt,
        durationSeconds: healthWorkouts.durationSeconds,
        distanceMeters: healthWorkouts.distanceMeters,
        activeCalories: healthWorkouts.activeCalories,
        averageHeartRate: healthWorkouts.averageHeartRate,
        maximumHeartRate: healthWorkouts.maximumHeartRate,
        heartRateZones: healthWorkouts.heartRateZones,
        sourceApp: healthWorkouts.sourceApp,
        matchStatus: healthWorkouts.matchStatus,
        matchedTaskIds: healthWorkouts.matchedTaskIds,
        ...(detailed ? {
          title: sql<string | null>`${healthWorkouts.rawPayload} ->> 'title'`,
          movingSeconds: sql<number | null>`${healthWorkouts.rawPayload} -> 'movingSeconds'`,
          splits: sql<unknown[] | null>`${healthWorkouts.rawPayload} -> 'splits'`,
        } : {}),
      })
      .from(healthWorkouts)
      .where(and(
        eq(healthWorkouts.userId, userId),
        detailed ? undefined : eq(healthWorkouts.privateArchive, false),
      ))
      .orderBy(desc(healthWorkouts.startedAt)),
    db.select().from(healthDaily).where(eq(healthDaily.userId, userId)).orderBy(desc(healthDaily.localDate)),
  ]);

  if (!user) return null;

  const rows = progressRows.filter((row) => inRange(row.weekStart, filters));
  const weeklyData = rows.map((row) => {
    const trainingWeek = getTrainingWeek(row.weekStart);
    const tasks = trainingWeek.flatMap((day) =>
      day.tasks.map((task) => ({
        date: day.date ?? null,
        day: day.day,
        taskId: task.id,
        exercise: row.routineOverrides?.replacements?.[task.id]?.title ?? task.title,
        prescription:
          row.routineOverrides?.prescriptions?.[task.id] ?? row.routineOverrides?.replacements?.[task.id]?.detail ?? task.detail ?? null,
        category: task.category ?? (task.exerciseId ? "strength" : "other"),
        optional: Boolean(task.optional),
        completed: Boolean(row.completed?.[task.id]),
      })),
    );
    const additions = Object.values(row.additionalExercises ?? {}).flat();
    const strengthLogs = buildStrengthLogs(row.weights, row.exerciseSelections, additions, trainingWeek, detailed, row.weightLoggedAt);
    return {
      weekStart: row.weekStart,
      completedTasks: tasks.filter((task) => task.completed).length,
      plannedTasks: tasks.length + additions.length,
      tasks,
      strengthLogs,
      additionalExercises: additions.map((exercise) => ({
        id: exercise.id,
        exercise: EXERCISE_LIBRARY[exercise.exerciseId]?.name ?? "Added exercise",
        prescription: exercise.prescription,
        metric: exercise.metric,
        completed: Boolean(row.completed?.[exercise.id]),
      })),
      updatedAt: row.updatedAt.toISOString(),
    };
  });

  const exerciseSearch = filters.exercise?.trim().toLocaleLowerCase("en-GB");
  const history = new Map<string, {
    key: string;
    exercise: string;
    kind: LogKind;
    metric: LogMetric;
    targetMuscle: string | null;
    entries: Array<{ weekStart: string; value: number; loadKg?: number; loggedAt?: string; sets?: StrengthLog["sets"] }>;
  }>();
  for (const week of weeklyData) {
    for (const log of week.strengthLogs) {
      if (exerciseSearch && !`${log.exercise} ${log.key} ${log.targetMuscle ?? ""}`
        .toLocaleLowerCase("en-GB").includes(exerciseSearch)) continue;
      const item = history.get(log.key) ?? {
        key: log.key,
        exercise: log.exercise,
        kind: log.kind,
        metric: log.metric,
        targetMuscle: log.targetMuscle,
        entries: [],
      };
      item.entries.push({ weekStart: week.weekStart, value: log.value, ...(log.loadKg === undefined ? {} : { loadKg: log.loadKg }), ...(log.loggedAt ? { loggedAt: log.loggedAt } : {}), ...(log.sets ? { sets: log.sets } : {}) });
      history.set(log.key, item);
    }
  }

  const workouts = workoutRows
    .filter((workout) => inRange(workout.date, filters))
    .map((workout) => ({
      id: workout.id,
      date: workout.date,
      type: workout.type,
      startedAt: workout.startedAt.toISOString(),
      endedAt: workout.endedAt.toISOString(),
      durationMinutes: round(workout.durationSeconds / 60, 1),
      distanceKm: workout.distanceMeters === null ? null : round(workout.distanceMeters / 1_000, 2),
      averagePaceMinutesPerKm:
        workout.distanceMeters && workout.distanceMeters > 0
          ? round((workout.durationSeconds / 60) / (workout.distanceMeters / 1_000), 2)
          : null,
      activeCalories: workout.activeCalories,
      averageHeartRate: workout.averageHeartRate,
      maximumHeartRate: workout.maximumHeartRate,
      heartRateZones: workout.heartRateZones,
      source: workout.sourceApp,
      matchStatus: workout.matchStatus,
      matchedTaskIds: workout.matchedTaskIds,
      ...(detailed ? {
        title: workout.title,
        movingSeconds: workout.movingSeconds,
        splits: workout.splits,
      } : {}),
    }));
  const runs = workouts.filter((workout) => /run/i.test(workout.type)).slice(0, filters.limit);

  const daily = dailyRows.filter((day) => inRange(day.localDate, filters)).slice(0, filters.limit);
  const health = daily.map(({ localDate, weightKg, restingHr, avgHr, activeCalories, extra, updatedAt }) => ({
    localDate, weightKg, restingHr, avgHr, activeCalories, updatedAt,
    ...(detailed ? { bodyFatPercent: typeof extra?.bodyFatPercent === "number" ? extra.bodyFatPercent : null } : {}),
  }));
  const food = daily.map(({ localDate, calories, proteinG, carbsG, fatG, updatedAt }) => ({ localDate, calories, proteinG, carbsG, fatG, updatedAt }));
  const exerciseHistory = [...history.values()].sort((a, b) =>
    a.exercise.localeCompare(b.exercise),
  );
  const summary = {
    weeksLogged: weeklyData.length,
    completedTasks: weeklyData.reduce((sum, week) => sum + week.completedTasks, 0),
    strengthEntries: exerciseHistory.reduce((sum, exercise) => sum + exercise.entries.length, 0),
    importedWorkouts: runs.length,
    runningDistanceKm: round(
      runs.reduce((sum, run) => sum + (run.distanceKm ?? 0), 0),
      2,
    ),
  };

  return {
    schemaVersion: "1.0",
    generatedAt: new Date().toISOString(),
    athlete: user.name,
    access: "read-only",
    privacy:
      "This feed excludes the PIN, login sessions, API tokens, private notes, and raw Health payloads.",
    appliedFilters: filters,
    queryHelp: {
      sections: ["all", "summary", "strength", "runs", ...(detailed ? ["workouts"] : []), "weeks", "health", "food"],
      parameters: {
        section: "Return one section or all data.",
        from: "Inclusive date in YYYY-MM-DD format.",
        to: "Inclusive date in YYYY-MM-DD format.",
        exercise: "Case-insensitive exercise or muscle search.",
        limit: "Maximum imported workouts, from 1 to 500.",
      },
    },
    summary,
    ...(filters.section === "all" || filters.section === "health" ? { health } : {}),
    ...(filters.section === "all" || filters.section === "food" ? { food } : {}),
    ...(filters.section === "all" || filters.section === "strength"
      ? { exerciseHistory }
      : {}),
    ...(filters.section === "all" || filters.section === "runs" ? { runs } : {}),
    ...(detailed && (filters.section === "all" || filters.section === "workouts")
      ? { workouts: workouts.slice(0, filters.limit) }
      : {}),
    ...(filters.section === "all" || filters.section === "weeks"
      ? { weeks: weeklyData.slice().reverse() }
      : {}),
  };
}

function buildStrengthLogs(
  weights: Record<string, string>,
  selections: Record<string, string>,
  additions: AdditionalExercise[],
  trainingWeek: ReturnType<typeof getTrainingWeek>,
  detailed: boolean,
  loggedAt: Record<string, string> = {},
) {
  const tasks = new Map(trainingWeek.flatMap((day) => day.tasks).map((task) => [task.id, task]));
  const values = new Map<string, number>();
  const sets = new Map<string, NonNullable<StrengthLog["sets"]>>();
  const latest = new Map<string, string>();
  for (const [key, rawValue] of Object.entries(weights ?? {})) {
    if (isSetExtraKey(key)) continue;
    if (isDrillKey(key) && rawValue.trim() === "") continue;
    const value = Number(rawValue);
    if (!Number.isFinite(value) || value < 0) continue;
    const baseKey = getBaseWeightKey(key);
    values.set(baseKey, Math.max(values.get(baseKey) ?? 0, value));
    const time = detailed ? loggedAt?.[key] : undefined;
    if (time && time > (latest.get(baseKey) ?? "")) latest.set(baseKey, time);
    const set = /:set-([1-9]\d*)$/.exec(key);
    if (detailed && set && rawValue.trim() !== "") {
      const entries = sets.get(baseKey) ?? [];
      const reps = readNumber(weights[getSetRepsKey(key)]);
      entries.push({ setNumber: Number(set[1]), value, ...(reps === undefined ? {} : { reps }), ...(time ? { loggedAt: time } : {}) });
      sets.set(baseKey, entries);
    }
  }
  return [...values].flatMap(([key, value]): StrengthLog[] => {
    const added = additions.find((exercise) => exercise.id === key);
    const [taskId, explicitExerciseId] = key.split(":");
    const task = tasks.get(taskId);
    const exerciseId = added?.exerciseId ?? explicitExerciseId ?? task?.exerciseId ??
      getSelectedExerciseId(taskId, selections) ?? getDefaultExerciseId(taskId);
    const guide = exerciseId ? EXERCISE_LIBRARY[exerciseId] : undefined;
    const loadKg = isDrillKey(key) ? readNumber(weights[getDrillLoadKey(key)]) : undefined;
    return [{
      key,
      exercise: guide?.name ?? (task?.log ? toSentence(task.title) : humanizeTaskId(taskId)),
      kind: !isDrillKey(key) ? "strength" : key.includes("-plyo-") ? "plyometric" : "isometric",
      metric: task?.log?.unit ?? added?.metric ?? task?.metric ?? getExerciseMetric(taskId),
      value,
      targetMuscle: guide?.target ?? null,
      ...(loadKg === undefined ? {} : { loadKg }),
      ...(latest.has(key) ? { loggedAt: latest.get(key) } : {}),
      ...(sets.has(key) ? { sets: sets.get(key)?.sort((a, b) => a.setNumber - b.setNumber) } : {}),
    }];
  });
}

function readNumber(raw?: string) {
  if (!raw?.trim()) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

function toSentence(title: string) {
  return title.charAt(0) + title.slice(1).toLocaleLowerCase("en-GB");
}

function inRange(date: string, filters: Pick<ChatgptDataFilters, "from" | "to">) {
  return (!filters.from || date >= filters.from) && (!filters.to || date <= filters.to);
}

function round(value: number, places: number) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function humanizeTaskId(taskId: string) {
  return taskId
    .replace(/^(mon|tue|wed|thu|fri|sat|sun)-/, "")
    .replaceAll("-", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
