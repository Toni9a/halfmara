import "server-only";

import { cache } from "react";
import { and, asc, desc, eq, ilike, inArray, isNotNull } from "drizzle-orm";
import { ensureDatabaseSchema, getDb } from "@/db";
import { healthWorkouts, users, weeklyProgress } from "@/db/schema";
import {
  EXERCISE_LIBRARY,
  getDefaultExerciseId,
  getExerciseMetric,
  getSelectedExercise,
  type AdditionalExercise,
  type ExerciseMetric,
} from "@/lib/exercise-library";
import { EMPTY_ROUTINE_OVERRIDES, type RoutineOverrides } from "@/lib/routine-ai";
import { getWeekKey } from "@/lib/week-key";
import { isDrillKey } from "@/lib/drill-log";
import { getBaseWeightKey, isSetExtraKey } from "@/lib/strength-progress";
import {
  getRunSessionsForWeek,
  getTrainingWeek,
  type TaskGroup,
  RUN_TASK_IDS,
  getStrengthSessionId,
} from "@/lib/training-plan";

export type PublicProfileCard = {
  name: string;
  slug: string;
  weeksLogged: number;
  completedSessions: number;
  latestWeek: string | null;
};

export type PublicExerciseSeries = {
  key: string;
  label: string;
  metric: ExerciseMetric;
  gifUrl: string | null;
  target: string | null;
  points: Array<{ weekStart: string; value: number }>;
};

export type PublicProfile = {
  name: string;
  slug: string;
  weeks: Array<{
    weekStart: string;
    completed: number;
    total: number;
    percent: number;
    runsCompleted: number;
    runsTotal: number;
  }>;
  plan: {
    weekStart: string | null;
    days: Array<{
      day: string;
      short: string;
      label: string;
      focus: string;
      tasks: Array<{
        id: string;
        title: string;
        detail: string | null;
        optional: boolean;
        completed: boolean;
        kind: "run" | "strength" | "other";
        group: TaskGroup | null;
        km: number | null;
      }>;
    }>;
    runs: Array<{
      day: string;
      title: string;
      detail: string;
      completed: boolean;
    }>;
  };
  exercises: PublicExerciseSeries[];
  runs: Array<{
    id: string;
    date: string;
    type: string;
    distanceKm: number | null;
    durationMinutes: number;
  }>;
  totals: {
    weeksLogged: number;
    completedSessions: number;
    runCount: number;
    distanceKm: number;
  };
};

export const getPublicProfiles = cache(async (): Promise<PublicProfileCard[]> => {
  await ensureDatabaseSchema();
  const db = getDb();
  const publicUsers = await db
    .select({ id: users.id, name: users.name, slug: users.publicSlug })
    .from(users)
    .where(and(eq(users.isPublic, true), isNotNull(users.publicSlug)))
    .orderBy(asc(users.name));

  if (publicUsers.length === 0) return [];
  const progress = await db
    .select({
      userId: weeklyProgress.userId,
      weekStart: weeklyProgress.weekStart,
      completed: weeklyProgress.completed,
    })
    .from(weeklyProgress)
    .where(inArray(weeklyProgress.userId, publicUsers.map((user) => user.id)))
    .orderBy(desc(weeklyProgress.weekStart));

  return publicUsers.flatMap((user) => {
    if (!user.slug) return [];
    const weeks = progress.filter((row) => row.userId === user.id);
    return [{
      name: user.name,
      slug: user.slug,
      weeksLogged: weeks.length,
      completedSessions: weeks.reduce((sum, week) => sum + countCompleted(week.completed), 0),
      latestWeek: weeks[0]?.weekStart ?? null,
    }];
  });
});

