import { getSetCount, getSetWeightKey } from "@/lib/strength-progress";
import type { TrainingTask } from "@/lib/training-plan";

export type DrillUnit = NonNullable<TrainingTask["log"]>["unit"];
export const DRILL_UNIT_LABELS: Record<DrillUnit, string> = { sec: "SEC", reps: "REPS", m: "M" };

/** Isometric holds and plyometric drills are logged next to weights, under these IDs. */
export function isDrillKey(key: string) {
  return /^[a-z]{3}-(?:(?:iso|plyo)-|sideplank)/.test(key);
}

export function getDrillLoadKey(taskId: string) {
  return `${taskId}:load`;
}

export type DrillEntry = { sets: string[]; load?: string };

function readEntry(weights: Record<string, string>, taskId: string): DrillEntry | null {
  const sets = Array.from({ length: 6 }, (_, index) => weights[getSetWeightKey(taskId, index + 1)] ?? "")
    .filter((value) => value.trim() !== "");
  if (sets.length === 0) return null;
  const load = weights[getDrillLoadKey(taskId)]?.trim();
  return { sets, ...(load ? { load } : {}) };
}

/** Newest earlier log of the same drill, whichever day it was done on. */
export function getLastDrillEntry(
  taskId: string,
  current: Record<string, string>,
  history: Array<{ weekStart: string; weights: Record<string, string> }>,
): DrillEntry | null {
  const drill = taskId.slice(4);
  const days = ["sun", "sat", "fri", "thu", "wed", "tue", "mon"];
  const earlierDays = days.slice(days.indexOf(taskId.slice(0, 3)) + 1);
  for (const day of earlierDays) {
    const entry = readEntry(current, `${day}-${drill}`);
    if (entry) return entry;
  }
  for (const row of [...history].sort((a, b) => b.weekStart.localeCompare(a.weekStart))) {
    for (const day of days) {
      const entry = readEntry(row.weights ?? {}, `${day}-${drill}`);
      if (entry) return entry;
    }
  }
  return null;
}

export function getDrillSetKeys(task: TrainingTask) {
  return Array.from({ length: getSetCount(task.detail) }, (_, index) => getSetWeightKey(task.id, index + 1));
}
