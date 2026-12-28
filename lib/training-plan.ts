import { MARATHON_WEEKS } from "@/lib/marathon-plan";

export type TaskGroup = "prep" | "plyo" | "run" | "gym" | "back" | "iso" | "stretch";

export const TASK_GROUP_LABELS: Record<TaskGroup, string> = {
  prep: "WARM-UP",
  plyo: "PLYOMETRICS",
  run: "RUN",
  gym: "GYM",
  back: "LOWER BACK + CORE",
  iso: "ISOMETRICS",
  stretch: "STRETCH",
};

export type TrainingTask = {
  id: string;
  title: string;
  detail?: string;
  optional?: boolean;
  category?: "run" | "strength" | "mobility" | "other";
  exerciseId?: string;
  metric?: "kg" | "reps";
  /** Section heading in the daily checklist. */
  group?: TaskGroup;
  /** Planned run distance, used to match imported runs. */
  km?: number;
  /** Holds and jumps are logged per set; the set count comes from detail. */
  log?: { unit: "sec" | "reps" | "m"; load?: boolean };
};

export type NutritionTarget = {
  calories: { min: number; max: number };
  carbohydrates: { min: number; max: number };
  protein: string;
  fat: string;
};

export type TrainingDay = {
  day: string;
  short: string;
  label: string;
  focus: string;
  note: string;
  tasks: TrainingTask[];
  date?: string;
  nutrition?: NutritionTarget;
  runTitle?: string;
};

export const BASE_WEEK: TrainingDay[] = [
  {
    day: "MONDAY",
    short: "MON",
    label: "UPPER BODY A + OPTIONAL RUN",
    focus: "Upper A",
    note: "Build the upper body, then add easy mileage only if you feel fresh.",
    tasks: [
      { id: "mon-push", title: "BARBELL BENCH PRESS", detail: "4 × 6" },
      { id: "mon-pull", title: "DUMBBELL INCLINE ROW", detail: "4 × 8" },
      { id: "mon-shoulders", title: "DUMBBELL SEATED SHOULDER PRESS", detail: "3 × 8" },
      { id: "mon-accessory", title: "PULL-UP", detail: "3 sets" },
      { id: "mon-core", title: "HANGING KNEE RAISE", detail: "3 × 12" },
      { id: "mon-run", title: "5–8 KM ZONE 2 RUN", detail: "Conversational effort", optional: true },
    ],
  },
  {
    day: "TUESDAY",
    short: "TUE",
    label: "INTERVALS + STRETCH",
    focus: "Speed day",
    note: "Run the work reps consistently. Save the fastest effort for the final rep.",
    tasks: [
      { id: "tue-intervals", title: "INTERVAL SESSION", detail: "Quality running session" },
      { id: "tue-stretch", title: "10 MIN STRETCHING", detail: "Complete directly after the run" },
    ],
  },
  {
    day: "WEDNESDAY",
    short: "WED",
    label: "8K ZONE 2 + HEAVY LOWER",
    focus: "Endurance + strength",
    note: "Keep the run genuinely easy so you still have quality for lower body.",
    tasks: [
      { id: "wed-run", title: "8 KM ZONE 2 RUN", detail: "Easy, conversational effort" },
      { id: "wed-goblet", title: "DUMBBELL GOBLET SQUAT", detail: "4 × 8" },
      { id: "wed-rdl", title: "DUMBBELL ROMANIAN DEADLIFT", detail: "4 × 8" },
      { id: "wed-split", title: "DUMBBELL SINGLE-LEG SPLIT SQUAT", detail: "3 × 10" },
      { id: "wed-calves", title: "STANDING CALF RAISE", detail: "3 × 15" },
      { id: "wed-tibs", title: "REVERSE CALF RAISE", detail: "3 × 15" },
      { id: "wed-apt", title: "APT ROUTINE · 10–15 MIN", detail: "Anterior pelvic tilt routine" },
    ],
  },
  {
    day: "THURSDAY",
    short: "THU",
    label: "UPPER BODY B + MOBILITY",
    focus: "Lighter upper",
    note: "Use lighter loads, clean reps and a steady pace. Finish feeling better.",
    tasks: [
      { id: "thu-push", title: "DUMBBELL INCLINE BENCH PRESS", detail: "3 × 10" },
      { id: "thu-pull", title: "CABLE LAT PULLDOWN", detail: "3 × 10" },
      { id: "thu-arms", title: "DUMBBELL LATERAL RAISE", detail: "3 × 12" },
      { id: "thu-core", title: "BAND PALLOF PRESS", detail: "3 × 12" },
      { id: "thu-mobility", title: "MOBILITY · 10–15 MIN", detail: "Hips, ankles and upper back" },
    ],
  },
  {
    day: "FRIDAY",
    short: "FRI",
    label: "FOOTBALL OR ZONE 2",
    focus: "Choose one",
    note: "Football counts as the hard session. If you do not play, keep the run steady.",
    tasks: [
      { id: "fri-football", title: "FOOTBALL", detail: "Choose this if playing" },
      { id: "fri-run", title: "5–8 KM ZONE 2 RUN", detail: "Choose this if not playing" },
    ],
  },
  {
    day: "SATURDAY",
    short: "SAT",
    label: "LONG RUN + MOBILITY",
    focus: "Long run",
    note: "Stay patient at the start. The aim is time on feet, not proving fitness.",
    tasks: [
      { id: "sat-long", title: "LONG RUN", detail: "Easy aerobic effort" },
      { id: "sat-mobility", title: "10 MIN MOBILITY", detail: "Complete after the run" },
    ],
  },
  {
    day: "SUNDAY",
    short: "SUN",
    label: "LIGHT LOWER + APT",
    focus: "Movement quality",
    note: "Keep this lighter than Wednesday. Prioritise balance, control and range.",
    tasks: [
      { id: "sun-stepups", title: "DUMBBELL STEP-UP", detail: "3 × 10" },
      { id: "sun-rdl", title: "DUMBBELL SINGLE-LEG DEADLIFT", detail: "3 × 10" },
      { id: "sun-calves", title: "STANDING CALF RAISE", detail: "3 × 15" },
      { id: "sun-hips", title: "SEATED BAND HIP ABDUCTION", detail: "3 rounds" },
      { id: "sun-balance", title: "BALANCE BOARD HOLD", detail: "5 min" },
      { id: "sun-swings", title: "KETTLEBELL SWINGS", detail: "Add when you get a kettlebell", optional: true },
      { id: "sun-apt", title: "APT ROUTINE · 10–15 MIN", detail: "Anterior pelvic tilt routine" },
    ],
  },
];

