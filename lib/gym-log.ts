import {
  EXERCISE_LIBRARY,
  getExerciseMetric,
  getSelectedExerciseId,
  getWeightKey,
  type AdditionalExercises,
  type ExerciseMetric,
} from "@/lib/exercise-library";
import type { RoutineOverrides } from "@/lib/routine-ai";
import { getSetCount, getSetRepsKey, getSetWeightKey } from "@/lib/strength-progress";
import { getStrengthSessionId, getTrainingWeek } from "@/lib/training-plan";
import { getLocalDate } from "@/lib/week-key";

/** Sets can be added for today and the seven days before it. */
export const GYM_LOG_DAYS_BACK = 7;
export const GYM_LOG_MAX_SET = 6;

export type GymLogSet = { kg?: number; reps: number };
export type GymLogInput = { date: string; exercise: string; firstSet: number; sets: GymLogSet[] };
export type GymLogTarget = {
  id: string;
  name: string;
  aliases: string[];
  day: string;
  metric: ExerciseMetric;
  weightKey: string;
  plannedSets: number;
};

export function parseGymLog(value: unknown, today = getLocalDate()): GymLogInput | { error: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { error: "Send a JSON object." };
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => !["date", "exercise", "firstSet", "sets"].includes(key))) {
    return { error: "Only date, exercise, firstSet and sets are accepted." };
  }

  const { date, exercise, firstSet = 1, sets } = input;
  if (typeof date !== "string" || !isDate(date)) return { error: "date must be YYYY-MM-DD." };
  if (date > today || date < shiftDate(today, -GYM_LOG_DAYS_BACK)) {
    return { error: `Only today and the last ${GYM_LOG_DAYS_BACK} days can be logged.` };
  }
  if (typeof exercise !== "string" || !exercise.trim() || exercise.length > 100) {
    return { error: "exercise must be a name of up to 100 characters." };
  }
  if (!Array.isArray(sets) || sets.length < 1 || sets.length > GYM_LOG_MAX_SET) {
    return { error: `Send 1 to ${GYM_LOG_MAX_SET} sets.` };
  }
  if (typeof firstSet !== "number" || !Number.isInteger(firstSet) || firstSet < 1 || firstSet + sets.length - 1 > GYM_LOG_MAX_SET) {
    return { error: `Set numbers must stay between 1 and ${GYM_LOG_MAX_SET}.` };
  }
  const parsed: GymLogSet[] = [];
  for (const item of sets) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return { error: "Each set must be an object." };
    const { kg, reps, ...rest } = item as Record<string, unknown>;
    if (Object.keys(rest).length > 0) return { error: "Each set can only have kg and reps." };
    if (typeof reps !== "number" || !Number.isInteger(reps) || reps < 1 || reps > 200) {
      return { error: "reps must be a whole number from 1 to 200." };
    }
    if (kg !== undefined && (typeof kg !== "number" || !Number.isFinite(kg) || kg < 0 || kg > 500 || Math.abs(kg * 100 - Math.round(kg * 100)) > 1e-6)) {
      return { error: "kg must be from 0 to 500, with at most two decimals." };
    }
    parsed.push({ reps, ...(kg === undefined ? {} : { kg }) });
  }
  return { date, exercise: exercise.trim(), firstSet, sets: parsed };
}

/** Every gym exercise planned or added in the week, as the planner shows it. */
export function getGymLogTargets(
  weekStart: string,
  selections: Record<string, string>,
  additions: AdditionalExercises,
  overrides?: RoutineOverrides,
): GymLogTarget[] {
  return getTrainingWeek(weekStart).flatMap((day) => {
    const planned = day.tasks.flatMap((task): GymLogTarget[] => {
      if (task.log) return [];
      const exerciseId = task.exerciseId ?? getSelectedExerciseId(task.id, selections);
      const guide = exerciseId ? EXERCISE_LIBRARY[exerciseId] : undefined;
      if (!exerciseId || !guide) return [];
      const replacement = overrides?.replacements?.[task.id];
      const name = replacement?.title ?? guide.name;
      return [{
        id: task.id,
        name: name.toLowerCase(),
        // The plan's own title names the first choice, so it stops applying after a swap.
        aliases: replacement || getWeightKey(task.id, exerciseId) !== task.id ? [] : [task.title],
        day: overrides?.moves?.[task.id] ?? day.day,
        metric: task.metric ?? getExerciseMetric(task.id),
        weightKey: getWeightKey(task.id, exerciseId),
        plannedSets: getSetCount(overrides?.prescriptions?.[task.id] ?? replacement?.detail ?? task.detail),
      }];
    });
    const sessionId = getStrengthSessionId(day.day);
    const added = (sessionId ? additions[sessionId] ?? [] : []).flatMap((exercise): GymLogTarget[] => {
      const guide = EXERCISE_LIBRARY[exercise.exerciseId];
      return guide ? [{
        id: exercise.id,
        name: guide.name.toLowerCase(),
        aliases: [],
        day: day.day,
        metric: exercise.metric,
        weightKey: exercise.id,
        plannedSets: getSetCount(exercise.prescription),
      }] : [];
    });
    return [...planned, ...added];
  });
}

/** The one exercise a name means, or the choices when it is unclear. Never guesses between two. */
export function findGymLogTarget(targets: GymLogTarget[], exercise: string, date: string):
  { target: GymLogTarget } | { choices: GymLogTarget[] } {
  const byId = targets.find((target) => target.id === exercise);
  if (byId) return { target: byId };

  const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" })
    .format(new Date(`${date}T12:00:00Z`)).toUpperCase();
  const wanted = words(exercise);
  const names = (target: GymLogTarget) => [target.name, ...target.aliases].map(words);
  const exact = targets.filter((target) => names(target).some((name) => name.join(" ") === wanted.join(" ")));
  const partial = targets.filter((target) =>
    wanted.length > 0 && names(target).some((name) => wanted.every((word) => name.includes(word))));

  for (const matches of [exact, partial]) {
    if (matches.length === 0) continue;
    if (matches.length === 1) return { target: matches[0] };
    const sameDay = matches.filter((target) => target.day === day);
    return sameDay.length === 1 ? { target: sameDay[0] } : { choices: matches };
  }
  return { choices: targets.filter((target) => target.day === day) };
}

/** The values to add, in the same shape the planner saves. */
export function buildGymLogWeights(target: GymLogTarget, input: GymLogInput):
  { weights: Record<string, string>; setNumbers: number[] } | { error: string } {
  const weights: Record<string, string> = {};
  const setNumbers: number[] = [];
  for (const [index, set] of input.sets.entries()) {
    const setNumber = input.firstSet + index;
    const setKey = getSetWeightKey(target.weightKey, setNumber);
    if (target.metric === "kg") {
      if (set.kg === undefined) return { error: `${target.name} is logged in kg. Give the weight for every set.` };
      weights[setKey] = String(set.kg);
      weights[getSetRepsKey(setKey)] = String(set.reps);
    } else {
      if (set.kg) return { error: `${target.name} is logged in reps only, so the weight would be lost.` };
      weights[setKey] = String(set.reps);
    }
    setNumbers.push(setNumber);
  }
  return { weights, setNumbers };
}

function words(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean)
    .map((word) => (word.length > 3 && !word.endsWith("ss") ? word.replace(/s$/, "") : word));
}

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
