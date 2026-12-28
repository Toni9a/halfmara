import { MARATHON_WEEKS } from "@/lib/marathon-plan";
import { getWeekKeyFromLocalDate } from "@/lib/week-key";

export type HealthWorkoutInput = {
  id?: string;
  workoutType: string;
  localDate: string;
  startDate: string;
  endDate: string;
  durationSeconds: number;
  distanceMeters?: number | null;
  activeCalories?: number | null;
  sourceApp: string;
  averageHeartRate?: number | null;
  maximumHeartRate?: number | null;
};

export type PlannedHealthSession = {
  key: string;
  label: string;
  day: number;
  kind: "run" | "football" | "strength";
  taskIds: string[];
};

export const plannedHealthSessions: PlannedHealthSession[] = [
  { key: "mon-run", label: "Monday · Optional Zone 2", day: 1, kind: "run", taskIds: ["mon-run"] },
  { key: "mon-strength", label: "Monday · Upper A", day: 1, kind: "strength", taskIds: ["mon-push", "mon-pull", "mon-shoulders", "mon-accessory", "mon-core"] },
  { key: "tue-run", label: "Tuesday · Quality run", day: 2, kind: "run", taskIds: ["tue-intervals"] },
  { key: "wed-run", label: "Wednesday · Easy run", day: 3, kind: "run", taskIds: ["wed-run"] },
  { key: "wed-strength", label: "Heavy Lower", day: 3, kind: "strength", taskIds: ["wed-goblet", "wed-rdl", "wed-split", "wed-calves", "wed-tibs"] },
  { key: "thu-run", label: "Thursday · Easy run", day: 4, kind: "run", taskIds: ["thu-run"] },
  { key: "thu-strength", label: "Thursday · Upper B", day: 4, kind: "strength", taskIds: ["thu-push", "thu-pull", "thu-arms", "thu-core", "thu-mobility"] },
  { key: "fri-football", label: "Friday · Football", day: 5, kind: "football", taskIds: ["fri-football"] },
  { key: "fri-run", label: "Friday · Zone 2 Run", day: 5, kind: "run", taskIds: ["fri-run"] },
  { key: "sat-run", label: "Saturday · Long Run", day: 6, kind: "run", taskIds: ["sat-long"] },
  { key: "sun-strength", label: "Sunday · Light Lower", day: 0, kind: "strength", taskIds: ["sun-stepups", "sun-rdl", "sun-calves", "sun-hips", "sun-balance"] },
  { key: "sun-race", label: "Sunday · Race", day: 0, kind: "run", taskIds: ["sun-race"] },
];

export type WorkoutMatch = {
  status: "matched" | "needs_confirmation";
  matchKey: string | null;
  taskIds: string[];
  confidence: number;
  reason: string;
};

const RUN_WORDS = ["run", "running", "jog"];
const FOOTBALL_WORDS = ["football", "soccer"];
const STRENGTH_WORDS = ["strength", "functional", "traditional", "weight", "cross training"];

const TAPER_RUN_MATCHES: Record<string, { key: string; minKm: number; maxKm: number; label: string }> = {
  "2026-09-08": { key: "tue-run", minKm: 4.5, maxKm: 6.5, label: "Tuesday recovery run" },
  "2026-09-09": { key: "wed-run", minKm: 6.5, maxKm: 8.8, label: "Wednesday easy run" },
  "2026-09-11": { key: "fri-run", minKm: 1, maxKm: 5.8, label: "Friday optional easy run" },
  "2026-09-12": { key: "sat-run", minKm: 8, maxKm: 12.8, label: "Saturday run club" },
  "2026-09-14": { key: "mon-run", minKm: 4.5, maxKm: 5.8, label: "Monday recovery run" },
  "2026-09-15": { key: "tue-run", minKm: 5, maxKm: 8, label: "Tuesday sharpening run" },
  "2026-09-16": { key: "wed-run", minKm: 3.5, maxKm: 5.8, label: "Wednesday recovery run" },
  "2026-09-18": { key: "fri-run", minKm: 2.5, maxKm: 4.8, label: "Friday shakeout" },
  "2026-09-20": { key: "sun-race", minKm: 19, maxKm: 23, label: "Half marathon race" },
};

function includesAny(value: string, words: string[]) {
  const normalized = value.toLocaleLowerCase("en-GB");
  return words.some((word) => normalized.includes(word));
}

export function getLocalWeekday(localDate: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  if (!match) return -1;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))).getUTCDay();
}

export function isInCurrentWeek(localDate: string, now = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  if (!match) return false;

  const workoutDate = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const weekday = now.getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const monday = today + mondayOffset * 86_400_000;
  const nextMonday = monday + 7 * 86_400_000;

  return workoutDate >= monday && workoutDate < nextMonday;
}