const fuel = (calorieMin: number, calorieMax: number, carbMin: number, carbMax: number): NutritionTarget => ({
  calories: { min: calorieMin, max: calorieMax },
  carbohydrates: { min: carbMin, max: carbMax },
  protein: "165–180 g",
  fat: "65–75 g minimum",
});

export const TAPER_NOTES = [
  "Calorie ranges are total daily intake—do not automatically add watch exercise calories.",
  "Keep protein at 165–180 g daily and fat at a minimum of 65–75 g daily.",
  "Do not train to failure or introduce new exercises before the race.",
  "Skip lower-body work if soreness or pain is present.",
];

const TAPER_WEEKS: Record<string, TrainingDay[]> = {
  "2026-09-07": [
    {
      date: "2026-09-07", day: "MONDAY", short: "MON", label: "REDUCED UPPER A", focus: "Taper strength",
      note: "Use roughly 70–75% of normal effort. No failure. Easy walking and mobility only.", nutrition: fuel(2600, 2800, 325, 375),
      tasks: [
        { id: "mon-push", title: "BARBELL BENCH PRESS", detail: "3 × 5", category: "strength", exerciseId: "0025", metric: "kg" },
        { id: "mon-pull", title: "CABLE SEATED ROW", detail: "3 × 8", category: "strength", exerciseId: "0861", metric: "kg" },
        { id: "mon-shoulders", title: "DUMBBELL SEATED SHOULDER PRESS", detail: "2 × 8", category: "strength", exerciseId: "0405", metric: "kg" },
        { id: "mon-accessory", title: "PULL-UP", detail: "2 easy sets · leave 3 reps in reserve", category: "strength", exerciseId: "0652", metric: "reps" },
        { id: "mon-core", title: "DEAD BUG", detail: "2 × 10", category: "strength", exerciseId: "0276", metric: "reps" },
        { id: "mon-taper-mobility", title: "EASY WALK + MOBILITY", detail: "Recovery only", category: "mobility" },
      ],
    },
    {
      date: "2026-09-08", day: "TUESDAY", short: "TUE", label: "RECOVERY RUN + MOBILITY", focus: "Easy aerobic", runTitle: "5–6 KM RECOVERY",
      note: "Keep it gentle and finish with ten minutes of mobility.", nutrition: fuel(2650, 2850, 350, 400),
      tasks: [
        { id: "tue-intervals", title: "5–6 KM RECOVERY RUN", detail: "6:35–7:10 /KM · HR ≤145", category: "run" },
        { id: "tue-stretch", title: "GENTLE MOBILITY", detail: "10 min", category: "mobility" },
      ],
    },
    {
      date: "2026-09-09", day: "WEDNESDAY", short: "WED", label: "EASY RUN + LIGHT LOWER", focus: "Maintenance", runTitle: "7–8 KM EASY",
      note: "Use 50–60% of normal load at RPE 5–6. Skip lower body if legs remain sore.", nutrition: fuel(2800, 3000, 375, 425),
      tasks: [
        { id: "wed-run", title: "7–8 KM EASY RUN", detail: "6:25–6:55 /KM · HR 135–148 · optional 4 × 15 sec strides", category: "run" },
        { id: "wed-goblet", title: "LEG PRESS", detail: "2 × 5", category: "strength", exerciseId: "1463", metric: "kg" },
        { id: "wed-rdl", title: "DUMBBELL ROMANIAN DEADLIFT", detail: "2 × 6", category: "strength", exerciseId: "1459", metric: "kg" },
        { id: "wed-split", title: "BODYWEIGHT OR LIGHT SPLIT SQUAT", detail: "2 × 6 each side", category: "strength", exerciseId: "0410", metric: "kg" },
        { id: "wed-calves", title: "STANDING CALF RAISE", detail: "2 × 10", category: "strength", exerciseId: "1373", metric: "kg" },
        { id: "wed-tibs", title: "TOE RAISE", detail: "2 × 10", category: "strength", exerciseId: "1396", metric: "kg" },
      ],
    },
    {
      date: "2026-09-10", day: "THURSDAY", short: "THU", label: "REDUCED UPPER B", focus: "Taper strength",
      note: "No failure or grinding repetitions.", nutrition: fuel(2600, 2800, 300, 350),
      tasks: [
        { id: "thu-push", title: "DUMBBELL INCLINE BENCH PRESS", detail: "2 × 8", category: "strength", exerciseId: "0314", metric: "kg" },
        { id: "thu-pull", title: "CABLE LAT PULLDOWN", detail: "2 × 8", category: "strength", exerciseId: "2330", metric: "kg" },
        { id: "thu-arms", title: "DUMBBELL LATERAL RAISE", detail: "2 × 10", category: "strength", exerciseId: "0334", metric: "kg" },
        { id: "thu-core", title: "DEAD BUG", detail: "2 × 10", category: "strength", exerciseId: "0276", metric: "reps" },
        { id: "thu-mobility", title: "MOBILITY", detail: "10 min", category: "mobility" },
      ],
    },
    {
      date: "2026-09-11", day: "FRIDAY", short: "FRI", label: "VERY EASY OR REST", focus: "Recovery choice", runTitle: "0–5 KM VERY EASY",
      note: "No football. Rest completely if that feels better.", nutrition: fuel(2600, 2800, 325, 375),
      tasks: [{ id: "fri-run", title: "0–5 KM VERY EASY OR REST", detail: "HR ≤145 · optional", optional: true, category: "run" }],
    },
    {
      date: "2026-09-12", day: "SATURDAY", short: "SAT", label: "RUN CLUB", focus: "Controlled long run", runTitle: "10–12 KM RUN CLUB",
      note: "If the group runs at 6:00/km, stop after 8–10 km. No fast finish. Mobility only afterwards.", nutrition: fuel(2850, 3100, 400, 450),
      tasks: [
        { id: "sat-long", title: "10–12 KM RUN CLUB", detail: "6:20–6:50 /KM · HR ≤150", category: "run" },
        { id: "sat-mobility", title: "MOBILITY", detail: "Gentle post-run mobility", category: "mobility" },
      ],
    },
    {
      date: "2026-09-13", day: "SUNDAY", short: "SUN", label: "MOBILITY ONLY", focus: "Recovery",
      note: "No step-ups, single-leg deadlifts, kettlebell swings or calf workout. Optional short walk.", nutrition: fuel(2600, 2800, 300, 350),
      tasks: [
        { id: "sun-apt", title: "ANTERIOR PELVIC TILT ROUTINE", detail: "10 min", category: "mobility" },
        { id: "sun-balance", title: "GENTLE BALANCE WORK", detail: "5 min", category: "mobility" },
      ],
    },
  ],
  "2026-09-14": [
    {
      date: "2026-09-14", day: "MONDAY", short: "MON", label: "RECOVERY + VERY LIGHT UPPER A", focus: "Race-week maintenance", runTitle: "5 KM RECOVERY",
      note: "Use 60–70% effort and stay well away from failure.", nutrition: fuel(2600, 2850, 325, 400),
      tasks: [
        { id: "mon-run", title: "5 KM RECOVERY RUN", detail: "6:35–7:10 /KM · HR ≤145", category: "run" },
        { id: "mon-push", title: "BARBELL BENCH PRESS", detail: "2 × 5", category: "strength", exerciseId: "0025", metric: "kg" },
        { id: "mon-pull", title: "CABLE SEATED ROW", detail: "2 × 8", category: "strength", exerciseId: "0861", metric: "kg" },
        { id: "mon-shoulders", title: "DUMBBELL SEATED SHOULDER PRESS", detail: "2 × 6", category: "strength", exerciseId: "0405", metric: "kg" },
        { id: "mon-accessory", title: "PULL-UP", detail: "2 easy sets", category: "strength", exerciseId: "0652", metric: "reps" },
        { id: "mon-core", title: "DEAD BUG", detail: "2 × 8", category: "strength", exerciseId: "0276", metric: "reps" },
      ],
    },
    {
      date: "2026-09-15", day: "TUESDAY", short: "TUE", label: "HALF-MARATHON SHARPENING", focus: "Race pace", runTitle: "SHARPENING SESSION",
      note: "Keep the work controlled: 2 km warm-up, 3 × 1 km, then 1 km cool-down.", nutrition: fuel(2700, 2900, 350, 425),
      tasks: [{ id: "tue-intervals", title: "HALF-MARATHON SHARPENING", detail: "2 KM warm-up · 3 × 1 KM @ 5:15–5:25 /KM · 2 min easy jog · 1 KM cool-down", category: "run" }],
    },
    {
      date: "2026-09-16", day: "WEDNESDAY", short: "WED", label: "RECOVERY + ACTIVATION", focus: "Fresh legs", runTitle: "4–5 KM RECOVERY",
      note: "Keep every activation exercise easy and controlled.", nutrition: fuel(2600, 2800, 325, 375),
      tasks: [
        { id: "wed-run", title: "4–5 KM RECOVERY RUN", detail: "6:35–7:10 /KM · HR ≤145", category: "run" },
        { id: "wed-goblet", title: "GLUTE BRIDGE", detail: "2 × 8", category: "strength", exerciseId: "3561", metric: "reps" },
        { id: "wed-split", title: "SIDE HIP ABDUCTION", detail: "2 × 10", category: "strength", exerciseId: "0710", metric: "reps" },
        { id: "wed-calves", title: "BODYWEIGHT CALF RAISE", detail: "1 × 10", category: "strength", exerciseId: "1373", metric: "reps" },
        { id: "wed-tibs", title: "DEAD BUG", detail: "2 × 8", category: "strength", exerciseId: "0276", metric: "reps" },
      ],
    },
    {
      date: "2026-09-17", day: "THURSDAY", short: "THU", label: "OPTIONAL VERY LIGHT UPPER B", focus: "Optional maintenance",
      note: "Skip if generally fatigued. No failure.", nutrition: fuel(2600, 2800, 325, 375),
      tasks: [
        { id: "thu-push", title: "DUMBBELL INCLINE BENCH PRESS", detail: "2 × 8", optional: true, category: "strength", exerciseId: "0314", metric: "kg" },
        { id: "thu-pull", title: "CABLE LAT PULLDOWN", detail: "2 × 8", optional: true, category: "strength", exerciseId: "2330", metric: "kg" },
        { id: "thu-arms", title: "DUMBBELL LATERAL RAISE", detail: "2 × 10", optional: true, category: "strength", exerciseId: "0334", metric: "kg" },
      ],
    },
    {
      date: "2026-09-18", day: "FRIDAY", short: "FRI", label: "SHAKEOUT", focus: "Stay loose", runTitle: "3–4 KM SHAKEOUT",
      note: "Keep it easy; the strides are short and relaxed.", nutrition: fuel(2800, 3000, 425, 500),
      tasks: [{ id: "fri-run", title: "3–4 KM SHAKEOUT", detail: "Easy · 4 × 15 sec strides", category: "run" }],
    },
    {
      date: "2026-09-19", day: "SATURDAY", short: "SAT", label: "REST + CARB LOAD", focus: "Race preparation",
      note: "Brief walk and gentle mobility only. No plyometrics.", nutrition: fuel(2900, 3200, 450, 550),
      tasks: [{ id: "sat-mobility", title: "BRIEF WALK + GENTLE MOBILITY", detail: "Rest day", category: "mobility" }],
    },
    {
      date: "2026-09-20", day: "SUNDAY", short: "SUN", label: "HALF MARATHON RACE", focus: "Race day", runTitle: "HALF MARATHON",
      note: "Use only familiar products; target approximately 40–60 g carbohydrate per hour.", nutrition: fuel(3000, 3400, 450, 600),
      tasks: [
        { id: "sun-race", title: "HALF MARATHON · 21.1 KM", detail: "Race day", category: "run" },
        { id: "sun-warmup", title: "RACE WARM-UP", detail: "8–10 min easy jog · mobility · 3 × 15 sec strides", category: "mobility" },
        { id: "sun-fuel", title: "RACE FUEL", detail: "40–60 g carbohydrate per hour · familiar products only", category: "other" },
      ],
    },
  ],
};

