"use client";

import type { AdditionalExercise } from "@/lib/exercise-library";
import { getDaysToMarathon } from "@/lib/marathon-plan";
import { groupTasks, isDayComplete, TASK_GROUP_LABELS, type TrainingDay, type TrainingTask } from "@/lib/training-plan";
import TaskChecklist, { type Workout } from "./task-checklist";

const BACK_FEEL = [
  { value: "good", label: "FINE", advice: "Go as planned. Stop the fast work if that changes." },
  { value: "niggle", label: "NIGGLY", advice: "Run easy instead of fast, keep the back work to bodyweight and leave out deadlifts." },
  { value: "sore", label: "SORE", advice: "No running, plyometrics or deadlifts today. Walk, and do gentle cat-cow and child's pose. See a physio if it lasts more than a week or two. Get medical help quickly for leg weakness, numbness, or bladder or bowel changes." },
] as const;

export default function TodayPanel({
  day,
  week,
  info,
  completed,
  exerciseSelections,
  extras,
  backFeel,
  onBackFeel,
  onComplete,
  onAlternate,
  onOpenDay,
  weights,
  weightHistory,
  onLog,
  workout,
  previous,
}: {
  day: TrainingDay;
  week: TrainingDay[];
  info: { phase: string; km: number; longKm: number };
  completed: Record<string, boolean>;
  exerciseSelections: Record<string, string>;
  extras: AdditionalExercise[];
  backFeel?: string;
  onBackFeel: (value: string) => void;
  onComplete: (key: string) => void;
  onAlternate: (taskId: string) => void;
  onOpenDay: (day: string) => void;
  weights: Record<string, string>;
  weightHistory: Array<{ weekStart: string; weights: Record<string, string> }>;
  onLog: (task: TrainingTask, key: string, value: string) => void;
  workout?: Workout;
  previous?: { name: string; left?: number; onOpen: () => void };
}) {
  const run = day.tasks.find((task) => task.category === "run");
  const ids = [...day.tasks.map((task) => task.id), ...extras.map((exercise) => exercise.id)];
  const done = ids.filter((id) => completed[id]).length;
  const groups = groupTasks(day.tasks).filter(({ tasks }) =>
    tasks.some((task) => task.id === workout?.hostId || !workout?.taskIds.includes(task.id)));
  // On days that start with something else, offer a way straight to the lifts.
  const jumps = [...groups].sort((a, b) => Number(b.group === "gym") - Number(a.group === "gym"));
  const showJumps = groups.findIndex(({ group }) => group === "gym") > 0;
  const daysLeft = getDaysToMarathon(day.date ?? "");
  const kmDone = week.flatMap((item) => item.tasks).reduce((sum, task) => sum + (completed[task.id] ? task.km ?? 0 : 0), 0);
  const advice = BACK_FEEL.find((option) => option.value === backFeel)?.advice;
  const dateLabel = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${day.date}T12:00:00Z`)).toUpperCase();

  return (
    <section className="today" aria-labelledby="today-title">
      <div className="today-hero">
        {previous ? (
          <button type="button" className="today-previous" onClick={previous.onOpen}>
            ← {previous.name}{previous.left === undefined ? "" : previous.left ? ` · ${previous.left} LEFT` : " · DONE"}
          </button>
        ) : null}
        <p className="eyebrow">{dateLabel}</p>
        <h1 id="today-title">{run ? day.runTitle ?? run.title : day.label}</h1>
        <p className="today-note">{day.note}</p>
      </div>

      <dl className="today-facts">
        <div><dt>TO LONDON</dt><dd>{daysLeft}<small>{daysLeft === 1 ? "DAY" : "DAYS"}</small></dd></div>
        <div><dt>{info.phase}</dt><dd>{Math.round(kmDone)}<small>/ {info.km} KM</small></dd></div>
        <div><dt>TODAY</dt><dd>{done}<small>/ {ids.length} DONE</small></dd></div>
      </dl>

      <nav className="today-week" aria-label="Days this week">
        {week.map((item) => {
          const complete = isDayComplete(item, completed);
          const lifts = item.tasks.some((task) => task.group === "gym");
          const kind = !lifts ? "" : /LEG|CALVES/.test(item.label) ? "LEGS" : /STABILITY/.test(item.label) ? "GYM" : "UPPER";
          const km = item.tasks.find((task) => task.category === "run")?.km;
          return (
            <button
              key={item.day}
              type="button"
              className={`${item.day === day.day ? "is-today" : ""} ${complete ? "is-complete" : ""}`}
              onClick={() => onOpenDay(item.day)}
              aria-label={`${item.day}: ${item.label}${complete ? ", complete" : ""}`}
              aria-current={item.day === day.day ? "date" : undefined}
            >
              <span>{item.short}</span>
              <strong>{complete ? "✓" : km ?? "–"}{!complete && km ? <i> KM</i> : null}</strong>
              <small>{kind || (km ? "RUN" : "")}</small>
            </button>
          );
        })}
      </nav>

      <div className="back-check">
        <p id="back-check-label">HOW IS YOUR LOWER BACK?</p>
        <div role="group" aria-labelledby="back-check-label">
          {BACK_FEEL.map((option) => (
            <button key={option.value} type="button" aria-pressed={backFeel === option.value} onClick={() => onBackFeel(option.value)}>
              {option.label}
            </button>
          ))}
        </div>
        {advice ? <p className="back-check-advice" role="status">{advice}</p> : null}
      </div>

      {showJumps ? (
        <nav className="today-jumps" aria-label="Jump to a part of today">
          {jumps.map(({ group, tasks }) => group ? (
            <button
              key={tasks[0].id}
              type="button"
              onClick={() => document.getElementById(`today-${tasks[0].id}`)?.scrollIntoView({ block: "start" })}
            >
              {TASK_GROUP_LABELS[group]}
            </button>
          ) : null)}
        </nav>
      ) : null}

      <div className="task-list">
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
    </section>
  );
}
