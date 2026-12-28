import type { TaskGroup, TrainingDay, TrainingTask } from "@/lib/training-plan";

/**
 * London Marathon 2027 block. Source: "London Marathon 2027 Plan" (9 Dec 2026),
 * standard version without double days. Two changes from the source:
 * - The block starts on 28 Dec, so weeks 1 and 2 of the plan
 *   run from 28 Dec and 4 Jan and the 50 km week is dropped. From 11 Jan the
 *   plan is back on its original dates.
 * - Extra easy running lifts the peak from 66 to 72 km. It goes on Thursdays;
 *   threshold, marathon pace and long runs match the source.
 * - Heavy legs are on Wednesday after the easy run, never on the same day as the hard run.
 * - Lower back work is added on every day except Tuesday.
 */
export const MARATHON_RACE_DATE = "2027-04-25";

type Phase = "base" | "build" | "spec" | "peak" | "cut" | "taper" | "taper2" | "race";
type WeekSpec = { phase: Phase; km: number; longKm: number; thuKm?: number; tuneUp?: boolean };

const WEEKS: Record<string, WeekSpec> = {
  "2026-12-28": { phase: "base", km: 42, longKm: 16 },
  "2027-01-04": { phase: "base", km: 46, longKm: 18 },
  "2027-01-11": { phase: "cut", km: 40, longKm: 14 },
  "2027-01-18": { phase: "build", km: 52, longKm: 22 },
  "2027-01-25": { phase: "build", km: 56, longKm: 24 },
  "2027-02-01": { phase: "build", km: 62, longKm: 26, thuKm: 4 },
  "2027-02-08": { phase: "cut", km: 45, longKm: 16 },
  "2027-02-15": { phase: "spec", km: 62, longKm: 26, thuKm: 4 },
  "2027-02-22": { phase: "spec", km: 66, longKm: 28, thuKm: 4 },
  "2027-03-01": { phase: "spec", km: 60, longKm: 21, thuKm: 5, tuneUp: true },
  "2027-03-08": { phase: "cut", km: 48, longKm: 18 },
  "2027-03-15": { phase: "peak", km: 70, longKm: 30, thuKm: 6 },
  "2027-03-22": { phase: "peak", km: 72, longKm: 32, thuKm: 6 },
  "2027-03-29": { phase: "peak", km: 70, longKm: 33, thuKm: 5 },
  "2027-04-05": { phase: "taper", km: 52, longKm: 24 },
  "2027-04-12": { phase: "taper2", km: 42, longKm: 18 },
  "2027-04-19": { phase: "race", km: 64.2, longKm: 42.2 },
};

const PHASE_NAMES: Record<Phase, string> = {
  base: "BASE",
  build: "BUILD",
  spec: "MARATHON SPECIFIC",
  peak: "PEAK",
  cut: "CUTBACK WEEK",
  taper: "TAPER",
  taper2: "TAPER",
  race: "RACE WEEK",
};

/** Weeks where the back is still settling: hold back on pace and hinge load. */
const EASE_IN_WEEKS = new Set(["2026-12-28", "2027-01-04"]);
/** Friday football stays an option until long runs pass 25 km. */
const LAST_FOOTBALL_WEEK = "2027-01-25";
/** Monday notes for the weeks where the volume gets reviewed. */
const REVIEW_NOTES: Record<string, string> = {
  "2027-02-08": "Volume check. If you ran the last three weeks in full and your back is fine, carry on towards 70–72 KM in March. If not, hold at 58–62 KM.",
  "2027-03-08": "Peak check. If the 60s felt comfortable, the week of 22 March can go up to 80 KM with more zone 2. Otherwise 72 KM is the top.",
};

const QUALITY: Record<Exclude<Phase, "race">, string> = {
  base: "THRESHOLD 3 × 8 MIN",
  build: "THRESHOLD 4 × 10 MIN",
  spec: "MARATHON PACE 2 × 6 KM",
  peak: "MARATHON PACE 2 × 6 KM",
  cut: "EASY + 6 STRIDES",
  taper: "MARATHON PACE 2 × 4 KM",
  taper2: "MARATHON PACE 2 × 4 KM",
};

const EASY = "Zone 2 · stay under 150 BPM, slow down if it climbs · about 6:30–7:00 /KM";
const DAY_NAMES = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];