export function getTrainingWeek(weekStart: string) {
  return TAPER_WEEKS[weekStart] ?? MARATHON_WEEKS[weekStart] ?? BASE_WEEK;
}

export function isMarathonWeek(weekStart: string) {
  return Boolean(MARATHON_WEEKS[weekStart]);
}

/** In consecutive order, so a day can show the same group twice if the plan needs it. */
export function groupTasks(tasks: TrainingTask[]) {
  const groups: Array<{ group?: TaskGroup; tasks: TrainingTask[] }> = [];
  for (const task of tasks) {
    const last = groups.at(-1);
    if (last && last.group === task.group) last.tasks.push(task);
    else groups.push({ group: task.group, tasks: [task] });
  }
  return groups;
}

export function isDayComplete(day: TrainingDay, completed: Record<string, boolean>, extraIds: string[] = []) {
  const grouped = day.tasks.some((task) => task.group);
  if (day.day === "FRIDAY" && !grouped) return day.tasks.some((task) => completed[task.id]);
  return day.tasks.every((task) => task.optional || completed[task.id] ||
    (task.id === "fri-run" && completed["fri-football"])) && extraIds.every((id) => completed[id]);
}

export function isTaperWeek(weekStart: string) {
  return Boolean(TAPER_WEEKS[weekStart]);
}