export const getPublicProfile = cache(async (slug: string): Promise<PublicProfile | null> => {
  await ensureDatabaseSchema();
  const db = getDb();
  const [user] = await db
    .select({ id: users.id, name: users.name, slug: users.publicSlug })
    .from(users)
    .where(and(eq(users.isPublic, true), eq(users.publicSlug, slug)))
    .limit(1);

  if (!user?.slug) return null;

  const [progressRows, runRows] = await Promise.all([
    db
      .select({
        weekStart: weeklyProgress.weekStart,
        completed: weeklyProgress.completed,
        weights: weeklyProgress.weights,
        exerciseSelections: weeklyProgress.exerciseSelections,
        additionalExercises: weeklyProgress.additionalExercises,
        routineOverrides: weeklyProgress.routineOverrides,
      })
      .from(weeklyProgress)
      .where(eq(weeklyProgress.userId, user.id))
      .orderBy(desc(weeklyProgress.weekStart))
      .limit(16),
    db
      .select({
        id: healthWorkouts.id,
        localDate: healthWorkouts.localDate,
        workoutType: healthWorkouts.workoutType,
        distanceMeters: healthWorkouts.distanceMeters,
        durationSeconds: healthWorkouts.durationSeconds,
      })
      .from(healthWorkouts)
      .where(and(
        eq(healthWorkouts.userId, user.id),
        eq(healthWorkouts.privateArchive, false),
        ilike(healthWorkouts.workoutType, "%run%"),
      ))
      .orderBy(desc(healthWorkouts.startedAt))
      .limit(30),
  ]);

  const weeks = progressRows.map((row) => {
    const trainingWeek = getTrainingWeek(row.weekStart);
    const runSessions = getRunSessionsForWeek(trainingWeek);
    const completed = countCompleted(row.completed);
    const additionalCount = Object.values(row.additionalExercises ?? {})
      .reduce((sum, exercises) => sum + exercises.length, 0);
    const total = trainingWeek.reduce((sum, day) => sum + day.tasks.length, 0) + additionalCount;
    const runsCompleted = runSessions.filter((session) =>
      session.taskIds.some((taskId) => row.completed?.[taskId]),
    ).length;
    return {
      weekStart: row.weekStart,
      completed,
      total,
      percent: total === 0 ? 0 : Math.round((completed / total) * 100),
      runsCompleted,
      runsTotal: runSessions.length,
    };
  });

  const exercises = buildExerciseSeries([...progressRows].reverse());
  const currentWeekStart = getWeekKey();
  const plan = buildPublicPlan(
    progressRows.find((row) => row.weekStart === currentWeekStart),
    currentWeekStart,
  );
  const runs = runRows.map((run) => ({
    id: run.id,
    date: run.localDate,
    type: run.workoutType,
    distanceKm: run.distanceMeters === null ? null : run.distanceMeters / 1_000,
    durationMinutes: Math.max(1, Math.round(run.durationSeconds / 60)),
  }));

  return {
    name: user.name,
    slug: user.slug,
    weeks,
    plan,
    exercises,
    runs,
    totals: {
      weeksLogged: weeks.length,
      completedSessions: weeks.reduce((sum, week) => sum + week.completed, 0),
      runCount: runs.length,
      distanceKm: runs.reduce((sum, run) => sum + (run.distanceKm ?? 0), 0),
    },
  };
});

function buildExerciseSeries(
  rows: Array<{
    weekStart: string;
    weights: Record<string, string>;
    additionalExercises: Record<string, AdditionalExercise[]>;
  }>,
) {
  const series = new Map<string, PublicExerciseSeries>();

  for (const row of rows) {
    const additional = Object.values(row.additionalExercises ?? {}).flat();
    const weeklyValues = new Map<string, number>();
    for (const [weightKey, rawValue] of Object.entries(row.weights ?? {})) {
      if (isSetExtraKey(weightKey) || isDrillKey(weightKey)) continue;
      const value = Number(rawValue);
      if (!Number.isFinite(value) || value < 0) continue;
      const baseKey = getBaseWeightKey(weightKey);
      weeklyValues.set(baseKey, Math.max(weeklyValues.get(baseKey) ?? 0, value));
    }
    for (const [weightKey, value] of weeklyValues) {
      const meta = resolveExercise(weightKey, additional);
      const existing = series.get(weightKey) ?? {
        key: weightKey,
        label: meta.label,
        metric: meta.metric,
        gifUrl: meta.gifUrl,
        target: meta.target,
        points: [],
      };
      existing.points.push({ weekStart: row.weekStart, value });
      series.set(weightKey, existing);
    }
  }

  return [...series.values()]
    .sort((a, b) => {
      const latestA = a.points.at(-1)?.weekStart ?? "";
      const latestB = b.points.at(-1)?.weekStart ?? "";
      return latestB.localeCompare(latestA) || b.points.length - a.points.length;
    })
    .slice(0, 12);
}

