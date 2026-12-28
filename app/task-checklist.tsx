"use client";

import { useState, type ReactNode } from "react";
import {
  type AdditionalExercise,
  EXERCISE_LIBRARY,
  getNextExerciseId,
  getSelectedExercise,
  getSelectedExerciseId,
} from "@/lib/exercise-library";
import { getLastDrillEntry } from "@/lib/drill-log";
import { groupTasks, TASK_GROUP_LABELS, type TrainingTask } from "@/lib/training-plan";
import DrillLogger from "./drill-logger";

/** A day's lifts, logged in place of their plain checklist rows. */
export type Workout = { hostId: string; taskIds: string[]; done: number; total: number; content: ReactNode };

export default function TaskChecklist({
  tasks,
  extras,
  completed,
  exerciseSelections,
  onComplete,
  onAlternate,
  weights,
  weightHistory,
  onLog,
  workout,
}: {
  tasks: TrainingTask[];
  extras: AdditionalExercise[];
  completed: Record<string, boolean>;
  exerciseSelections: Record<string, string>;
  onComplete: (key: string) => void;
  onAlternate: (taskId: string) => void;
  weights: Record<string, string>;
  weightHistory: Array<{ weekStart: string; weights: Record<string, string> }>;
  onLog: (task: TrainingTask, key: string, value: string) => void;
  workout?: Workout;
}) {
  const [openLog, setOpenLog] = useState<string | null>(null);
  const inWorkout = new Set(workout?.taskIds);
  const groups = groupTasks(tasks)
    .map(({ group, tasks: all }) => ({
      group,
      id: all[0].id,
      hosts: all.some((task) => task.id === workout?.hostId),
      tasks: all.filter((task) => !inWorkout.has(task.id)),
    }))
    .filter((item) => item.hosts || item.tasks.length > 0);
  const indexById = new Map(
    workout
      ? groups.flatMap((item) => item.tasks.map((task, index) => [task.id, index + (item.hosts ? workout.total : 0)] as const))
      : tasks.map((task, index) => [task.id, index] as const),
  );

  return (
    <>
      {groups.map(({ group, id, hosts, tasks: groupItems }) => (
        <div className="task-group" id={group ? `today-${id}` : undefined} key={id} role={group ? "group" : undefined} aria-label={group ? TASK_GROUP_LABELS[group] : undefined}>
          {group ? (
            <div className="task-group-head">
              <h3>{TASK_GROUP_LABELS[group]}</h3>
              <span>
                {groupItems.filter((task) => completed[task.id]).length + (hosts && workout ? workout.done : 0)}/{groupItems.length + (hosts && workout ? workout.total : 0)}
              </span>
            </div>
          ) : null}
          {hosts ? workout?.content : null}
          {groupItems.map((task) => {
            const selected = task.exerciseId ? undefined : getSelectedExercise(task.id, exerciseSelections);
            const canSwap = selected && getNextExerciseId(task.id, exerciseSelections) !== getSelectedExerciseId(task.id, exerciseSelections);
            return (
              <div className="task-row-wrap" key={task.id}>
                <button
                  className={`task-row ${completed[task.id] ? "is-complete" : ""} ${canSwap || task.log ? "has-alternate" : ""}`}
                  onClick={() => onComplete(task.id)}
                  aria-pressed={Boolean(completed[task.id])}
                  type="button"
                >
                  <span className="task-number">{String((indexById.get(task.id) ?? 0) + 1).padStart(2, "0")}</span>
                  <span className="task-copy">
                    <strong>{selected?.name.toUpperCase() ?? task.title}</strong>
                    <small>{task.detail}{task.optional ? " · OPTIONAL" : ""}</small>
                  </span>
                  <span className="check">{completed[task.id] ? "✓" : ""}</span>
                </button>
                {canSwap ? (
                  <button
                    className="task-alternate"
                    type="button"
                    onClick={() => onAlternate(task.id)}
                    aria-label={`Choose an alternative to ${selected.name}`}
                  >
                    ALTERNATE ↻
                  </button>
                ) : null}
                {task.log ? (
                  <button
                    className="task-alternate task-log-toggle"
                    type="button"
                    onClick={() => setOpenLog(openLog === task.id ? null : task.id)}
                    aria-expanded={openLog === task.id}
                    aria-label={`${openLog === task.id ? "Close" : "Open"} log for ${task.title}`}
                  >
                    {openLog === task.id ? "CLOSE" : "LOG"}
                  </button>
                ) : null}
                {task.log && openLog === task.id ? (
                  <DrillLogger
                    task={task}
                    weights={weights}
                    last={getLastDrillEntry(task.id, weights, weightHistory)}
                    onLog={onLog}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      ))}
      {(workout ? [] : extras).map((exercise, index) => {
        const guide = EXERCISE_LIBRARY[exercise.exerciseId];
        if (!guide) return null;
        return (
          <div className="task-row-wrap" key={exercise.id}>
            <button
              className={`task-row ${completed[exercise.id] ? "is-complete" : ""}`}
              onClick={() => onComplete(exercise.id)}
              aria-pressed={Boolean(completed[exercise.id])}
              type="button"
            >
              <span className="task-number">{String(tasks.length + index + 1).padStart(2, "0")}</span>
              <span className="task-copy">
                <strong>{guide.name.toUpperCase()}</strong>
                <small>{exercise.prescription} · ADDED</small>
              </span>
              <span className="check">{completed[exercise.id] ? "✓" : ""}</span>
            </button>
          </div>
        );
      })}
    </>
  );
}
