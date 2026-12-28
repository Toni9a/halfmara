"use client";

import Image from "next/image";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  type AdditionalExercise,
  type AdditionalExercises,
  EXERCISE_LIBRARY,
  type ExerciseMetric,
  getNextExerciseId,
  getExerciseMetric,
  getSelectedExercise,
  getSelectedExerciseId,
  getWeightKey,
  inferExerciseMetric,
} from "@/lib/exercise-library";
import { getBaseWeightKey, getSetCount, getSetRepsKey, getSetWeightKey, getTargetReps } from "@/lib/strength-progress";
import { getTrainingWeek } from "@/lib/training-plan";
import { getWeekKey } from "@/lib/week-key";
import styles from "./weight-session.module.css";

export type StrengthExercise = {
  id: string;
  name: string;
  prescription?: string;
  libraryId?: string;
  metric?: ExerciseMetric;
  isAdditional?: boolean;
  allowAlternates?: boolean;
};

export type StrengthSession = {
  id: string;
  day: string;
  title: string;
  focus: string;
  exercises: StrengthExercise[];
};

export const DEFAULT_STRENGTH_SESSIONS: StrengthSession[] = [
  {
    id: "upper-a",
    day: "MON",
    title: "UPPER A",
    focus: "Strength + core",
    exercises: [
      { id: "mon-push", name: "BENCH PRESS", prescription: "4 × 6" },
      { id: "mon-pull", name: "CHEST-SUPPORTED ROW", prescription: "4 × 8" },
      { id: "mon-shoulders", name: "SHOULDER PRESS", prescription: "3 × 8" },
      { id: "mon-accessory", name: "PULL-UPS", prescription: "3 sets" },
      { id: "mon-core", name: "HANGING KNEE RAISE", prescription: "3 × 12" },
    ],
  },
  {
    id: "heavy-lower",
    day: "WED",
    title: "HEAVY LOWER",
    focus: "Leg strength",
    exercises: [
      { id: "wed-goblet", name: "GOBLET SQUAT", prescription: "4 × 8" },
      { id: "wed-rdl", name: "ROMANIAN DEADLIFT", prescription: "4 × 8" },
      { id: "wed-split", name: "SPLIT SQUAT", prescription: "3 × 10" },
      { id: "wed-calves", name: "CALF RAISE", prescription: "3 × 15" },
      { id: "wed-tibs", name: "TIBIALIS RAISE", prescription: "3 × 15" },
    ],
  },
  {
    id: "upper-b",
    day: "THU",
    title: "UPPER B",
    focus: "Volume + control",
    exercises: [
      { id: "thu-push", name: "INCLINE PRESS", prescription: "3 × 10" },
      { id: "thu-pull", name: "LAT PULLDOWN", prescription: "3 × 10" },
      { id: "thu-arms", name: "LATERAL RAISE", prescription: "3 × 12" },
      { id: "thu-core", name: "CABLE CORE PRESS", prescription: "3 × 12" },
      { id: "thu-mobility", name: "MOBILITY FLOW", prescription: "10 min" },
    ],
  },
  {
    id: "light-lower",
    day: "SUN",
    title: "LIGHT LOWER",
    focus: "Balance + movement",
    exercises: [
      { id: "sun-stepups", name: "STEP UPS", prescription: "3 × 10" },
      { id: "sun-rdl", name: "SINGLE-LEG RDL", prescription: "3 × 10" },
      { id: "sun-calves", name: "CALF RAISE", prescription: "3 × 15" },
      { id: "sun-hips", name: "HIP WORK", prescription: "3 rounds" },
      { id: "sun-balance", name: "BALANCE WORK", prescription: "5 min" },
    ],
  },
];

export type WeightSessionDashboardProps = {
  sessions?: StrengthSession[];
  completed?: Record<string, boolean>;
  defaultCompleted?: Record<string, boolean>;
  weights?: Record<string, string>;
  defaultWeights?: Record<string, string>;
  exerciseSelections?: Record<string, string>;
  defaultExerciseSelections?: Record<string, string>;
  additionalExercises?: AdditionalExercises;
  defaultAdditionalExercises?: AdditionalExercises;
  weightHistory?: WeightHistoryEntry[];
  prescriptions?: Record<string, string>;
  onPrescriptionChange?: (taskId: string, prescription: string) => void;
  deloadPercent?: number;
  activeSessionId?: string;
  defaultSessionId?: string;
  onExerciseChange?: (exerciseId: string, completed: boolean) => void;
  onCompletedChange?: (completed: Record<string, boolean>) => void;
  onActiveSessionChange?: (sessionId: string) => void;
  onWeightChange?: (exerciseId: string, weight: string) => void;
  onExerciseSelectionChange?: (taskId: string, exerciseId: string) => void;
  onAdditionalExercisesChange?: (exercises: AdditionalExercises) => void;
  className?: string;
  compact?: boolean;
  /** Just the exercises, for use inside a day's checklist. */
  workoutOnly?: boolean;
  allowAdding?: boolean;
};

export type WeightHistoryEntry = {
  weekStart: string;
  weights: Record<string, string>;
  exerciseSelections: Record<string, string>;
  additionalExercises?: AdditionalExercises;
};