const run = (id: string, title: string, detail: string, km: number): TrainingTask =>
  ({ id, title, detail, category: "run", group: "run", km });
const prep = (id: string, title: string, detail: string): TrainingTask =>
  ({ id, title, detail, category: "mobility", group: "prep" });
const lift = (id: string, title: string, detail: string, group: TaskGroup = "gym"): TrainingTask =>
  ({ id, title, detail, category: "strength", group });
const back = (id: string, title: string, detail: string): TrainingTask =>
  ({ id, title, detail, category: "other", group: "back" });
const stretch = (id: string, title: string, detail: string): TrainingTask =>
  ({ id, title, detail, category: "mobility", group: "stretch" });

const STRETCH_DETAIL = "Hip flexors · hamstrings · glutes · calves · child's pose · 60–90 sec each";

type BackDose = { extension: string; birdDog: string; sidePlank: string; deadBug: string; carry: string };
const BACK: Record<Phase, BackDose> = {
  base: { extension: "3 × 12 · bodyweight, 2 sec squeeze", birdDog: "3 × 10 each side · 3 sec hold", sidePlank: "3 × 30 sec each side", deadBug: "3 × 10", carry: "3 × 30 m each side" },
  build: { extension: "3 × 10 · hold a 5–10 kg plate", birdDog: "3 × 10 each side · 5 sec hold", sidePlank: "3 × 40 sec each side", deadBug: "3 × 12", carry: "3 × 40 m each side · heavier" },
  spec: { extension: "3 × 10 · keep the build weight", birdDog: "3 × 10 each side · 5 sec hold", sidePlank: "3 × 45 sec each side", deadBug: "3 × 12", carry: "3 × 40 m each side" },
  peak: { extension: "2 × 10 · keep the build weight", birdDog: "2 × 10 each side · 5 sec hold", sidePlank: "2 × 45 sec each side", deadBug: "2 × 12", carry: "2 × 40 m each side" },
  cut: { extension: "2 × 12 · bodyweight", birdDog: "2 × 10 each side", sidePlank: "2 × 30 sec each side", deadBug: "2 × 10", carry: "2 × 30 m each side" },
  taper: { extension: "2 × 10 · bodyweight", birdDog: "2 × 10 each side", sidePlank: "2 × 30 sec each side", deadBug: "2 × 10", carry: "2 × 30 m each side" },
  taper2: { extension: "2 × 8 · bodyweight", birdDog: "2 × 8 each side", sidePlank: "2 × 20 sec each side", deadBug: "2 × 8", carry: "2 × 20 m each side · light" },
  race: { extension: "", birdDog: "1 × 8 each side", sidePlank: "1 × 20 sec each side", deadBug: "1 × 8", carry: "" },
};

type Drill = [key: string, title: string, detail: string, unit: "sec" | "reps" | "m", load?: boolean];

const PLYOS: Partial<Record<Phase, Drill[]>> = {
  base: [["pogo", "POGO HOPS", "3 × 20", "reps"], ["askip", "A-SKIPS", "2 × 20 m", "m"], ["ankle", "ANKLE HOPS", "2 × 15", "reps"], ["stepoff", "LOW BOX STEP-OFF", "2 × 6", "reps"]],
  build: [["slpogo", "SINGLE-LEG POGOS", "3 × 10 each side", "reps"], ["bound", "BOUNDING", "3 × 30 m", "m"], ["highskip", "SKIPS FOR HEIGHT", "3 × 20 m", "m"], ["boxjump", "BOX JUMP", "3 × 5", "reps"]],
  spec: [["pogo", "POGO HOPS", "2 × 20", "reps"], ["askip", "A-SKIPS", "2 × 20 m", "m"]],
  peak: [["pogo", "POGO HOPS", "2 × 20", "reps"], ["askip", "A-SKIPS", "2 × 20 m", "m"]],
  cut: [["pogo", "POGO HOPS", "2 × 20", "reps"]],
  taper: [["pogo", "POGO HOPS", "2 × 15", "reps"]],
};