export function matchHealthWorkout(workout: HealthWorkoutInput, now = new Date()): WorkoutMatch {
  const day = getLocalWeekday(workout.localDate);
  const type = workout.workoutType;
  const distanceKm = (workout.distanceMeters ?? 0) / 1000;

  if (!isInCurrentWeek(workout.localDate, now)) {
    return reviewMatch(
      null,
      20,
      "Workout is outside the current Monday–Sunday schedule and needs confirmation",
    );
  }

  if (day === 5 && includesAny(type, FOOTBALL_WORDS)) {
    return clearMatch("fri-football", 98, "Friday football workout");
  }

  if (includesAny(type, RUN_WORDS)) {
    const taperMatch = TAPER_RUN_MATCHES[workout.localDate];
    if (taperMatch && distanceKm >= taperMatch.minKm && distanceKm <= taperMatch.maxKm) {
      return clearMatch(taperMatch.key, 96, `${taperMatch.label} measured ${distanceKm.toFixed(1)} km`);
    }
    const planned = getMarathonRun(workout.localDate);
    if (planned) {
      const closeEnough = distanceKm >= planned.km * 0.8 && distanceKm <= planned.km * 1.3;
      return closeEnough
        ? clearMatch(planned.key, 95, `${planned.title} measured ${distanceKm.toFixed(1)} km`)
        : reviewMatch(planned.key, 60, `Planned ${planned.km} km, measured ${distanceKm.toFixed(1)} km`);
    }
    if (day === 3 && distanceKm >= 7.2 && distanceKm <= 8.8) {
      return clearMatch("wed-run", 98, `Wednesday run measured ${distanceKm.toFixed(1)} km`);
    }
    if (day === 1 && distanceKm >= 4.5 && distanceKm <= 9) {
      return clearMatch("mon-run", 90, `Monday run measured ${distanceKm.toFixed(1)} km`);
    }
    if (day === 5 && distanceKm >= 4.5 && distanceKm <= 9) {
      return clearMatch("fri-run", 90, `Friday run measured ${distanceKm.toFixed(1)} km`);
    }
    if (day === 6 && (distanceKm >= 8 || workout.durationSeconds >= 3_600)) {
      return clearMatch("sat-run", 92, "Saturday long-duration run");
    }
    if (day === 2) {
      return reviewMatch("tue-run", 65, "A run occurred on interval day, but Health does not describe the interval structure");
    }
    return reviewMatch(null, 35, "Running workout does not clearly fit that day's planned run");
  }

  if (includesAny(type, STRENGTH_WORDS)) {
    const strengthSession = plannedHealthSessions.find(
      (session) => session.kind === "strength" &&
        (isMarathonLegDay(workout.localDate) ? session.key === "wed-strength" : session.day === day),
    );
    return reviewMatch(
      strengthSession?.key ?? null,
      strengthSession ? 68 : 30,
      strengthSession
        ? "Strength workout occurred on a planned lifting day; exercise details need confirmation"
        : "Strength workout occurred outside a planned lifting day",
    );
  }

  return reviewMatch(null, 10, "Workout type is not mapped to a planned session");
}

function getMarathonDay(localDate: string) {
  return MARATHON_WEEKS[getWeekKeyFromLocalDate(localDate)]?.find((day) => day.date === localDate);
}

function getMarathonRun(localDate: string) {
  const task = getMarathonDay(localDate)?.tasks.find((candidate) => candidate.category === "run" && candidate.km);
  const session = task && plannedHealthSessions.find((candidate) => candidate.taskIds.includes(task.id));
  return task?.km && session ? { key: session.key, km: task.km, title: task.title } : null;
}

/** The marathon block does its heavy leg session on Wednesday, except in race week. */
function isMarathonLegDay(localDate: string) {
  return getMarathonDay(localDate)?.tasks.some((task) => task.id === "wed-calves") ?? false;
}

export function getPlannedSession(key: string | null | undefined) {
  return plannedHealthSessions.find((session) => session.key === key) ?? null;
}

function clearMatch(key: string, confidence: number, reason: string): WorkoutMatch {
  const session = getPlannedSession(key);
  return {
    status: "matched",
    matchKey: key,
    taskIds: session?.taskIds ?? [],
    confidence,
    reason,
  };
}

function reviewMatch(key: string | null, confidence: number, reason: string): WorkoutMatch {
  return {
    status: "needs_confirmation",
    matchKey: key,
    taskIds: [],
    confidence,
    reason,
  };
}

export function isHealthWorkoutInput(value: unknown): value is HealthWorkoutInput {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  const optionalNumber = (input: unknown) =>
    input === undefined || input === null ||
    (typeof input === "number" && Number.isFinite(input) && input >= 0);
  return (
    (item.id === undefined || (typeof item.id === "string" && item.id.length <= 200)) &&
    typeof item.workoutType === "string" && item.workoutType.length > 0 && item.workoutType.length <= 100 &&
    typeof item.localDate === "string" && getLocalWeekday(item.localDate) >= 0 &&
    typeof item.startDate === "string" && Number.isFinite(Date.parse(item.startDate)) &&
    typeof item.endDate === "string" && Number.isFinite(Date.parse(item.endDate)) &&
    typeof item.durationSeconds === "number" && item.durationSeconds > 0 && item.durationSeconds <= 172_800 &&
    typeof item.sourceApp === "string" && item.sourceApp.length > 0 && item.sourceApp.length <= 120 &&
    optionalNumber(item.distanceMeters) &&
    optionalNumber(item.activeCalories) &&
    optionalNumber(item.averageHeartRate) &&
    optionalNumber(item.maximumHeartRate)
  );
}
