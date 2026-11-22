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
import { getSetCount, getSetWeightKey } from "@/lib/strength-progress";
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
      { id: "mon-accessory", name: "PULL-UPS", prescription: "3 × AMRAP" },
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
};

export type WeightHistoryEntry = {
  weekStart: string;
  weights: Record<string, string>;
  exerciseSelections: Record<string, string>;
};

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
  "upper back",
]);
const LOWER_TARGETS = new Set(["abductors", "calves", "glutes", "quads"]);
const DEFAULT_REST_SECONDS = 90;

function getLoggedLoad(weights: Record<string, string>, weightKey: string, setCount: number) {
  const setLoads = Array.from({ length: setCount }, (_, index) =>
    Number(weights[getSetWeightKey(weightKey, index + 1)]),
  ).filter((value) => Number.isFinite(value) && value > 0);
  if (setLoads.length > 0) return Math.max(...setLoads);
  const legacyLoad = Number(weights[weightKey]);
  return Number.isFinite(legacyLoad) && legacyLoad > 0 ? legacyLoad : undefined;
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
  const [expandedExerciseId, setExpandedExerciseId] = useState<string | null>(null);
  const [completedSets, setCompletedSets] = useState<Record<string, boolean>>({});
  const [restTimer, setRestTimer] = useState<RestTimer | null>(null);
  const [timerNow, setTimerNow] = useState(() => Date.now());
  const [isAddingExercise, setIsAddingExercise] = useState(false);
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
    [additionalExercises, exerciseSelections, sessions],
  );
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
    if (!activeGuide) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setGuideExerciseId(null);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [activeGuide]);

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
    className,
  ].filter(Boolean).join(" ");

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

  function openAddExercise() {
    const firstExerciseId = relevantExerciseIds[0] ?? "";
    setNewExerciseId(firstExerciseId);
    setNewPrescription("3 × 10");
    setNewMetric(inferExerciseMetric(firstExerciseId));
    setIsAddingExercise(true);
  }

  function addExercise() {
    if (!newExerciseId || !EXERCISE_LIBRARY[newExerciseId]) return;
    const exercise: AdditionalExercise = {
      id: `extra-${crypto.randomUUID()}`,
      exerciseId: newExerciseId,
      prescription: newPrescription.trim().slice(0, 40) || "3 × 10",
      metric: newMetric,
    };
    setAdditionalExercises({
      ...additionalExercises,
      [activeSession.id]: [
        ...(additionalExercises[activeSession.id] ?? []),
        exercise,
      ],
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

  function completeSet(
    exerciseId: string,
    setNumber: number,
    setKey: string,
    setCount: number,
  ) {
    if (!weights[setKey]) return;
    const completionKey = `${exerciseId}:${setNumber}`;
    const isDone = Boolean(completedSets[completionKey]);
    const nextCompletedSets = { ...completedSets, [completionKey]: !isDone };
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
      aria-labelledby="weight-session-heading"
      style={{ "--plate-progress": `${progress}%` } as CSSProperties}
    >
      <header className={styles.header}>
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
      </div>

      <div className={styles.sessionLayout}>
        <div className={`${styles.plateStage} ${isComplete ? styles.complete : ""}`}>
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
        </div>

        <div className={styles.exercisePanel}>
          <div className={styles.exerciseHeading}>
            <div>
              <p>{activeSession.day} / {activeSession.focus}</p>
              <h3>{activeSession.title}</h3>
            </div>
            <span>{progress}%</span>
          </div>
          <div className={styles.progressTrack} aria-hidden="true">
            <i style={{ width: `${progress}%` }} />
          </div>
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
              const isExpanded = expandedExerciseId === exercise.id;
              const setCount = getSetCount(exercise.prescription);
              const currentLoad = getLoggedLoad(weights, weightKey, setCount);
              const previousMax = metric === "kg"
                ? weightHistory.reduce<number | undefined>((highest, history) => {
                    const load = getLoggedLoad(history.weights, weightKey, setCount);
                    if (load === undefined) return highest;
                    return highest === undefined ? load : Math.max(highest, load);
                  }, undefined)
                : undefined;
              const deloadTarget = deloadPercent && previousMax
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
                    aria-pressed={done}
                    onClick={() => toggleExercise(exercise.id)}
                  >
                    <span className={styles.exerciseIndex}>
                      {done ? "✓" : String(index + 1).padStart(2, "0")}
                    </span>
                    <span className={styles.exerciseName}>{exercise.name}</span>
                    <span className={styles.prescription}>
                      {exercise.prescription ?? "COMPLETE"}
                    </span>
                  </button>
                  <button
                    className={styles.setSummary}
                    type="button"
                    onClick={() => setExpandedExerciseId(isExpanded ? null : exercise.id)}
                    aria-label={`Log sets for ${exercise.name}`}
                  >
                    <strong>{currentLoad ?? "—"}</strong>
                    <span>{currentLoad ? unit : `${setCount} SET${setCount === 1 ? "" : "S"}`}</span>
                  </button>
                  {exerciseGuide ? (
                    <button
                      className={styles.infoButton}
                      type="button"
                      aria-label={`How to do ${exercise.name}`}
                      onClick={() => setGuideExerciseId(selectedExerciseId ?? null)}
                    >
                      i
                    </button>
                  ) : (
                    <span className={styles.infoSpacer} aria-hidden="true" />
                  )}
                  <button
                    className={styles.moreButton}
                    type="button"
                    aria-expanded={isExpanded}
                    aria-label={`${isExpanded ? "Hide" : "Show"} options for ${exercise.name}`}
                    onClick={() => setExpandedExerciseId(isExpanded ? null : exercise.id)}
                  >
                    {isExpanded ? "×" : "···"}
                  </button>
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
                            const completionKey = `${exercise.id}:${setNumber}`;
                            const setDone = Boolean(completedSets[completionKey]);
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
                                <button
                                  type="button"
                                  disabled={!weights[setKey]}
                                  onClick={() => completeSet(exercise.id, setNumber, setKey, setCount)}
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
                            <button className={styles.removeButton} type="button" onClick={() => removeExercise(exercise.id)}>
                              REMOVE
                            </button>
                          ) : <span />}
                          <div className={styles.weightHistory} aria-label={`Previous weights for ${exercise.name}`}>
                            {weightHistory.slice(0, 2).map((history, historyIndex) => {
                              const historyLoad = getLoggedLoad(history.weights, weightKey, setCount);
                              return (
                                <span key={history.weekStart}>
                                  {historyIndex === 0 ? "LAST WEEK" : "2 WEEKS"}
                                  <strong>{historyLoad ? `${historyLoad} ${unit}` : "—"}</strong>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          <button className={styles.addExerciseButton} type="button" onClick={openAddExercise}>
            + ADD EXERCISE
          </button>
          <p className={styles.hint}>
            Open a movement to log every set. Marking a set done starts a 90-second rest timer.
          </p>
        </div>
      </div>

      {activeGuide ? (
        <div
          className={styles.guideBackdrop}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setGuideExerciseId(null);
          }}
        >
          <section
            className={styles.guideDialog}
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
            <div className={styles.guideCopy}>
              <p>EXERCISE GUIDE · {activeGuide.datasetId}</p>
              <h3 id="exercise-guide-title">{activeGuide.name}</h3>
              <dl>
                <div><dt>Equipment</dt><dd>{activeGuide.equipment}</dd></div>
                <div><dt>Target</dt><dd>{activeGuide.target}</dd></div>
                <div><dt>Also works</dt><dd>{activeGuide.muscles.join(", ")}</dd></div>
              </dl>
              <ol>
                {activeGuide.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
              <a
                className={styles.datasetLink}
                href="https://github.com/hasaneyldrm/exercises-dataset"
                target="_blank"
                rel="noreferrer"
              >
                SOURCE DATASET ↗
              </a>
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
              <h3 id="add-exercise-title">ONE MORE.</h3>
              <label>
                EXERCISE
                <select
                  value={newExerciseId}
                  onChange={(event) => {
                    setNewExerciseId(event.target.value);
                    setNewMetric(inferExerciseMetric(event.target.value));
                  }}
                >
                  {relevantExerciseIds.map((exerciseId) => EXERCISE_LIBRARY[exerciseId]).map((exercise) => (
                      <option key={exercise.datasetId} value={exercise.datasetId}>
                        {exercise.name}
                      </option>
                    ))}
                </select>
                <small>
                  Showing movements relevant to this {activeSession.title.toLowerCase()} session.
                </small>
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
                ADD TO SESSION
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}