const FULL_ISOMETRICS = (calf: string, copenhagen: string): Drill[] => [
  ["calfbent", "BENT-KNEE CALF HOLD", calf, "sec", true],
  ["calftop", "SINGLE-LEG CALF HOLD", "3 × 30 sec each side · at the top", "sec"],
  ["wallsit", "WALL SIT", "4 × 45 sec", "sec"],
  ["bridge", "SINGLE-LEG GLUTE BRIDGE HOLD", "3 × 30 sec each side", "sec"],
  ["copenhagen", "COPENHAGEN PLANK", copenhagen, "sec"],
];
const ISOMETRICS: Partial<Record<Phase, Drill[]>> = {
  base: FULL_ISOMETRICS("4 × 30–45 sec · weighted", "2 × 20 sec each side"),
  build: FULL_ISOMETRICS("4 × 30–45 sec · add weight", "2 × 30 sec each side"),
  spec: FULL_ISOMETRICS("4 × 30–45 sec · keep the build weight", "2 × 30 sec each side"),
  peak: FULL_ISOMETRICS("4 × 30–45 sec · keep the build weight", "2 × 30 sec each side"),
  cut: [["calfbent", "BENT-KNEE CALF HOLD", "2 × 45 sec · weighted", "sec", true], ["wallsit", "WALL SIT", "2 × 45 sec", "sec"], ["bridge", "SINGLE-LEG GLUTE BRIDGE HOLD", "2 × 30 sec each side", "sec"]],
  taper: [["calfbent", "BENT-KNEE CALF HOLD", "3 × 30 sec · weighted", "sec", true], ["calftop", "SINGLE-LEG CALF HOLD", "2 × 30 sec each side · at the top", "sec"], ["wallsit", "WALL SIT", "3 × 30 sec", "sec"]],
  taper2: [["calfbent", "BENT-KNEE CALF HOLD", "3 × 30 sec", "sec", true], ["calftop", "SINGLE-LEG CALF HOLD", "2 × 30 sec each side · at the top", "sec"]],
};

/** IDs start "tue-plyo-" or "thu-iso-": lib/drill-log.ts recognises logs by that prefix. */
function drills(day: string, group: "plyo" | "iso", list: Drill[] = []): TrainingTask[] {
  return list.map(([key, title, detail, unit, load]) => ({
    id: `${day}-${group}-${key}`, title, detail, category: "other", group, log: { unit, ...(load ? { load } : {}) },
  }));
}

/** Leg task IDs keep their "wed-" prefix so logged weights and swaps carry over. */
function heavyLegs(phase: Phase): TrainingTask[] {
  const legs = (squat: string, rdl: string, split: string, calf: string, bent: string, tibs: string) => [
    squat && lift("wed-goblet", "DUMBBELL GOBLET SQUAT", squat),
    rdl && lift("wed-rdl", "DUMBBELL ROMANIAN DEADLIFT", rdl),
    split && lift("wed-split", "DUMBBELL SINGLE-LEG SPLIT SQUAT", split),
    calf && lift("wed-calves", "STANDING CALF RAISE", calf),
    bent && lift("tue-calves-bent", "SEATED CALF RAISE", bent),
    tibs && lift("wed-tibs", "REVERSE CALF RAISE", tibs),
  ].filter((task): task is TrainingTask => Boolean(task));

  switch (phase) {
    case "base": return legs("4 × 8", "4 × 8", "3 × 10 each side", "3 × 15", "3 × 15", "3 × 15");
    case "build": return legs("4 × 6", "4 × 6", "3 × 8 each side", "3 × 12", "3 × 12", "3 × 15");
    case "spec": return legs("3 × 6", "3 × 6", "2 × 8 each side", "3 × 12", "", "2 × 15");
    case "peak": return legs("2 × 6", "2 × 6", "", "3 × 12", "", "2 × 15");
    case "cut": return legs("2 × 8", "2 × 8", "", "2 × 15", "2 × 15", "2 × 15");
    case "taper": return legs("2 × 5 · light", "", "", "2 × 12", "", "2 × 15");
    case "taper2": return legs("", "", "", "2 × 15", "", "2 × 15");
    default: return [];
  }
}

function sundaySession(phase: Phase): TrainingTask[] {
  const singleLeg = phase === "base" ? "3 × 10 each side" : phase === "build" ? "3 × 8 each side · lighter" : phase === "cut" ? "2 × 10 each side" : "";
  return [
    ...(singleLeg ? [lift("sun-stepups", "DUMBBELL STEP-UP", singleLeg), lift("sun-rdl", "DUMBBELL SINGLE-LEG DEADLIFT", singleLeg)] : []),
    ...(phase === "cut" ? [] : [lift("sun-hips", "SEATED BAND HIP ABDUCTION", phase.startsWith("taper") ? "2 × 15" : "3 × 15")]),
    lift("sun-balance", "BALANCE BOARD HOLD", "5 min"),
  ];
}

