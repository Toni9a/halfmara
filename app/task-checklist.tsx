"use client";

import {
  type AdditionalExercise,
  EXERCISE_LIBRARY,
  getNextExerciseId,
  getSelectedExercise,
  getSelectedExerciseId,
} from "@/lib/exercise-library";
import { groupTasks, TASK_GROUP_LABELS, type TrainingTask } from "@/lib/training-plan";

export default function TaskChecklist({
  tasks,
  extras,
  completed,
  exerciseSelections,
  onComplete,
  onAlternate,
}: {
  tasks: TrainingTask[];
  extras: AdditionalExercise[];
  completed: Record<string, boolean>;
  exerciseSelections: Record<string, string>;
  onComplete: (key: string) => void;
  onAlternate: (taskId: string) => void;
}) {
  const groups = groupTasks(tasks);
  const indexById = new Map(tasks.map((task, index) => [task.id, index]));

  return (
    <>
      {groups.map(({ group, tasks: groupItems }) => (
        <div className="task-group" key={groupItems[0].id} role={group ? "group" : undefined} aria-label={group ? TASK_GROUP_LABELS[group] : undefined}>
          {group ? (
            <div className="task-group-head">
              <h3>{TASK_GROUP_LABELS[group]}</h3>
              <span>{groupItems.filter((task) => completed[task.id]).length}/{groupItems.length}</span>
            </div>
          ) : null}
          {groupItems.map((task) => {
            const selected = task.exerciseId ? undefined : getSelectedExercise(task.id, exerciseSelections);
            const canSwap = selected && getNextExerciseId(task.id, exerciseSelections) !== getSelectedExerciseId(task.id, exerciseSelections);
            return (
              <div className="task-row-wrap" key={task.id}>
                <button
                  className={`task-row ${completed[task.id] ? "is-complete" : ""} ${canSwap ? "has-alternate" : ""}`}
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
              </div>
            );
          })}
        </div>
      ))}
      {extras.map((exercise, index) => {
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