type HistoryPoint = { weekStart: string; value: number };

type PlateFaceProps = {
  session: StrengthSession;
  completed: Record<string, boolean>;
  progress: number;
};

type RestTimer = {
  exerciseId: string;
  setNumber: number;
  endsAt: number;
};

const UPPER_TARGETS = new Set([
  "abs",
  "biceps",
  "delts",
  "lats",
  "pectorals",
  "spine",
  "upper back",
]);
const LOWER_TARGETS = new Set(["abductors", "calves", "glutes", "hamstrings", "quads", "spine"]);
const MACHINE_EXERCISES = Object.values(EXERCISE_LIBRARY)
  .filter((exercise) => exercise.equipment.endsWith(" machine"))
  .sort((a, b) => a.name.localeCompare(b.name));
const MACHINE_EXERCISE_IDS = new Set(MACHINE_EXERCISES.map((exercise) => exercise.datasetId));

const DEFAULT_REST_SECONDS = 90;

function getLoggedLoad(weights: Record<string, string>, weightKey: string) {
  const values = Object.entries(weights)
    .filter(([key, raw]) => getBaseWeightKey(key) === weightKey && raw.trim() !== "")
    .map(([, raw]) => Number(raw))
    .filter((value) => Number.isFinite(value) && value >= 0);
  return values.length ? Math.max(...values) : undefined;
}

function getExerciseHistory(rows: WeightHistoryEntry[], exerciseId: string, metric: ExerciseMetric) {
  return rows.flatMap((row) => {
    const keys = new Set<string>();
    for (const exercise of Object.values(row.additionalExercises ?? {}).flat()) {
      if (exercise.exerciseId === exerciseId && exercise.metric === metric) {
        keys.add(exercise.id);
      }
    }
    for (const day of getTrainingWeek(row.weekStart)) {
      for (const task of day.tasks) {
        if ((task.metric ?? getExerciseMetric(task.id)) !== metric) continue;
        const selected = task.exerciseId ?? getSelectedExerciseId(task.id, row.exerciseSelections);
        if (selected === exerciseId) keys.add(getWeightKey(task.id, exerciseId));
        // Explicit alternative keys identify the movement even if the selection later changed.
        const alternativeKey = getWeightKey(task.id, exerciseId);
        if (!task.exerciseId && (alternativeKey !== task.id || getSelectedExerciseId(task.id, {}) === exerciseId)) keys.add(alternativeKey);
      }
    }
    const values = [...keys].flatMap((key) => {
      const value = getLoggedLoad(row.weights, key);
      return value === undefined ? [] : [value];
    });
    return values.length ? [{ weekStart: row.weekStart, value: Math.max(...values) }] : [];
  }).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}

function HistoryChart({ points, unit }: { points: HistoryPoint[]; unit: string }) {
  if (!points.length) return <p className={styles.chartEmpty}>No logged sets yet.</p>;
  const maximum = Math.max(...points.map((point) => point.value), 1);
  const minimum = Math.min(...points.map((point) => point.value));
  const floor = Math.max(0, minimum - Math.max(1, (maximum - minimum) * 0.2));
  const ceiling = maximum + Math.max(1, (maximum - floor) * 0.15);
  const dates = points.map((point) => Date.parse(point.weekStart));
  const first = dates[0];
  const last = dates[dates.length - 1];
  const x = (index: number) => first === last ? 180 : 44 + (dates[index] - first) / (last - first) * 280;
  const y = (value: number) => 150 - (value - floor) / (ceiling - floor) * 126;
  const formatDate = (date: string) => new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(date));
  return (
    <>
      <svg className={styles.historyChart} viewBox="0 0 360 180" role="img" aria-label={`Weekly maximum ${unit.toLowerCase()} progression`}>
        {[floor, (floor + ceiling) / 2, ceiling].map((value) => (
          <g key={value}>
            <line x1="44" x2="324" y1={y(value)} y2={y(value)} stroke="currentColor" opacity=".15" />
            <text x="38" y={y(value) + 4} textAnchor="end">{Math.round(value * 10) / 10}</text>
          </g>
        ))}
        <polyline points={points.map((point, index) => `${x(index)},${y(point.value)}`).join(" ")} fill="none" stroke="var(--weight-red)" strokeWidth="2.5" />
        {points.map((point, index) => (
          <circle key={point.weekStart} cx={x(index)} cy={y(point.value)} r="4" fill="var(--weight-red)">
            <title>{point.weekStart}: {point.value} {unit}</title>
          </circle>
        ))}
        <text x="44" y="172">{formatDate(points[0].weekStart)}</text>
        {points.length > 1 ? <text x="324" y="172" textAnchor="end">{formatDate(points[points.length - 1].weekStart)}</text> : null}
      </svg>
      <div className={styles.chartEntries}>
        {[...points].reverse().map((point) => <div key={point.weekStart}><span>{point.weekStart}</span><strong>{point.value} {unit}</strong></div>)}
      </div>
    </>
  );
}