function backWork(day: "mon" | "wed" | "fri" | "sun", phase: Phase): TrainingTask[] {
  const dose = BACK[phase];
  return [
    back(`${day}-birddog`, "BIRD DOG", dose.birdDog),
    { ...back(`${day}-sideplank`, "SIDE PLANK", dose.sidePlank), log: { unit: "sec" } },
    back(`${day}-deadbug`, "DEAD BUG", dose.deadBug),
  ];
}

/** Same split as the source plan: Mon/Tue/Wed/Fri share what the long run leaves. */
function splitKm(spec: WeekSpec) {
  const thu = spec.thuKm ?? 0;
  const rest = spec.km - spec.longKm - thu;
  const shares = spec.km >= 50 ? [0.14, 0.3, 0.3, 0.26] : [0, 0.36, 0.36, 0.28];
  const [mon, tue, wed, fri] = shares.map((share) => Math.round(rest * share));
  return { mon, tue, wed: wed + rest - (mon + tue + wed + fri), thu, fri };
}

function buildWeek(weekStart: string, spec: WeekSpec): TrainingDay[] {
  const { phase } = spec;
  if (phase === "race") return raceWeek(weekStart);

  const km = splitKm(spec);
  const dose = BACK[phase];
  const easeIn = EASE_IN_WEEKS.has(weekStart);
  const phaseName = PHASE_NAMES[phase];
  const isThreshold = phase === "base" || phase === "build";
  const paceDetail = phase === "cut"
    ? EASY
    : isThreshold
      ? easeIn
        ? "Start at 4:45 /KM · build to 4:25–4:30 only if it feels smooth · 2 min jog between"
        : "4:25–4:30 /KM · 2 min jog between"
      : "5:00–5:05 /KM · easy running around it";
  const longDetail = spec.tuneUp
    ? "Aim under 1:40"
    : phase === "spec" || phase === "peak"
      ? "Easy, then the last 8–10 KM at 5:00–5:05 /KM"
      : phase.startsWith("taper")
        ? "Easy, last 5 KM steady"
        : EASY;
  const plyos = PLYOS[phase];
  const sundayPlyos = phase === "base" || phase === "build";
  const legs = heavyLegs(phase);

  return withDates(weekStart, [
    {
      label: km.mon ? "EASY RUN + UPPER BODY" : "UPPER BODY + BACK", focus: phaseName, runTitle: `${km.mon} KM EASY`,
      note: REVIEW_NOTES[weekStart] ?? (km.mon ? "Easy run first or well apart from the gym. Finish with the back work." : "No running today. Lift, then give the back work the same attention as the bench."),
      tasks: [
        ...(km.mon ? [run("mon-run", `${km.mon} KM EASY`, EASY, km.mon), stretch("mon-stretch", "15 MIN POST-RUN STRETCH", STRETCH_DETAIL)] : []),
        lift("mon-push", "BARBELL BENCH PRESS", "4 × 6"),
        lift("mon-pull", "DUMBBELL INCLINE ROW", "4 × 8"),
        lift("mon-shoulders", "DUMBBELL SEATED SHOULDER PRESS", "3 × 8"),
        lift("mon-accessory", "PULL-UP", "3 sets"),
        lift("mon-backext", "BACK EXTENSION", dose.extension, "back"),
        ...backWork("mon", phase),
        lift("mon-core", "HANGING KNEE RAISE", phase === "cut" || phase.startsWith("taper") ? "2 × 10" : "3 × 12", "back"),
        ...(km.mon ? [] : [stretch("mon-stretch", "15 MIN STRETCH", STRETCH_DETAIL)]),
      ],
    },
    {
      label: phase === "cut" ? "EASY RUN + STRIDES" : isThreshold ? "THRESHOLD RUN" : "MARATHON PACE RUN", focus: phaseName, runTitle: QUALITY[phase],
      note: easeIn
        ? "If your back tightens on the fast reps, finish the run easy. No gym today."
        : phase === "cut" ? "Easy running with a few quick strides. No gym today."
        : "Warm up properly and put everything into the run. No gym today. Turn the reps into easy running if your back tightens.",
      tasks: [
        prep("tue-warmup", "10 MIN WARM-UP", phase === "cut" || phase === "taper2" ? "Easy jog · leg swings · hip circles" : "Easy jog · leg swings · 2 calf holds · 1 wall sit"),
        ...drills("tue", "plyo", plyos),
        run("tue-intervals", QUALITY[phase], `${km.tue} KM total · ${paceDetail}`, km.tue),
        stretch("tue-stretch", "15 MIN POST-RUN STRETCH", STRETCH_DETAIL),
      ],
    },
    {
      label: phase === "cut" ? "EASY RUN + LIGHT LEGS" : phase === "taper2" ? "EASY RUN + CALVES" : "EASY RUN + LEGS", focus: phaseName, runTitle: `${km.wed} KM EASY`,
      note: easeIn
        ? "Keep the run slow enough to talk, then legs. Romanian deadlifts at 60 kg or less for now."
        : "Keep the run slow enough to talk, then legs. Run first or leave a few hours between them.",
      tasks: [
        run("wed-run", `${km.wed} KM EASY`, EASY, km.wed),
        stretch("wed-stretch", "15 MIN POST-RUN STRETCH", STRETCH_DETAIL),
        ...legs,
        ...backWork("wed", phase),
      ],
    },
    {
      label: km.thu ? "EASY RUN + LOADED BACK" : "UPPER BODY + LOADED BACK", focus: phaseName, runTitle: `${km.thu} KM EASY`,
      note: km.thu ? "Short zone 2 run, then lighter upper body and the week's main lower back session." : "No running today. Lighter upper body, then the week's main lower back session.",
      tasks: [
        ...(km.thu ? [run("thu-run", `${km.thu} KM EASY`, EASY, km.thu), stretch("thu-stretch", "15 MIN POST-RUN STRETCH", STRETCH_DETAIL)] : []),
        lift("thu-push", "DUMBBELL INCLINE BENCH PRESS", "3 × 10"),
        lift("thu-pull", "CABLE LAT PULLDOWN", "3 × 10"),
        lift("thu-arms", "DUMBBELL LATERAL RAISE", "3 × 12"),
        lift("thu-backext", "BACK EXTENSION", dose.extension, "back"),
        lift("thu-carry", "SUITCASE CARRY", dose.carry, "back"),
        lift("thu-core", "BAND PALLOF PRESS", phase === "cut" || phase.startsWith("taper") ? "2 × 12" : "3 × 12", "back"),
        ...drills("thu", "iso", ISOMETRICS[phase]),
        ...(km.thu ? [] : [stretch("thu-mobility", "20 MIN MOBILITY", "Hips, ankles and upper back")]),
      ],
    },
    {
      label: "EASY RUN + STRIDES", focus: phaseName, runTitle: `${km.fri} KM EASY + STRIDES`,
      note: "Strides are quick and relaxed. Leave them out if your back is sore.",
      tasks: [
        run("fri-run", `${km.fri} KM EASY + STRIDES`, `${EASY} · 4–6 × 20 sec strides`, km.fri),
        ...(weekStart <= LAST_FOOTBALL_WEEK ? [{ id: "fri-football", title: "FOOTBALL", detail: "Counts instead of the run", optional: true, category: "other", group: "run" } satisfies TrainingTask] : []),
        stretch("fri-stretch", "15 MIN POST-RUN STRETCH", STRETCH_DETAIL),
        ...backWork("fri", phase),
      ],
    },
    {
      label: spec.tuneUp ? "HALF MARATHON TUNE-UP" : "LONG RUN", focus: phaseName, runTitle: spec.tuneUp ? "HALF MARATHON" : `${spec.longKm} KM LONG RUN`,
      note: spec.tuneUp ? "Under 1:40 supports the 3:35 goal." : "Start slower than feels right. No gym today.",
      tasks: [
        run("sat-long", spec.tuneUp ? "HALF MARATHON TUNE-UP" : `${spec.longKm} KM LONG RUN`, longDetail, spec.longKm),
        stretch("sat-mobility", "15 MIN POST-RUN STRETCH", STRETCH_DETAIL),
        back("sat-backreset", "5 MIN BACK RESET", "Cat-cow · child's pose · knees to chest, slow and easy"),
      ],
    },
    {
      label: phase === "base" || phase === "build" || phase === "cut" ? "SINGLE-LEG + BACK" : "STABILITY + BACK", focus: phaseName,
      note: "No running today. Slow, controlled reps, and lighter than Wednesday.",
      tasks: [
        ...(sundayPlyos ? drills("sun", "plyo", plyos) : []),
        ...sundaySession(phase),
        ...backWork("sun", phase),
        stretch("sun-apt", "APT ROUTINE", "10–15 min · anterior pelvic tilt routine"),
      ],
    },
  ]);
}

