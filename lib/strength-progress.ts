import type { AdditionalExercises } from "@/lib/exercise-library";
import {
  getSelectedExerciseId,
  getWeightKey,
} from "@/lib/exercise-library";
import { getTrainingWeek } from "@/lib/training-plan";

export function getSetCount(prescription?: string) {
  const multiplied = prescription?.match(/(^|\s)(\d+)\s*[×x]/i)?.[2];
  const written = prescription?.match(/(^|\s)(\d+).*\bsets?\b/i)?.[2];
  const count = Number(multiplied ?? written);
  return Number.isFinite(count) && count > 0 ? Math.min(6, count) : 1;
}

export function getSetWeightKey(weightKey: string, setNumber: number) {
  return `${weightKey}:set-${setNumber}`;
}

/** Optional reps done on a weighted set. The set's own value stays the kg lifted. */
export function getSetRepsKey(setKey: string) {
  return `${setKey}:reps`;
}

/** Reps and held weight sit beside the logged values and must not be read as loads. */
export function isSetExtraKey(key: string) {
  return /:(?:reps|load)$/.test(key);
}

/** Lowest rep target, or undefined for distances, times and open sets. */
export function getTargetReps(prescription?: string) {
  const match = prescription?.match(/[×x]\s*(\d+)(?:[–-]\d+)?(?!\d)\s*(m|sec|s|min)?\b/i);
  return match && !match[2] ? match[1] : undefined;
}

export function getBaseWeightKey(weightKey: string) {
  return weightKey.replace(/:set-\d+$/, "");
}

export function recoverCompletedStrengthExercises(input: {
  weekStart: string;
  completed: Record<string, boolean>;
  weights: Record<string, string>;
  exerciseSelections: Record<string, string>;
  additionalExercises: AdditionalExercises;
  prescriptions?: Record<string, string>;
}) {
  const completed = { ...input.completed };
  const recoveredIds: string[] = [];

  for (const day of getTrainingWeek(input.weekStart)) {
    for (const task of day.tasks) {
      if (completed[task.id]) continue;
      if (task.log) {
        if (!hasAllSetEntries(input.weights, task.id, getSetCount(input.prescriptions?.[task.id] ?? task.detail))) continue;
        completed[task.id] = true;
        recoveredIds.push(task.id);
        continue;
      }
      const exerciseId = task.exerciseId ??
        getSelectedExerciseId(task.id, input.exerciseSelections);
      if (!exerciseId) continue;
      const weightKey = getWeightKey(task.id, exerciseId);
      if (!hasAllSetEntries(input.weights, weightKey, getSetCount(input.prescriptions?.[task.id] ?? task.detail))) continue;
      completed[task.id] = true;
      recoveredIds.push(task.id);
    }
  }

  for (const exercise of Object.values(input.additionalExercises ?? {}).flat()) {
    if (completed[exercise.id]) continue;
    if (!hasAllSetEntries(input.weights, exercise.id, getSetCount(exercise.prescription))) continue;
    completed[exercise.id] = true;
    recoveredIds.push(exercise.id);
  }

  return { completed, recoveredIds };
}

function hasAllSetEntries(
  weights: Record<string, string>,
  weightKey: string,
  setCount: number,
) {
  return Array.from({ length: setCount }, (_, index) =>
    weights[getSetWeightKey(weightKey, index + 1)],
  ).every((value) => {
    if (typeof value !== "string" || value.trim() === "") return false;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0;
  });
}