function formatTimer(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

function getRelevantExerciseIds(session: StrengthSession) {
  const label = `${session.id} ${session.title} ${session.focus}`.toLowerCase();
  const targets = label.includes("upper")
    ? UPPER_TARGETS
    : label.includes("lower") || label.includes("leg")
      ? LOWER_TARGETS
      : new Set(
          session.exercises.flatMap((exercise) => {
            const guide = exercise.libraryId ? EXERCISE_LIBRARY[exercise.libraryId] : undefined;
            return guide ? [guide.target] : [];
          }),
        );

  return Object.values(EXERCISE_LIBRARY)
    .filter((exercise) => targets.size === 0 || targets.has(exercise.target))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((exercise) => exercise.datasetId);
}

function PlateFace({ session, completed, progress }: PlateFaceProps) {
  return (
    <div className={styles.plateFace}>
      <Image
        className={styles.plateImage}
        src="/weight-plate.webp"
        alt=""
        width={900}
        height={900}
        sizes="(max-width: 720px) 84vw, 520px"
      />
      <div className={styles.plateCopy}>
        <span className={styles.plateKicker}>{session.day} / THE FULL WEEK</span>
        <strong>{session.title}</strong>
        <div className={styles.plateExercises}>
          {session.exercises.map((exercise) => (
            <span
              className={completed[exercise.id] ? styles.plateExerciseDone : ""}
              key={exercise.id}
            >
              <i aria-hidden="true">{completed[exercise.id] ? "✓" : "○"}</i>
              {exercise.name}
            </span>
          ))}
        </div>
        <span className={styles.platePercent}>{progress}%</span>
      </div>
    </div>
  );
}

export default function WeightSessionDashboard({
  sessions = DEFAULT_STRENGTH_SESSIONS,
  completed: controlledCompleted,
  defaultCompleted = {},
  weights: controlledWeights,
  defaultWeights = {},
  exerciseSelections: controlledExerciseSelections,
  defaultExerciseSelections = {},
  additionalExercises: controlledAdditionalExercises,
  defaultAdditionalExercises = {},
  weightHistory = [],
  prescriptions: controlledPrescriptions,
  onPrescriptionChange,
  deloadPercent,
  activeSessionId: controlledSessionId,
  defaultSessionId,
  onExerciseChange,
  onCompletedChange,
  onActiveSessionChange,
  onWeightChange,
  onExerciseSelectionChange,
  onAdditionalExercisesChange,
  className,
  compact = false,
  workoutOnly = false,
  allowAdding = true,
}: WeightSessionDashboardProps) {
  const firstSessionId = sessions[0]?.id ?? "";
  const [internalCompleted, setInternalCompleted] =
    useState<Record<string, boolean>>(defaultCompleted);
  const [internalWeights, setInternalWeights] =
    useState<Record<string, string>>(defaultWeights);
  const [internalExerciseSelections, setInternalExerciseSelections] =
    useState<Record<string, string>>(defaultExerciseSelections);
  const [internalAdditionalExercises, setInternalAdditionalExercises] =
    useState<AdditionalExercises>(defaultAdditionalExercises);
  const [guideExerciseId, setGuideExerciseId] = useState<string | null>(null);
  const [guideTaskId, setGuideTaskId] = useState<string | null>(null);
  const [guideSetCount, setGuideSetCount] = useState(3);
  const [guideReps, setGuideReps] = useState("");
  const [internalPrescriptions, setInternalPrescriptions] = useState<Record<string, string>>({});
  const prescriptions = controlledPrescriptions ?? internalPrescriptions;
  const [expandedExerciseId, setExpandedExerciseId] = useState<string | null | undefined>(undefined);
  const [completedSets, setCompletedSets] = useState<Record<string, boolean>>({});
  const [restTimer, setRestTimer] = useState<RestTimer | null>(null);
  const [timerNow, setTimerNow] = useState(() => Date.now());
  const [isAddingExercise, setIsAddingExercise] = useState(false);
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);
  const [historyExercise, setHistoryExercise] = useState<{ name: string; unit: string; points: HistoryPoint[] } | null>(null);
  const [newExerciseId, setNewExerciseId] = useState(
    Object.keys(EXERCISE_LIBRARY)[0] ?? "",
  );
  const [newPrescription, setNewPrescription] = useState("3 × 10");
  const [newMetric, setNewMetric] = useState<ExerciseMetric>("kg");
  const [internalSessionId, setInternalSessionId] = useState(
    defaultSessionId ?? firstSessionId,
  );

  const completed = controlledCompleted ?? internalCompleted;
  const weights = controlledWeights ?? internalWeights;
  const exerciseSelections =
    controlledExerciseSelections ?? internalExerciseSelections;
  const additionalExercises =
    controlledAdditionalExercises ?? internalAdditionalExercises;
  const activeSessionId = controlledSessionId ?? internalSessionId;
  const displaySessions = useMemo(
    () =>
      sessions.map((session) => ({
        ...session,
        exercises: [
          ...session.exercises.map((exercise) => ({
            ...exercise,
            name:
              (exercise.allowAlternates === false
                ? undefined
                : getSelectedExercise(exercise.id, exerciseSelections)?.name.toUpperCase()) ??
              exercise.name,
            prescription: prescriptions[exercise.id] ?? exercise.prescription,
            metric: exercise.metric ?? getExerciseMetric(exercise.id),
          })),
          ...(additionalExercises[session.id] ?? []).flatMap((exercise) => {
            const guide = EXERCISE_LIBRARY[exercise.exerciseId];
            return guide
              ? [{
                  id: exercise.id,
                  name: guide.name.toUpperCase(),
                  prescription: exercise.prescription,
                  libraryId: exercise.exerciseId,
                  metric: exercise.metric,
                  isAdditional: true,
                  allowAlternates: false,
                }]
              : [];
          }),
        ],
      })),
    [additionalExercises, exerciseSelections, prescriptions, sessions],
  );
  const weekStart = getWeekKey();
  const lastWeekDate = new Date(`${weekStart}T12:00:00Z`);
  lastWeekDate.setUTCDate(lastWeekDate.getUTCDate() - 7);
  const lastWeekStart = lastWeekDate.toISOString().slice(0, 10);
  const allHistory = useMemo(() => [...weightHistory, { weekStart, weights, exerciseSelections, additionalExercises }], [weightHistory, weekStart, weights, exerciseSelections, additionalExercises]);
  const activeSession =
    displaySessions.find((session) => session.id === activeSessionId) ??
    displaySessions[0];
  const activeGuide = guideExerciseId
    ? EXERCISE_LIBRARY[guideExerciseId]
    : undefined;
  const relevantExerciseIds = useMemo(
    () => activeSession ? getRelevantExerciseIds(activeSession) : [],
    [activeSession],
  );

  useEffect(() => {
    if (!restTimer) return;
    const interval = window.setInterval(() => setTimerNow(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, [restTimer]);

  const restSeconds = restTimer
    ? Math.max(0, Math.ceil((restTimer.endsAt - timerNow) / 1000))
    : 0;

  useEffect(() => {
    if (!activeGuide && !historyExercise) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setGuideExerciseId(null); setHistoryExercise(null); }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [activeGuide, historyExercise]);

  const progress = useMemo(() => {
    if (!activeSession?.exercises.length) return 0;
    const done = activeSession.exercises.filter(
      (exercise) => completed[exercise.id],
    ).length;
    return Math.round((done / activeSession.exercises.length) * 100);
  }, [activeSession, completed]);

  if (!activeSession) return null;

  const isComplete = progress === 100;
  const rootClassName = [
    styles.dashboard,
    compact ? styles.compact : "",
    workoutOnly ? styles.workoutOnly : "",
    className,
  ].filter(Boolean).join(" ");

  // Until an exercise is opened or closed by hand, the workout follows along: the one being rested, then the next one to do.
  const openExerciseId = expandedExerciseId !== undefined || !workoutOnly
    ? expandedExerciseId ?? null
    : restTimer && restSeconds > 0
      ? restTimer.exerciseId
      : activeSession.exercises.find((exercise) => !completed[exercise.id])?.id ?? null;

  function selectSession(sessionId: string) {
    if (controlledSessionId === undefined) setInternalSessionId(sessionId);
    onActiveSessionChange?.(sessionId);
  }

  function toggleExercise(exerciseId: string) {
    const nextValue = !completed[exerciseId];
    const nextCompleted = { ...completed, [exerciseId]: nextValue };
    if (controlledCompleted === undefined) setInternalCompleted(nextCompleted);
    onExerciseChange?.(exerciseId, nextValue);
    onCompletedChange?.(nextCompleted);
  }

  function updateWeight(
    taskId: string,
    exerciseId: string,
    value: string,
    explicitKey?: string,
  ) {
    const normalized = value.replace(/[^0-9.]/g, "");
    const [whole = "", ...fractionParts] = normalized.split(".");
    const cleanValue = (
      fractionParts.length > 0
        ? `${whole}.${fractionParts.join("").slice(0, 2)}`
        : whole
    ).slice(0, 7);
    const weightKey = explicitKey ?? getWeightKey(taskId, exerciseId);
    if (controlledWeights === undefined) {
      setInternalWeights((current) => ({ ...current, [weightKey]: cleanValue }));
    }
    onWeightChange?.(weightKey, cleanValue);
  }

  function chooseAlternate(taskId: string) {
    const nextExerciseId = getNextExerciseId(taskId, exerciseSelections);
    if (!nextExerciseId) return;
    if (controlledExerciseSelections === undefined) {
      setInternalExerciseSelections((current) => ({
        ...current,
        [taskId]: nextExerciseId,
      }));
    }
    onExerciseSelectionChange?.(taskId, nextExerciseId);
  }

  function setAdditionalExercises(next: AdditionalExercises) {
    if (controlledAdditionalExercises === undefined) {
      setInternalAdditionalExercises(next);
    }
    onAdditionalExercisesChange?.(next);
  }

  function openExerciseGuide(exercise: StrengthExercise, exerciseId: string) {
    setGuideTaskId(exercise.id);
    setGuideSetCount(getSetCount(exercise.prescription));
    setGuideReps(exercise.prescription?.match(/[×x]\s*(\d+(?:[–-]\d+)?)/i)?.[1] ?? "");
    setGuideExerciseId(exerciseId);
  }

  function saveGuidePrescription() {
    if (!guideTaskId) return;
    const prescription = guideReps.trim()
      ? `${guideSetCount} × ${guideReps.trim()}`
      : `${guideSetCount} set${guideSetCount === 1 ? "" : "s"}`;
    const extras = additionalExercises[activeSession.id] ?? [];
    if (extras.some((exercise) => exercise.id === guideTaskId)) {
      setAdditionalExercises({
        ...additionalExercises,
        [activeSession.id]: extras.map((exercise) => exercise.id === guideTaskId ? { ...exercise, prescription } : exercise),
      });
    } else {
      if (controlledPrescriptions === undefined) {
        setInternalPrescriptions((current) => ({ ...current, [guideTaskId]: prescription }));
      }
      onPrescriptionChange?.(guideTaskId, prescription);
    }
    setGuideExerciseId(null);
  }

  function openAddExercise() {
    setEditingExerciseId(null);
    const firstExerciseId = relevantExerciseIds[0] ?? MACHINE_EXERCISES[0]?.datasetId ?? "";
    setNewExerciseId(firstExerciseId);
    setNewPrescription("3 × 10");
    setNewMetric(inferExerciseMetric(firstExerciseId));
    setIsAddingExercise(true);
  }

  function editExercise(exercise: StrengthExercise) {
    if (!exercise.libraryId) return;
    setEditingExerciseId(exercise.id);
    setNewExerciseId(exercise.libraryId);
    setNewPrescription(exercise.prescription ?? "3 × 10");
    setNewMetric(exercise.metric ?? inferExerciseMetric(exercise.libraryId));
    setIsAddingExercise(true);
  }

  function addExercise() {
    if (!newExerciseId || !EXERCISE_LIBRARY[newExerciseId]) return;
    const exercise: AdditionalExercise = {
      id: editingExerciseId ?? `extra-${crypto.randomUUID()}`,
      exerciseId: newExerciseId,
      prescription: newPrescription.trim().slice(0, 40) || "3 × 10",
      metric: newMetric,
    };
    setAdditionalExercises({
      ...additionalExercises,
      [activeSession.id]: editingExerciseId
        ? (additionalExercises[activeSession.id] ?? []).map((item) => item.id === editingExerciseId ? exercise : item)
        : [...(additionalExercises[activeSession.id] ?? []), exercise],
    });
    setIsAddingExercise(false);
  }

  function removeExercise(exerciseId: string) {
    setAdditionalExercises({
      ...additionalExercises,
      [activeSession.id]: (additionalExercises[activeSession.id] ?? []).filter(
        (exercise) => exercise.id !== exerciseId,
      ),
    });
    setExpandedExerciseId(null);
  }

  /** A ticked exercise counts as all sets done, including after a reload. */
  function isSetDone(exerciseId: string, setNumber: number) {
    return completedSets[`${exerciseId}:${setNumber}`] ?? Boolean(completed[exerciseId]);
  }

  function completeSet(
    exerciseId: string,
    setNumber: number,
    setKey: string,
    setCount: number,
    targetReps?: string,
  ) {
    if (!weights[setKey]) return;
    const completionKey = `${exerciseId}:${setNumber}`;
    const isDone = isSetDone(exerciseId, setNumber);
    const nextCompletedSets = {
      ...Object.fromEntries(Array.from({ length: setCount }, (_, index) =>
        [`${exerciseId}:${index + 1}`, isSetDone(exerciseId, index + 1)])),
      ...completedSets,
      [completionKey]: !isDone,
    };
    setCompletedSets(nextCompletedSets);
    const allSetsDone = Array.from({ length: setCount }, (_, index) =>
      Boolean(nextCompletedSets[`${exerciseId}:${index + 1}`]),
    ).every(Boolean);
    if (allSetsDone !== Boolean(completed[exerciseId])) {
      const nextCompleted = { ...completed, [exerciseId]: allSetsDone };
      if (controlledCompleted === undefined) setInternalCompleted(nextCompleted);
      onExerciseChange?.(exerciseId, allSetsDone);
      onCompletedChange?.(nextCompleted);
    }
    if (!isDone) {
      const repsKey = getSetRepsKey(setKey);
      if (targetReps && !weights[repsKey]) updateWeight(exerciseId, "", targetReps, repsKey);
      const now = new Date().getTime();
      setTimerNow(now);
      setRestTimer({
        exerciseId,
        setNumber,
        endsAt: now + DEFAULT_REST_SECONDS * 1000,
      });
    }
  }

  return (
    <section
      className={rootClassName}
      aria-labelledby={workoutOnly ? undefined : "weight-session-heading"}
      aria-label={workoutOnly ? `${activeSession.title} workout` : undefined}
      style={{ "--plate-progress": `${progress}%` } as CSSProperties}
    >
      {workoutOnly ? null : <><header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>STRENGTH SESSIONS</p>
          <h2 id="weight-session-heading">LOAD THE PLATE.</h2>
        </div>
        <div className={styles.tally} aria-live="polite">
          <strong>{progress}%</strong>
          <span>{isComplete ? "SESSION COMPLETE" : "TODAY'S LOAD"}</span>
        </div>
      </header>

      <div className={styles.sessionTabs} aria-label="Choose a strength session">
        {displaySessions.map((session) => (
          <button
            className={session.id === activeSession.id ? styles.activeTab : ""}
            key={session.id}
            type="button"
            aria-pressed={session.id === activeSession.id}
            onClick={() => selectSession(session.id)}
          >
            <span>{session.day}</span>
            {session.title}
          </button>
        ))}
      </div></>}

      <div className={workoutOnly ? undefined : styles.sessionLayout}>
        {workoutOnly ? null : <div className={`${styles.plateStage} ${isComplete ? styles.complete : ""}`}>
          <div className={styles.sparkles} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className={styles.plateObject}>
            <div className={styles.ghostPlate} aria-hidden="true">
              <PlateFace
                session={activeSession}
                completed={completed}
                progress={progress}
              />
            </div>
            <div className={styles.colourPlate} aria-hidden="true">
              <PlateFace
                session={activeSession}
                completed={completed}
                progress={progress}
              />
            </div>
          </div>
        </div>}

        <div className={styles.exercisePanel}>
          {workoutOnly ? null : <><div className={styles.exerciseHeading}>
            <div>
              <p>{activeSession.day} / {activeSession.focus}</p>
              <h3>{activeSession.title}</h3>
            </div>
            <span>{progress}%</span>
          </div>
          <div className={styles.progressTrack} aria-hidden="true">
            <i style={{ width: `${progress}%` }} />
          </div></>}
          <div className={styles.exerciseList}>
            {activeSession.exercises.map((exercise, index) => {
              const done = Boolean(completed[exercise.id]);
              const selectedExerciseId = exercise.libraryId ?? getSelectedExerciseId(
                exercise.id,
                exerciseSelections,
              );
              const exerciseGuide = selectedExerciseId
                ? EXERCISE_LIBRARY[selectedExerciseId]
                : undefined;
              const weightKey = exercise.isAdditional
                ? exercise.id
                : selectedExerciseId
                ? getWeightKey(exercise.id, selectedExerciseId)
                : exercise.id;
              const metric = exercise.metric ?? "kg";
              const unit = metric === "reps" ? "REPS" : "KG";
              const isExpanded = openExerciseId === exercise.id;
              const setCount = getSetCount(exercise.prescription);
              const currentLoad = getLoggedLoad(weights, weightKey);
              const points = selectedExerciseId ? getExerciseHistory(allHistory, selectedExerciseId, metric) : [];
              const priorPoints = points.filter((point) => point.weekStart !== weekStart);
              const previousMax = priorPoints.length ? Math.max(...priorPoints.map((point) => point.value)) : undefined;
              const max = points.length ? Math.max(...points.map((point) => point.value)) : undefined;
              const lastWeekLoad = priorPoints.find((point) => point.weekStart === lastWeekStart)?.value;
              const shownLast = workoutOnly ? priorPoints.at(-1)?.value : lastWeekLoad;
              const reps = exercise.prescription?.match(/[×x]\s*(\d+(?:[–-]\d+)?|AMRAP)/i)?.[1];
              const targetReps = metric === "kg" ? getTargetReps(exercise.prescription) : undefined;
              const deloadTarget = metric === "kg" && deloadPercent && previousMax
                ? Math.round((previousMax * deloadPercent) / 2.5) * 2.5
                : undefined;
              return (
                <div
                  className={`${styles.exerciseRow} ${done ? styles.exerciseDone : ""}`}
                  key={exercise.id}
                >
                  <button
                    className={styles.exerciseToggle}
                    type="button"
                    aria-pressed={workoutOnly ? undefined : done}
                    aria-expanded={workoutOnly ? isExpanded : undefined}
                    onClick={() => workoutOnly ? setExpandedExerciseId(isExpanded ? null : exercise.id) : toggleExercise(exercise.id)}
                  >
                    <span className={styles.exerciseIndex}>
                      {done ? "✓" : String(index + 1).padStart(2, "0")}
                    </span>
                    <span className={styles.exerciseName}>{exercise.name}</span>
                    <span className={styles.prescription}>
                      {exercise.prescription ?? "COMPLETE"}
                    </span>
                  </button>
                  <div className={styles.exerciseStats}>
                    <button
                      className={styles.setSummary}
                      type="button"
                      onClick={() => setExpandedExerciseId(isExpanded ? null : exercise.id)}
                      aria-label={`Log sets for ${exercise.name}`}
                    >
                      {workoutOnly ? <span>{exercise.prescription ?? `${setCount} SETS`}</span> : <>
                      <strong>{currentLoad ?? "—"}</strong>
                      <span>{currentLoad !== undefined ? unit : `${setCount} SET${setCount === 1 ? "" : "S"}`}</span>
                      {reps ? <small>{reps === "AMRAP" ? "AMRAP" : `${reps} REPS`}</small> : null}
                      </>}
                    </button>
                    {selectedExerciseId ? (
                      <>
                        <span className={styles.lastWeekLoad}>{workoutOnly ? "LAST" : "LAST WEEK"} {shownLast !== undefined ? `${shownLast} ${unit}` : "—"}</span>
                        <button className={styles.maxButton} type="button" aria-label={`Show history for ${exercise.name}`} onClick={() => setHistoryExercise({ name: exercise.name, unit, points })}>
                          MAX {max !== undefined ? `${max} ${unit}` : "—"} ↗
                        </button>
                      </>
                    ) : null}
                  </div>
                  {exerciseGuide ? (
                    <button
                      className={styles.infoButton}
                      type="button"
                      aria-label={`How to do ${exercise.name}`}
                      onClick={() => { if (selectedExerciseId) openExerciseGuide(exercise, selectedExerciseId); }}
                    >
                      i
                    </button>
                  ) : (
                    <span className={styles.infoSpacer} aria-hidden="true" />
                  )}
                  {workoutOnly ? (
                    <button
                      className={styles.tickButton}
                      type="button"
                      aria-pressed={done}
                      aria-label={`Mark ${exercise.name} done`}
                      onClick={() => toggleExercise(exercise.id)}
                    >
                      <span className="check">{done ? "✓" : ""}</span>
                    </button>
                  ) : <button
                    className={styles.moreButton}
                    type="button"
                    aria-expanded={isExpanded}
                    aria-label={`${isExpanded ? "Hide" : "Show"} options for ${exercise.name}`}
                    onClick={() => setExpandedExerciseId(isExpanded ? null : exercise.id)}
                  >
                    {isExpanded ? "×" : "···"}
                  </button>}
                  {isExpanded ? (
                    <div className={styles.exerciseControls}>
                      <div className={styles.setLogger}>
                        <div className={styles.setLoggerHeading}>
                          <span>LOG EACH SET</span>
                          {deloadTarget ? (
                            <strong>DELOAD TARGET · {deloadTarget} KG <small>60% OF {previousMax} KG</small></strong>
                          ) : null}
                        </div>
                        <div className={styles.setGrid}>
                          {Array.from({ length: setCount }, (_, setIndex) => {
                            const setNumber = setIndex + 1;
                            const setKey = getSetWeightKey(weightKey, setNumber);
                            const setDone = isSetDone(exercise.id, setNumber);
                            return (
                              <div className={setDone ? styles.setDone : ""} key={setKey}>
                                <span>SET {setNumber}</span>
                                <label>
                                  <input
                                    type="text"
                                    inputMode={metric === "reps" ? "numeric" : "decimal"}
                                    value={weights[setKey] ?? ""}
                                    onChange={(event) => {
                                      if (selectedExerciseId) {
                                        updateWeight(exercise.id, selectedExerciseId, event.target.value, setKey);
                                      }
                                    }}
                                    placeholder={deloadTarget ? String(deloadTarget) : "—"}
                                    aria-label={`${unit} for ${exercise.name}, set ${setNumber}`}
                                  />
                                  <small>{unit}</small>
                                </label>
                                {targetReps ? (
                                  <label className={styles.setReps}>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={weights[getSetRepsKey(setKey)] ?? ""}
                                      onChange={(event) => updateWeight(exercise.id, "", event.target.value.replace(/\D/g, "").slice(0, 3), getSetRepsKey(setKey))}
                                      placeholder={targetReps}
                                      aria-label={`Reps for ${exercise.name}, set ${setNumber}`}
                                    />
                                    <small>REPS</small>
                                  </label>
                                ) : null}
                                <button
                                  type="button"
                                  disabled={!weights[setKey]}
                                  onClick={() => completeSet(exercise.id, setNumber, setKey, setCount, targetReps)}
                                >
                                  {setDone ? "✓" : "DONE"}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                        {restTimer?.exerciseId === exercise.id ? (
                          <div className={`${styles.restTimer} ${restSeconds === 0 ? styles.restReady : ""}`} aria-live="polite">
                            <span>{restSeconds === 0 ? "READY FOR YOUR NEXT SET" : `RESTING AFTER SET ${restTimer.setNumber}`}</span>
                            <strong>{formatTimer(restSeconds)}</strong>
                            <button type="button" onClick={() => setRestTimer(null)}>
                              {restSeconds === 0 ? "CLEAR" : "SKIP"}
                            </button>
                            <i style={{ width: `${(restSeconds / DEFAULT_REST_SECONDS) * 100}%` }} />
                          </div>
                        ) : null}
                        <div className={styles.setActions}>
                          {!exercise.isAdditional && exerciseGuide && exercise.allowAlternates !== false ? (
                            <button className={styles.alternateButton} type="button" onClick={() => chooseAlternate(exercise.id)}>
                              ALTERNATE ↻
                            </button>
                          ) : exercise.isAdditional ? (
                            <div className={styles.editActions}>
                              <button className={styles.alternateButton} type="button" onClick={() => editExercise(exercise)}>EDIT</button>
                              <button className={styles.removeButton} type="button" onClick={() => removeExercise(exercise.id)}>REMOVE</button>
                            </div>
                          ) : <span />}

                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          {allowAdding ? <button className={styles.addExerciseButton} type="button" onClick={openAddExercise}>
            + ADD EXERCISE
          </button> : null}
          <p className={styles.hint}>
            {workoutOnly ? "Tap an exercise to log its sets." : "Open a movement to log every set."} Marking a set done fills in the planned reps if you left them blank, and starts a 90-second rest timer.
          </p>
        </div>
      </div>

      {historyExercise ? (
        <div className={styles.guideBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setHistoryExercise(null); }}>
          <section className={`${styles.guideDialog} ${styles.textGuideDialog}`} role="dialog" aria-modal="true" aria-labelledby="history-title">
            <button className={styles.guideClose} type="button" aria-label="Close history" onClick={() => setHistoryExercise(null)}>×</button>
            <div className={styles.guideCopy}>
              <p>WEIGHT PROGRESSION · WEEKLY MAX</p>
              <h3 id="history-title">{historyExercise.name}</h3>
              <HistoryChart points={historyExercise.points} unit={historyExercise.unit} />
            </div>
          </section>
        </div>
      ) : null}

      {activeGuide ? (
        <div
          className={styles.guideBackdrop}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setGuideExerciseId(null);
          }}
        >
          <section
            className={`${styles.guideDialog} ${activeGuide.gifUrl ? "" : styles.textGuideDialog}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="exercise-guide-title"
          >
            <button
              className={styles.guideClose}
              type="button"
              onClick={() => setGuideExerciseId(null)}
              aria-label="Close exercise guide"
              autoFocus
            >
              ×
            </button>
            {activeGuide.gifUrl ? (
              <div className={styles.guideMedia}>
                <Image
                  src={activeGuide.gifUrl}
                  alt={`${activeGuide.name} exercise demonstration`}
                  width={180}
                  height={180}
                  unoptimized
                />
                <a
                  href="https://gymvisual.com/"
                  target="_blank"
                  rel="noreferrer"
                >
                  © Gym visual
                </a>
              </div>
            ) : null}
            <div className={styles.guideCopy}>
              <p>EXERCISE GUIDE{activeGuide.gifUrl ? ` · ${activeGuide.datasetId}` : ""}</p>
              <h3 id="exercise-guide-title">{activeGuide.name}</h3>
              <form className={styles.guidePrescription} onSubmit={(event) => { event.preventDefault(); saveGuidePrescription(); }}>
                <label>
                  SETS
                  <input type="number" min={1} max={6} required value={guideSetCount} onChange={(event) => setGuideSetCount(Number(event.target.value))} />
                </label>
                <label>
                  REPS PER SET
                  <input value={guideReps} onChange={(event) => setGuideReps(event.target.value)} pattern="[1-9][0-9]*(?:(?:-|–)[1-9][0-9]*)?" maxLength={12} placeholder="—" inputMode="numeric" />
                </label>
                <button type="submit">SAVE</button>
              </form>
              <dl>
                <div><dt>Equipment</dt><dd>{activeGuide.equipment}</dd></div>
                <div><dt>Target</dt><dd>{activeGuide.target}</dd></div>
                {activeGuide.muscles.length > 0 ? (
                  <div><dt>Also works</dt><dd>{activeGuide.muscles.join(", ")}</dd></div>
                ) : null}
              </dl>
              <ol>
                {activeGuide.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
              {activeGuide.gifUrl ? (
                <a
                  className={styles.datasetLink}
                  href="https://github.com/hasaneyldrm/exercises-dataset"
                  target="_blank"
                  rel="noreferrer"
                >
                  SOURCE DATASET ↗
                </a>
              ) : null}
            </div>
          </section>
        </div>
      ) : null}

      {isAddingExercise ? (
        <div
          className={styles.guideBackdrop}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsAddingExercise(false);
          }}
        >
          <section
            className={`${styles.guideDialog} ${styles.addDialog}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-exercise-title"
          >
            <button
              className={styles.guideClose}
              type="button"
              onClick={() => setIsAddingExercise(false)}
              aria-label="Close add exercise"
            >
              ×
            </button>
            <div className={styles.addExerciseForm}>
              <p>ADD TO {activeSession.title}</p>
              <h3 id="add-exercise-title">{editingExerciseId ? "EDIT EXERCISE" : "ONE MORE."}</h3>
              <label>
                EXERCISE
                <select
                  value={newExerciseId}
                  onChange={(event) => {
                    setNewExerciseId(event.target.value);
                    setNewMetric(inferExerciseMetric(event.target.value));
                  }}
                >
                  <optgroup label="Other exercises for this session">
                    {[...new Set([...relevantExerciseIds, newExerciseId])].filter((id) => !MACHINE_EXERCISE_IDS.has(id)).map((id) => (
                      <option key={id} value={id}>{EXERCISE_LIBRARY[id].name}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Machine exercises">
                    {MACHINE_EXERCISES.map((exercise) => (
                      <option key={exercise.datasetId} value={exercise.datasetId}>
                        {exercise.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <label>
                SETS / REPS
                <input
                  value={newPrescription}
                  maxLength={40}
                  onChange={(event) => setNewPrescription(event.target.value)}
                />
              </label>
              <fieldset>
                <legend>LOG THIS EXERCISE IN</legend>
                <button
                  className={newMetric === "kg" ? styles.metricActive : ""}
                  type="button"
                  onClick={() => setNewMetric("kg")}
                >
                  KG
                </button>
                <button
                  className={newMetric === "reps" ? styles.metricActive : ""}
                  type="button"
                  onClick={() => setNewMetric("reps")}
                >
                  REPS
                </button>
              </fieldset>
              <button className={styles.confirmAddButton} type="button" onClick={addExercise}>
                {editingExerciseId ? "SAVE CHANGES" : "ADD TO SESSION"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}
