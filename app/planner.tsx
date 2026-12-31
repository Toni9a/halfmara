"use client";

import Image from "next/image";
import { useEffect, useState, type CSSProperties } from "react";
import type { AuthUser } from "@/lib/auth";
import ShoeCustomizer, {
  DEFAULT_SHOE,
  shoeTones,
  type ShoeTone,
} from "./shoe-customizer";
import WeightSessionDashboard, {
  type StrengthSession,
  type WeightHistoryEntry,
  type WeightSessionDashboardProps,
} from "./weight-session-dashboard";
import HealthSyncPanel from "./health-sync-panel";
import RoutineAssistant from "./routine-assistant";
import ProfileSharing from "./profile-sharing";
import { getLocalDate, getWeekKey, shiftWeekKey } from "@/lib/week-key";
import {
  type AdditionalExercise,
  type AdditionalExercises,
  getNextExerciseId,
} from "@/lib/exercise-library";
import {
  EMPTY_ROUTINE_OVERRIDES,
  TRAINING_DAYS,
  type RoutineOverrides,
  type RoutineProposal,
} from "@/lib/routine-ai";
import TodayPanel from "./today-panel";
import TaskChecklist, { type Workout } from "./task-checklist";
import { getDrillSetKeys } from "@/lib/drill-log";
import { parseWidgetTicks, withoutWidgetTicks } from "@/lib/widget-ticks";
import { getMarathonWeekInfo } from "@/lib/marathon-plan";
import {
  canReopenWeek,
  getRunSessionsForWeek,
  getStrengthSessionId,
  getTrainingWeek,
  isDayComplete,
  isMarathonWeek,
  isTaperWeek,
  TAPER_NOTES,
  type TrainingDay as Day,
  type TrainingTask as Task,
} from "@/lib/training-plan";

const LEGACY_NOTES_STORAGE_KEY = "full-week-v2-notes";
const LEGACY_OWNER_STORAGE_KEY = "full-week-v3-legacy-owner";

type OpenDay = { weekKey: string; day: string };

/** Shows this week, or an earlier week reopened to finish a day. The key gives each week its own state. */
export default function Planner({ user }: { user: AuthUser }) {
  const [currentWeek] = useState(() => getWeekKey());
  const [open, setOpen] = useState<OpenDay | null>(null);
  const weekKey = open?.weekKey ?? currentWeek;
  return (
    <WeekPlanner
      key={weekKey}
      user={user}
      weekKey={weekKey}
      currentWeek={currentWeek}
      initialDay={open?.day ?? null}
      onOpenWeek={setOpen}
    />
  );
}