const DEFAULT_RUN_TITLES: Record<string, string> = {
  MONDAY: "OPTIONAL ZONE 2",
  TUESDAY: "INTERVALS",
  WEDNESDAY: "8 KM ZONE 2",
  FRIDAY: "FOOTBALL / ZONE 2",
  SATURDAY: "LONG RUN",
};

const BASE_RUN_TASK_IDS = new Set<string>(["mon-run", "tue-intervals", "wed-run", "fri-football", "fri-run", "sat-long"]);

export function getRunSessionsForWeek(week: TrainingDay[]) {
  return week.flatMap((day) => {
    const taskIds = day.tasks
      .filter((task) => task.category === "run" || BASE_RUN_TASK_IDS.has(task.id))
      .map((task) => task.id);
    return taskIds.length === 0 ? [] : [{
      day: day.day,
      short: day.short,
      title: day.runTitle ?? DEFAULT_RUN_TITLES[day.day] ?? day.label,
      taskIds,
      completeAngle: 45,
    }];
  });
}

export const RUN_SESSIONS = getRunSessionsForWeek(BASE_WEEK);

export const RUN_TASK_IDS = BASE_RUN_TASK_IDS;

export const STRENGTH_SESSION_BY_DAY: Record<string, string> = {
  MONDAY: "upper-a",
  WEDNESDAY: "heavy-lower",
  THURSDAY: "upper-b",
  SUNDAY: "light-lower",
};

/** Marathon weeks move leg day to Tuesday evening; Wednesday has no gym. */
export function getStrengthSessionId(weekStart: string, day: string): string | undefined {
  if (isMarathonWeek(weekStart)) {
    if (day === "TUESDAY") return "heavy-lower";
    if (day === "WEDNESDAY") return undefined;
  }
  return STRENGTH_SESSION_BY_DAY[day];
}