function buildPublicPlan(row: {
  weekStart: string;
  completed: Record<string, boolean>;
  exerciseSelections: Record<string, string>;
  additionalExercises: Record<string, AdditionalExercise[]>;
  routineOverrides: RoutineOverrides;
} | undefined, weekStart: string): PublicProfile["plan"] {
  const completed = row?.completed ?? {};
  const selections = row?.exerciseSelections ?? {};
  const additions = row?.additionalExercises ?? {};
  const overrides = row?.routineOverrides ?? EMPTY_ROUTINE_OVERRIDES;
  const trainingWeek = getTrainingWeek(weekStart);
  const runSessions = getRunSessionsForWeek(trainingWeek);
  const days = trainingWeek.map((day) => ({ ...day, tasks: [] as typeof day.tasks }));
  const byName = new Map(days.map((day) => [day.day, day]));

  for (const sourceDay of trainingWeek) {
    for (const task of sourceDay.tasks) {
      const replacement = overrides.replacements?.[task.id];
      const selected = task.exerciseId ? undefined : getSelectedExercise(task.id, selections);
      const nextTask = {
        ...task,
        title: selected?.name.toUpperCase() ?? replacement?.title ?? task.title,
        detail: overrides.prescriptions?.[task.id] ?? replacement?.detail ?? task.detail,
      };
      const destination = overrides.moves?.[task.id] ?? sourceDay.day;
      (byName.get(destination) ?? byName.get(sourceDay.day))?.tasks.push(nextTask);
    }
  }

  const publicDays = days.map((day) => {
    const extras = additions[getStrengthSessionId(weekStart, day.day) ?? ""] ?? [];
    return {
      day: day.day,
      short: day.short,
      label: day.label,
      focus: day.focus,
      tasks: [
        ...day.tasks.map((task) => ({
          id: task.id,
          title: task.title,
          detail: task.detail ?? null,
          optional: Boolean(task.optional),
          completed: Boolean(completed[task.id]),
          kind: task.category === "run" || RUN_TASK_IDS.has(task.id)
            ? "run" as const
            : task.category === "strength" || getDefaultExerciseId(task.id)
              ? "strength" as const
              : "other" as const,
          group: task.group ?? null,
          km: task.km ?? null,
        })),
        ...extras.map((exercise) => ({
          id: exercise.id,
          title: EXERCISE_LIBRARY[exercise.exerciseId]?.name.toUpperCase() ?? "ADDED EXERCISE",
          detail: exercise.prescription || null,
          optional: false,
          completed: Boolean(completed[exercise.id]),
          kind: "strength" as const,
          group: null,
          km: null,
        })),
      ],
    };
  });

  const runs = runSessions.map((session) => {
    const day = publicDays.find((candidate) =>
      candidate.tasks.some((task) => session.taskIds.some((taskId) => taskId === task.id)),
    );
    const taskDetails = day?.tasks
      .filter((task) => session.taskIds.some((taskId) => taskId === task.id))
      .map((task) => task.detail)
      .filter(Boolean)
      .join(" / ");
    return {
      day: day?.short ?? session.short,
      title: session.title,
      detail: taskDetails || "Scheduled session",
      completed: session.taskIds.some((taskId) => Boolean(completed[taskId])),
    };
  });

  return { weekStart, days: publicDays, runs };
}

function resolveExercise(weightKey: string, additional: AdditionalExercise[]) {
  const added = additional.find((exercise) => exercise.id === weightKey);
  const [taskId, explicitExerciseId] = weightKey.split(":");
  const exerciseId = added?.exerciseId ?? explicitExerciseId ?? getDefaultExerciseId(taskId);
  const guide = exerciseId ? EXERCISE_LIBRARY[exerciseId] : undefined;
  return {
    label: guide?.name ?? humanizeTaskId(taskId),
    metric: added?.metric ?? getExerciseMetric(taskId),
    gifUrl: guide?.gifUrl ?? null,
    target: guide?.target ?? null,
  };
}

function humanizeTaskId(taskId: string) {
  return taskId.replace(/^(mon|tue|wed|thu|fri|sat|sun)-/, "").replaceAll("-", " ");
}

function countCompleted(completed: Record<string, boolean>) {
  return Object.values(completed ?? {}).filter(Boolean).length;
}