function WeekPlanner({ user, weekKey, currentWeek, initialDay, onOpenWeek }: {
  user: AuthUser;
  weekKey: string;
  currentWeek: string;
  initialDay: string | null;
  onOpenWeek: (open: OpenDay | null) => void;
}) {
  const pastWeek = weekKey !== currentWeek;
  const [activeDay, setActiveDay] = useState<string | null>(initialDay);
  const [loadFailed, setLoadFailed] = useState(false);
  const [completed, setCompleted] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [exerciseSelections, setExerciseSelections] =
    useState<Record<string, string>>({});
  const [additionalExercises, setAdditionalExercises] =
    useState<AdditionalExercises>({});
  const [routineOverrides, setRoutineOverrides] =
    useState<RoutineOverrides>(EMPTY_ROUTINE_OVERRIDES);
  const [weightHistory, setWeightHistory] = useState<WeightHistoryEntry[]>([]);
  const [updatedAt, setUpdatedAt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [syncReady, setSyncReady] = useState(false);
  const [widgetNotice, setWidgetNotice] = useState("");
  const [shoeImage, setShoeImage] = useState(DEFAULT_SHOE);
  const [shoeTone, setShoeTone] = useState<ShoeTone>("original");
  const [shoeLoaded, setShoeLoaded] = useState(false);
  const week = getTrainingWeek(weekKey);
  const taperWeek = isTaperWeek(weekKey);
  const marathonWeek = isMarathonWeek(weekKey);
  const marathonInfo = getMarathonWeekInfo(weekKey);
  const [todayDate, setTodayDate] = useState(() => getLocalDate());
  const allTasks = week.flatMap((day) => day.tasks);
  const runSessions = getRunSessionsForWeek(week);
  const completedStorageKey = `full-week-v4-${user.id}-${weekKey}-completed`;
  const notesStorageKey = `full-week-v4-${user.id}-${weekKey}-notes`;
  const weightsStorageKey = `full-week-v4-${user.id}-${weekKey}-weights`;
  const selectionsStorageKey = `full-week-v4-${user.id}-${weekKey}-exercise-selections`;
  const additionalExercisesStorageKey = `full-week-v4-${user.id}-${weekKey}-additional-exercises`;
  const routineOverridesStorageKey = `full-week-v4-${user.id}-${weekKey}-routine-overrides`;
  const updatedAtStorageKey = `full-week-v4-${user.id}-${weekKey}-updated-at`;
  const shoeImageStorageKey = `full-week-v3-${user.id}-shoe-image`;
  const shoeToneStorageKey = `full-week-v3-${user.id}-shoe-tone`;

  useEffect(() => {
    const checkForNewWeek = () => {
      if (getWeekKey() !== currentWeek) window.location.reload();
      else setTodayDate(getLocalDate());
    };
    const interval = window.setInterval(checkForNewWeek, 60_000);
    document.addEventListener("visibilitychange", checkForNewWeek);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", checkForNewWeek);
    };
  }, [currentWeek]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const storedImage = localStorage.getItem(shoeImageStorageKey);
      const storedTone = localStorage.getItem(
        shoeToneStorageKey,
      ) as ShoeTone | null;
      if (
        storedTone === "original" ||
        storedTone === "pink" ||
        storedTone === "red" ||
        storedTone === "black"
      ) {
        setShoeTone(storedTone);
        const preset = shoeTones.find((option) => option.id === storedTone);
        setShoeImage(
          storedTone === "original"
            ? storedImage || DEFAULT_SHOE
            : preset?.image || DEFAULT_SHOE,
        );
      } else if (storedImage) {
        setShoeImage(storedImage);
      }
      setShoeLoaded(true);
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [shoeImageStorageKey, shoeToneStorageKey]);

  useEffect(() => {
    if (!shoeLoaded) return;
    try {
      localStorage.setItem(shoeImageStorageKey, shoeImage);
      localStorage.setItem(shoeToneStorageKey, shoeTone);
    } catch {
      console.info("The custom shoe is too large to remember in this browser.");
    }
  }, [
    shoeImage,
    shoeImageStorageKey,
    shoeLoaded,
    shoeTone,
    shoeToneStorageKey,
  ]);

  useEffect(() => {
    const controller = new AbortController();

    const reconcileProgress = async (
      localCompleted: Record<string, boolean>,
      localNotes: Record<string, string>,
      localWeights: Record<string, string>,
      localSelections: Record<string, string>,
      localAdditionalExercises: AdditionalExercises,
      localRoutineOverrides: RoutineOverrides,
      localUpdatedAt: number,
    ) => {
      try {
        const response = await fetch(`/api/progress?week=${weekKey}`, {
          signal: controller.signal,
        });

        if (response.ok) {
          const remote = (await response.json()) as {
            completed: Record<string, boolean>;
            notes: Record<string, string>;
            weights: Record<string, string>;
            exerciseSelections: Record<string, string>;
            additionalExercises: AdditionalExercises;
            routineOverrides: RoutineOverrides;
            weightHistory: WeightHistoryEntry[];
            updatedAt: number;
          };

          setWeightHistory(remote.weightHistory ?? []);

          if (remote.updatedAt > localUpdatedAt) {
            setCompleted(remote.completed);
            setNotes(remote.notes);
            setWeights(remote.weights ?? {});
            setExerciseSelections(remote.exerciseSelections ?? {});
            setAdditionalExercises(remote.additionalExercises ?? {});
            setRoutineOverrides(remote.routineOverrides ?? EMPTY_ROUTINE_OVERRIDES);
            setUpdatedAt(remote.updatedAt);
          } else {
            // Sets added elsewhere that this browser has not seen yet.
            setWeights((current) => ({ ...remote.weights, ...current }));
          }
        }

        if (response.ok || response.status === 404) {
          setSyncReady(true);
        } else {
          setLoadFailed(true);
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setLoadFailed(true);
          console.info("Database sync is unavailable; using browser storage.");
        }
      }
    };

    try {
      const legacyOwner = localStorage.getItem(LEGACY_OWNER_STORAGE_KEY);
      const canImportLegacyNotes = !pastWeek && (!legacyOwner || legacyOwner === user.id);
      const localCompleted = JSON.parse(
        localStorage.getItem(completedStorageKey) || "{}",
      ) as Record<string, boolean>;
      const localNotes = JSON.parse(
        localStorage.getItem(notesStorageKey) ||
          (canImportLegacyNotes ? localStorage.getItem(LEGACY_NOTES_STORAGE_KEY) : null) ||
          "{}",
      ) as Record<string, string>;
      const storedUpdatedAt = Number(
        localStorage.getItem(updatedAtStorageKey) || "0",
      );
      const localWeights = JSON.parse(
        localStorage.getItem(weightsStorageKey) || "{}",
      ) as Record<string, string>;
      const localSelections = JSON.parse(
        localStorage.getItem(selectionsStorageKey) || "{}",
      ) as Record<string, string>;
      const localAdditionalExercises = JSON.parse(
        localStorage.getItem(additionalExercisesStorageKey) || "{}",
      ) as AdditionalExercises;
      const localRoutineOverrides = JSON.parse(
        localStorage.getItem(routineOverridesStorageKey) ||
          JSON.stringify(EMPTY_ROUTINE_OVERRIDES),
      ) as RoutineOverrides;
      const hasLocalData =
        Object.keys(localCompleted).length > 0 ||
        Object.keys(localNotes).length > 0 ||
        Object.keys(localWeights).length > 0 ||
        Object.keys(localSelections).length > 0 ||
        Object.keys(localAdditionalExercises).length > 0;
      const hasRoutineOverrides =
        Object.keys(localRoutineOverrides.moves ?? {}).length > 0 ||
        Object.keys(localRoutineOverrides.replacements ?? {}).length > 0 ||
        Object.keys(localRoutineOverrides.prescriptions ?? {}).length > 0;
      const localUpdatedAt =
        // An earlier week without a saved time must never count as newer than the database.
        storedUpdatedAt || (!pastWeek && (hasLocalData || hasRoutineOverrides) ? Date.now() : 0);

      setCompleted(localCompleted);
      setNotes(localNotes);
      setWeights(localWeights);
      setExerciseSelections(localSelections);
      setAdditionalExercises(localAdditionalExercises);
      setRoutineOverrides(localRoutineOverrides);
      setUpdatedAt(localUpdatedAt);
      if (canImportLegacyNotes && Object.keys(localNotes).length > 0) {
        localStorage.setItem(LEGACY_OWNER_STORAGE_KEY, user.id);
      }
      void reconcileProgress(
        localCompleted,
        localNotes,
        localWeights,
        localSelections,
        localAdditionalExercises,
        localRoutineOverrides,
        localUpdatedAt,
      );
    } finally {
      setLoaded(true);
    }

    return () => controller.abort();
  }, [
    completedStorageKey,
    additionalExercisesStorageKey,
    notesStorageKey,
    pastWeek,
    routineOverridesStorageKey,
    selectionsStorageKey,
    updatedAtStorageKey,
    user.id,
    weekKey,
    weightsStorageKey,
  ]);

  // Ticks from the phone widget wait for the saved progress, so they land on top of it.
  useEffect(() => {
    if (!loaded || !syncReady) return;
    const timeout = window.setTimeout(() => {
      const validIds = new Set(getTrainingWeek(weekKey).flatMap((day) => day.tasks.map((task) => task.id)));
      const sent = parseWidgetTicks(window.location.search, validIds);
      if (!sent) return;
      window.history.replaceState(null, "", withoutWidgetTicks(window.location.href));
      const count = Object.keys(sent.ticks).length;
      if (sent.weekStart !== weekKey) {
        setWidgetNotice("Those widget ticks are from another week, so they were not saved.");
      } else if (count > 0) {
        setCompleted((current) => ({ ...current, ...sent.ticks }));
        setUpdatedAt(Date.now());
        setWidgetNotice(`${count} ${count === 1 ? "change" : "changes"} saved from your widget.`);
      }
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [loaded, syncReady, weekKey]);

  useEffect(() => {
    if (!loaded) return;
    localStorage.setItem(completedStorageKey, JSON.stringify(completed));
    localStorage.setItem(notesStorageKey, JSON.stringify(notes));
    localStorage.setItem(weightsStorageKey, JSON.stringify(weights));
    localStorage.setItem(
      selectionsStorageKey,
      JSON.stringify(exerciseSelections),
    );
    localStorage.setItem(
      additionalExercisesStorageKey,
      JSON.stringify(additionalExercises),
    );
    localStorage.setItem(
      routineOverridesStorageKey,
      JSON.stringify(routineOverrides),
    );
    localStorage.setItem(updatedAtStorageKey, String(updatedAt));
  }, [
    completed,
    additionalExercises,
    additionalExercisesStorageKey,
    completedStorageKey,
    loaded,
    notes,
    notesStorageKey,
    routineOverrides,
    routineOverridesStorageKey,
    exerciseSelections,
    selectionsStorageKey,
    updatedAt,
    updatedAtStorageKey,
    weights,
    weightsStorageKey,
  ]);

  useEffect(() => {
    if (!loaded || !syncReady || updatedAt === 0) return;

    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      void fetch(`/api/progress?week=${weekKey}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          completed,
          notes,
          weights,
          exerciseSelections,
          additionalExercises,
          routineOverrides,
          updatedAt,
        }),
        signal: controller.signal,
      }).catch((error) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          console.info("Database sync is unavailable; progress remains saved locally.");
        }
      });
    }, 600);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [
    completed,
    additionalExercises,
    exerciseSelections,
    loaded,
    notes,
    routineOverrides,
    syncReady,
    updatedAt,
    weekKey,
    weights,
  ]);

  const effectiveWeek = (() => {
    const plannedWeek = getTrainingWeek(weekKey);
    const days = plannedWeek.map((day) => ({ ...day, tasks: [] as Task[] }));
    const byName = new Map(days.map((day) => [day.day, day]));
    for (const sourceDay of plannedWeek) {
      for (const task of sourceDay.tasks) {
        const replacement = routineOverrides.replacements?.[task.id];
        const nextTask = {
          ...task,
          title: replacement?.title ?? task.title,
          detail: routineOverrides.prescriptions?.[task.id] ?? replacement?.detail ?? task.detail,
        };
        const destination = routineOverrides.moves?.[task.id] ?? sourceDay.day;
        (byName.get(destination) ?? byName.get(sourceDay.day))?.tasks.push(nextTask);
      }
    }
    return days;
  })();
  const strengthSessions: StrengthSession[] | undefined = (() => {
    if (!taperWeek && !marathonWeek) return undefined;
    return getTrainingWeek(weekKey).flatMap((day) => {
      const exercises = day.tasks
        .filter((task) => task.category === "strength")
        .map((task) => ({
          id: task.id,
          name: task.title,
          prescription: task.detail,
          libraryId: task.exerciseId,
          metric: task.metric,
          allowAlternates: marathonWeek && !task.exerciseId,
        }));
      if (exercises.length === 0) return [];
      return [{
        id: getStrengthSessionId(day.day) ?? `taper-${day.short.toLowerCase()}`,
        day: day.short,
        title: day.label,
        focus: day.focus,
        exercises,
      }];
    });
  })();
  const workoutProps = {
    completed,
    weights,
    exerciseSelections,
    additionalExercises,
    weightHistory,
    prescriptions: routineOverrides.prescriptions,
    onPrescriptionChange: (taskId, prescription) => {
      setRoutineOverrides((current) => ({
        ...current,
        prescriptions: { ...current.prescriptions, [taskId]: prescription },
      }));
      setUpdatedAt(Date.now());
    },
    deloadPercent: taperWeek ? 0.6 : undefined,
    onExerciseChange: (exerciseId, isComplete) => {
      setCompleted((current) => ({
        ...current,
        [exerciseId]: isComplete,
      }));
      setUpdatedAt(Date.now());
    },
    onWeightChange: (weightKey, weight) => {
      setWeights((current) => ({ ...current, [weightKey]: weight }));
      setUpdatedAt(Date.now());
    },
    onExerciseSelectionChange: (taskId, exerciseId) => {
      setExerciseSelections((current) => ({
        ...current,
        [taskId]: exerciseId,
      }));
      setUpdatedAt(Date.now());
    },
    onAdditionalExercisesChange: (exercises) => {
      setAdditionalExercises(exercises);
      setUpdatedAt(Date.now());
    },
  } satisfies WeightSessionDashboardProps;
  const workoutFor = (day: Day): Workout | undefined => {
    const session = strengthSessions?.find((item) => item.day === day.short);
    if (!marathonWeek || !session) return undefined;
    const inSession = new Set(session.exercises.map((exercise) => exercise.id));
    const lifts = day.tasks.filter((task) => inSession.has(task.id));
    const host = lifts.find((task) => task.group === "gym") ?? lifts[0];
    if (!host) return undefined;
    const taskIds = lifts.map((task) => task.id);
    const ids = [...taskIds, ...extrasFor(day).map((exercise) => exercise.id)];
    return {
      hostId: host.id,
      taskIds,
      done: ids.filter((id) => completed[id]).length,
      total: ids.length,
      content: (
        <WeightSessionDashboard
          key={session.id}
          workoutOnly
          allowAdding={Boolean(getStrengthSessionId(day.day))}
          sessions={[{ ...session, exercises: session.exercises.filter((exercise) => taskIds.includes(exercise.id)) }]}
          {...workoutProps}
        />
      ),
    };
  };
  const active = effectiveWeek.find((day) => day.day === activeDay) ?? null;
  const finishedCount = allTasks.filter((task) => completed[task.id]).length;
  const finishedRuns = runSessions.filter((session) =>
    session.taskIds.some((taskId) => completed[taskId]),
  ).length;

  const toggleTask = (key: string) => {
    setCompleted((current) => ({ ...current, [key]: !current[key] }));
    setUpdatedAt(Date.now());
  };
  const logDrill = (task: Task, key: string, value: string) => {
    const next = { ...weights, [key]: value };
    setWeights((current) => ({ ...current, [key]: value }));
    if (getDrillSetKeys(task).every((setKey) => next[setKey])) {
      setCompleted((current) => ({ ...current, [task.id]: true }));
    }
    setUpdatedAt(Date.now());
  };
  const alternateTask = (taskId: string) => {
    const nextExerciseId = getNextExerciseId(taskId, exerciseSelections);
    if (!nextExerciseId) return;
    setExerciseSelections((current) => ({ ...current, [taskId]: nextExerciseId }));
    setUpdatedAt(Date.now());
  };
  const extrasFor = (day: Day) =>
    additionalExercises[getStrengthSessionId(day.day) ?? ""] ?? [];
  const today = marathonWeek ? effectiveWeek.find((day) => day.date === todayDate) : undefined;

  /** Saves at once, because switching week cancels the delayed save. */
  const openWeek = (open: OpenDay | null) => {
    if (loaded && syncReady && updatedAt > 0) {
      void fetch(`/api/progress?week=${weekKey}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ completed, notes, weights, exerciseSelections, additionalExercises, routineOverrides, updatedAt }),
        keepalive: true,
      }).catch(() => console.info("Database sync is unavailable; progress remains saved locally."));
    }
    onOpenWeek(open);
    window.scrollTo({ top: 0 });
  };
  /** Opens the day before or after, crossing into the neighbouring week. Undefined when there is none. */
  const stepFrom = (day: Day, direction: 1 | -1): (() => void) | undefined => {
    const next = effectiveWeek[effectiveWeek.findIndex((item) => item.day === day.day) + direction];
    if (next) {
      return () => {
        setActiveDay(next.day);
        window.scrollTo({ top: 0, behavior: "smooth" });
      };
    }
    const otherWeek = shiftWeekKey(weekKey, direction);
    if (otherWeek !== currentWeek && !canReopenWeek(otherWeek, currentWeek)) return undefined;
    return () => openWeek({ weekKey: otherWeek, day: direction < 0 ? "SUNDAY" : "MONDAY" });
  };
  const previousOf = (day: Day) => {
    const onOpen = stepFrom(day, -1);
    if (!onOpen) return undefined;
    const previous = effectiveWeek[effectiveWeek.findIndex((item) => item.day === day.day) - 1];
    if (!previous) return { name: "SUNDAY", onOpen };
    const ids = [...previous.tasks.filter((task) => !task.optional), ...extrasFor(previous)].map((item) => item.id);
    return { name: previous.day, left: ids.filter((id) => !completed[id]).length, onOpen };
  };

  const closeDetail = () => {
    if (pastWeek) {
      openWeek(null);
      return;
    }
    setActiveDay(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  function handleRoutineProposal(proposal: RoutineProposal, timestamp: number) {
    const validTaskIds = new Set(allTasks.map((task) => task.id));
    const validDays = new Set<string>(TRAINING_DAYS);
    setRoutineOverrides((current) => {
      const next: RoutineOverrides = {
        ...current,
        moves: { ...(current.moves ?? {}) },
        replacements: { ...(current.replacements ?? {}) },
      };
      for (const change of proposal.changes) {
        if (!validTaskIds.has(change.taskId)) continue;
        if (change.type === "move" && change.toDay && validDays.has(change.toDay)) {
          next.moves[change.taskId] = change.toDay;
        }
        if (change.type === "replace" && change.title && change.detail) {
          next.replacements[change.taskId] = {
            title: change.title.slice(0, 160),
            detail: change.detail.slice(0, 200),
          };
        }
      }
      return next;
    });
    setUpdatedAt(timestamp);
  }

  return (
    <main className="app-shell">
      <header className="site-header">
        <button className="wordmark" onClick={closeDetail} aria-label="Open weekly plan">
          THE FULL WEEK
        </button>
        <div className="header-progress" aria-label={`${finishedCount} tasks complete`}>
          <span>{finishedCount}/{allTasks.length}</span>
          <span className="progress-track">
            <i style={{ width: `${(finishedCount / allTasks.length) * 100}%` }} />
          </span>
        </div>
        <div className="account-menu">
          <span>{user.name}</span>
          <ProfileSharing />
          <button
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              window.location.reload();
            }}
            type="button"
          >
            LOG OUT
          </button>
        </div>
      </header>
      {widgetNotice ? <p className="widget-notice" role="status">{widgetNotice}</p> : null}

      {pastWeek && !syncReady ? (
        <section className="detail-view">
          <button className="back-button" onClick={closeDetail}>← TODAY</button>
          <p className="week-loading" role="status">
            {loadFailed ? "That day could not be loaded, so nothing was changed. Check your connection and try again." : "Loading that day…"}
          </p>
        </section>
      ) : !active ? (
        <section className="overview">
          {today && marathonInfo ? (
            <TodayPanel
              day={today}
              week={effectiveWeek}
              info={marathonInfo}
              completed={completed}
              exerciseSelections={exerciseSelections}
              extras={extrasFor(today)}
              backFeel={notes[`BACK-${today.day}`]}
              onBackFeel={(value) => {
                setNotes((current) => ({ ...current, [`BACK-${today.day}`]: value }));
                setUpdatedAt(Date.now());
              }}
              onComplete={toggleTask}
              onAlternate={alternateTask}
              weights={weights}
              weightHistory={weightHistory}
              onLog={logDrill}
              workout={workoutFor(today)}
              previous={previousOf(today)}
              onOpenDay={(day) => {
                setActiveDay(day);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          ) : (
          <div className="intro">
            <p className="eyebrow">{taperWeek ? "HALF-MARATHON TAPER · RACE 20 SEP" : "HYBRID HALF-MARATHON PLAN"}</p>
            <h1>THE FULL<br />WEEK</h1>
            <p className="plan-count">{taperWeek ? `${runSessions.length} planned run days. Reduced strength.` : "4 runs + long run. 3–4 lifts."}</p>
            <p className="rule">
              {taperWeek ? "Arrive fresh. Fuel the work. Keep every lift away from failure." : "Three to five mobility sessions. Keep the easy days easy."}
              {!taperWeek ? <><br className="desktop-break" /> Reassess the plan after four to six weeks.</> : null}
            </p>
          </div>
          )}

          {taperWeek ? (
            <section className="taper-brief" aria-label="Taper rules">
              <div><span>RACE</span><strong>20 SEP</strong></div>
              <ul>{TAPER_NOTES.map((note) => <li key={note}>{note}</li>)}</ul>
            </section>
          ) : null}

          <section
            className="training-objects"
            aria-labelledby="training-objects-title"
          >
            <div className="training-objects-head">
              <div>
                <p className="eyebrow">TRAINING OBJECTS · {marathonInfo ? `${marathonInfo.phase} · ${marathonInfo.km} KM` : "WEEK 01"}</p>
                <h2 id="training-objects-title">MAKE THE WEEK MOVE.</h2>
              </div>
              <div className="training-tally">
                <strong>{finishedRuns}/{runSessions.length}</strong>
                <span>RUNS COMPLETE</span>
              </div>
            </div>

            <div className="training-objects-grid">
              <section
                className="shoe-dashboard"
                aria-labelledby="run-objects-title"
              >
                <div className="object-panel-heading">
                  <p>RUN SESSIONS</p>
                  <h3 id="run-objects-title">YOUR SHOES</h3>
                </div>

                <ShoeCustomizer
                  image={shoeImage}
                  onImageChange={setShoeImage}
                  onToneChange={setShoeTone}
                  tone={shoeTone}
                />

                <div className="shoe-grid">
                  {runSessions.map((session, index) => {
                    const isComplete = session.taskIds.some(
                      (taskId) => completed[taskId],
                    );
                    const fill = isComplete ? 100 : 0;

                    return (
                      <button
                        className={`shoe-card ${isComplete ? "is-complete" : ""}`}
                        key={session.day}
                        onClick={() => {
                          setActiveDay(session.day);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        type="button"
                      >
                        <div className="shoe-card-meta">
                          <span>{String(index + 1).padStart(2, "0")}</span>
                          <span>{session.short}</span>
                        </div>
                        <div className="shoe-stage">
                          <div
                            className={`shoe-object shoe-tone-${shoeTone}`}
                            style={{
                              "--shoe-complete-angle": `${session.completeAngle}deg`,
                            } as CSSProperties}
                          >
                           <Image
                             alt=""
                             aria-hidden="true"
                            className="shoe-image shoe-image-ghost"
                            height={886}
                            priority={index < 2}
                            src={shoeImage}
                            unoptimized={shoeImage.startsWith("data:")}
                            width={1664}
                          />
                            <div
                              className="shoe-fill"
                              style={{ clipPath: `inset(0 ${100 - fill}% 0 0)` }}
                            >
                              <Image
                                alt=""
                                aria-hidden="true"
                                className="shoe-image"
                                height={886}
                                src={shoeImage}
                                unoptimized={shoeImage.startsWith("data:")}
                                width={1664}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="shoe-card-copy">
                          <strong>{session.title}</strong>
                          <span>{isComplete ? "COMPLETE ↗" : "OPEN SESSION ↗"}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <p className="shoe-dashboard-note">
                  Complete a run to bring its shoe into colour.
                </p>
              </section>

              <WeightSessionDashboard
                className="paired-weight-dashboard"
                compact
                sessions={strengthSessions}
                defaultSessionId={today && getStrengthSessionId(today.day)}
                {...workoutProps}
              />
            </div>
          </section>

          <HealthSyncPanel
            onTasksCompleted={(taskIds, importedUpdatedAt) => {
              setCompleted((current) => {
                const next = { ...current };
                for (const taskId of taskIds) next[taskId] = true;
                return next;
              });
              setUpdatedAt(importedUpdatedAt);
            }}
          />

          <RoutineAssistant
            week={effectiveWeek}
            completed={completed}
            weights={weights}
            additionalExercises={additionalExercises}
            exerciseSelections={exerciseSelections}
            onApply={handleRoutineProposal}
          />

          <div className="schedule-heading">
            <span>THE FULL SCHEDULE</span>
            <span>SELECT A DAY</span>
          </div>

          <div className="week-list">
            {effectiveWeek.map((day) => {
              const complete = isDayComplete(day, completed);
              const dayDone = day.tasks.filter((task) => completed[task.id]).length;
              return (
                <article className="day-row" key={day.day}>
                  <div className="day-heading">
                    <span className="day-short">{day.short}</span>
                    <h2>{day.day}</h2>
                    {day.nutrition ? <small>{day.nutrition.calories.min}–{day.nutrition.calories.max} KCAL</small> : null}
                  </div>
                  <div className="session-list">
                    <button
                      className={`session-pill ${complete ? "is-complete" : ""}`}
                      onClick={() => {
                        setActiveDay(day.day);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      <span>{day.label}</span>
                      <span aria-hidden="true">{complete ? "✓" : `${dayDone}/${day.tasks.length} ↗`}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <footer>
            <p>{marathonInfo ? "LONDON MARATHON · 25 APRIL 2027" : "REASSESS AFTER 4–6 WEEKS."}</p>
            <span>{marathonInfo ? marathonInfo.phase : "WEEK 01"}</span>
          </footer>
        </section>
      ) : (
        <DayDetail
          day={active}
          completed={completed}
          exerciseSelections={exerciseSelections}
          extras={extrasFor(active)}
          note={notes[active.day] || ""}
          onBack={closeDetail}
          backLabel={pastWeek || today ? "TODAY" : "WEEK OVERVIEW"}
          todayDate={todayDate}
          onComplete={toggleTask}
          onAlternate={alternateTask}
          weights={weights}
          weightHistory={weightHistory}
          onLog={logDrill}
          workout={workoutFor(active)}
          onNote={(value) => {
            setNotes((current) => ({ ...current, [active.day]: value }));
            setUpdatedAt(Date.now());
          }}
          onPrevious={stepFrom(active, -1)}
          onNext={stepFrom(active, 1)}
        />
      )}
    </main>
  );
}

function DayDetail({
  day,
  completed,
  exerciseSelections,
  extras,
  note,
  onBack,
  backLabel,
  todayDate,
  onComplete,
  onAlternate,
  weights,
  weightHistory,
  onLog,
  workout,
  onNote,
  onPrevious,
  onNext,
}: {
  day: Day;
  completed: Record<string, boolean>;
  exerciseSelections: Record<string, string>;
  extras: AdditionalExercise[];
  note: string;
  onBack: () => void;
  backLabel: string;
  todayDate: string;
  onComplete: (key: string) => void;
  onAlternate: (taskId: string) => void;
  weights: Record<string, string>;
  weightHistory: WeightHistoryEntry[];
  onLog: (task: Task, key: string, value: string) => void;
  workout?: Workout;
  onNote: (value: string) => void;
  onPrevious?: () => void;
  onNext?: () => void;
}) {
  const done = [
    ...day.tasks.map((task) => task.id),
    ...extras.map((exercise) => exercise.id),
  ].filter((id) => completed[id]).length;
  const taskCount = day.tasks.length + extras.length;
  const dayComplete = isDayComplete(day, completed, extras.map((exercise) => exercise.id));

  return (
    <section className="detail-view">
      <button className="back-button" onClick={onBack}>← {backLabel}</button>
      <div className="detail-title">
        <p>{day.date ? `${day.date === previousDate(todayDate) ? "YESTERDAY · " : ""}${formatPlanDate(day.date)}` : day.focus}</p>
        <h1>{day.day}</h1>
        <span className="type-pill">{day.label}</span>
        <p className="detail-rule">{day.note}</p>
      </div>

      {day.nutrition ? (
        <div className="day-fuel" aria-label={`${day.day} nutrition targets`}>
          <div><span>DATE</span><strong>{formatPlanDate(day.date)}</strong></div>
          <div><span>CALORIES</span><strong>{day.nutrition.calories.min}–{day.nutrition.calories.max}</strong><small>KCAL · TOTAL INTAKE</small></div>
          <div><span>CARBOHYDRATES</span><strong>{day.nutrition.carbohydrates.min}–{day.nutrition.carbohydrates.max}</strong><small>GRAMS</small></div>
          <div><span>PROTEIN</span><strong>{day.nutrition.protein}</strong></div>
          <div><span>FAT</span><strong>{day.nutrition.fat}</strong></div>
        </div>
      ) : null}

      <div className="task-list">
        <div className="task-head">
          <span>SESSION CHECKLIST</span>
          <span>{done}/{taskCount} DONE</span>
        </div>
        <TaskChecklist
          tasks={day.tasks}
          extras={extras}
          completed={completed}
          exerciseSelections={exerciseSelections}
          onComplete={onComplete}
          onAlternate={onAlternate}
          weights={weights}
          weightHistory={weightHistory}
          onLog={onLog}
          workout={workout}
        />
      </div>

      <div className="log-area">
        <label htmlFor="day-note">DAY NOTES</label>
        <textarea
          id="day-note"
          value={note}
          onChange={(event) => onNote(event.target.value)}
          placeholder="Distance, pace, weights, RPE, or recovery notes…"
        />
      </div>

      <div className="detail-footer">
        <button onClick={onPrevious} disabled={!onPrevious}>← PREVIOUS</button>
        <span>{dayComplete ? "DAY COMPLETE" : `${done}/${taskCount} COMPLETE`}</span>
        <button onClick={onNext} disabled={!onNext}>NEXT →</button>
      </div>
    </section>
  );
}

function previousDate(localDate: string) {
  const date = new Date(`${localDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function formatPlanDate(date?: string) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${date}T12:00:00Z`)).toUpperCase();
}