function raceWeek(weekStart: string): TrainingDay[] {
  const focus = PHASE_NAMES.race;
  return withDates(weekStart, [
    { label: "REST + LIGHT CORE", focus, note: "Last strength touch of the block. Keep it easy.", tasks: [...backWork("mon", "race"), ...drills("mon", "iso", [["calfbent", "BENT-KNEE CALF HOLD", "2 × 30 sec", "sec", true]]), stretch("mon-stretch", "15 MIN STRETCH", STRETCH_DETAIL)] },
    { label: "LAST MARATHON PACE", focus, runTitle: "8 KM WITH 3 KM AT PACE", note: "A reminder of race pace, nothing more.", tasks: [prep("tue-warmup", "10 MIN WARM-UP", "Easy jog · leg swings · hip circles"), run("tue-intervals", "8 KM WITH 3 KM AT PACE", "3 KM at 5:00–5:05 /KM inside an easy run", 8), stretch("tue-stretch", "15 MIN POST-RUN STRETCH", STRETCH_DETAIL)] },
    { label: "EASY RUN", focus, runTitle: "6 KM EASY", note: "Short and relaxed.", tasks: [run("wed-run", "6 KM EASY", EASY, 6), stretch("wed-stretch", "15 MIN POST-RUN STRETCH", STRETCH_DETAIL)] },
    { label: "REST + MOBILITY", focus, note: "Rest day.", tasks: [stretch("thu-mobility", "20 MIN MOBILITY", "Hips, ankles and upper back")] },
    { label: "EASY + STRIDES", focus, runTitle: "5 KM + 4 STRIDES", note: "Loosen up and stop.", tasks: [run("fri-run", "5 KM + 4 STRIDES", EASY, 5), stretch("fri-stretch", "15 MIN POST-RUN STRETCH", STRETCH_DETAIL)] },
    { label: "SHAKEOUT", focus, runTitle: "3 KM SHAKEOUT", note: "Kit out, feet up, early night.", tasks: [run("sat-long", "3 KM SHAKEOUT", "Very easy", 3), stretch("sat-mobility", "15 MIN POST-RUN STRETCH", STRETCH_DETAIL), back("sat-backreset", "5 MIN BACK RESET", "Cat-cow · child's pose · knees to chest, slow and easy")] },
    { label: "LONDON MARATHON", focus: "RACE DAY", runTitle: "LONDON MARATHON", note: "3:35 is about 5:05 /KM. Hold back early.", tasks: [prep("sun-warmup", "RACE WARM-UP", "Walk · leg swings · a few easy strides"), run("sun-race", "LONDON MARATHON · 42.2 KM", "About 5:05 /KM", 42.2)] },
  ]);
}

function withDates(weekStart: string, days: Array<Omit<TrainingDay, "day" | "short" | "date">>): TrainingDay[] {
  return days.map((day, index) => {
    const date = new Date(`${weekStart}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + index);
    return { ...day, day: DAY_NAMES[index], short: DAY_NAMES[index].slice(0, 3), date: date.toISOString().slice(0, 10) };
  });
}

export const MARATHON_WEEKS: Record<string, TrainingDay[]> = Object.fromEntries(
  Object.entries(WEEKS).map(([weekStart, spec]) => [weekStart, buildWeek(weekStart, spec)]),
);

export function getMarathonWeekInfo(weekStart: string) {
  const spec = WEEKS[weekStart];
  return spec ? { phase: PHASE_NAMES[spec.phase], km: spec.km, longKm: spec.longKm } : undefined;
}

export function getDaysToMarathon(localDate: string) {
  return Math.round((Date.parse(`${MARATHON_RACE_DATE}T00:00:00Z`) - Date.parse(`${localDate}T00:00:00Z`)) / 86_400_000);
}
