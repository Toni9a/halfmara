"use client";

import { useState, type FormEvent } from "react";
import {
  EXERCISE_LIBRARY,
  getSelectedExercise,
  type AdditionalExercises,
} from "@/lib/exercise-library";
import { getStrengthSessionId } from "@/lib/training-plan";
import { getWeekKey } from "@/lib/week-key";
import type { RoutineProposal } from "@/lib/routine-ai";

type RoutineTask = { id: string; title: string; detail?: string };
type RoutineDay = { day: string; focus: string; note: string; tasks: RoutineTask[] };

export default function RoutineAssistant({
  week,
  completed,
  weights,
  additionalExercises,
  exerciseSelections,
  onApply,
}: {
  week: RoutineDay[];
  completed: Record<string, boolean>;
  weights: Record<string, string>;
  additionalExercises: AdditionalExercises;
  exerciseSelections: Record<string, string>;
  onApply: (proposal: RoutineProposal, timestamp: number) => void;
}) {
  const weekKey = getWeekKey();
  const [message, setMessage] = useState("");
  const [proposal, setProposal] = useState<RoutineProposal | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "applied">("idle");

  async function ask(event: FormEvent) {
    event.preventDefault();
    if (message.trim().length < 2 || status === "loading") return;
    setStatus("loading");
    setProposal(null);

    try {
      const response = await fetch("/api/routine-assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          message,
          routine: week.map((day) => ({
            day: day.day,
            focus: day.focus,
            note: day.note,
            tasks: [
              ...day.tasks.map((task) => ({
                id: task.id,
                title: getSelectedExercise(task.id, exerciseSelections)?.name.toUpperCase()
                  ?? task.title,
                detail: task.detail ?? "",
                completed: Boolean(completed[task.id]),
              })),
              ...(additionalExercises[getStrengthSessionId(weekKey, day.day) ?? ""] ?? []).flatMap(
                (exercise) => {
                  const guide = EXERCISE_LIBRARY[exercise.exerciseId];
                  return guide
                    ? [{
                        id: exercise.id,
                        title: guide.name.toUpperCase(),
                        detail: `${exercise.prescription} · ADDED EXERCISE`,
                        completed: Boolean(completed[exercise.id]),
                      }]
                    : [];
                },
              ),
            ],
          })),
          recentLogs: weights,
        }),
      });
      if (!response.ok) throw new Error("Assistant unavailable");
      setProposal((await response.json()) as RoutineProposal);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  return (
    <section className="routine-assistant" aria-labelledby="routine-assistant-title">
      <div className="routine-assistant-heading">
        <div>
          <p className="eyebrow">AI WEEK PLANNER · VERCEL AI GATEWAY</p>
          <h2 id="routine-assistant-title">ADJUST THE WEEK.</h2>
        </div>
        <span>KNOWS YOUR CURRENT PLAN</span>
      </div>
      <form onSubmit={ask}>
        <label htmlFor="routine-question">ASK ABOUT MOVING OR SWAPPING A SESSION</label>
        <div className="routine-question-row">
          <textarea
            id="routine-question"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Can I move heavy lower to Friday and do a speed session on Tuesday?"
            maxLength={1_000}
          />
          <button type="submit" disabled={status === "loading" || message.trim().length < 2}>
            {status === "loading" ? "THINKING…" : "ASK →"}
          </button>
        </div>
      </form>
      {status === "error" ? (
        <p className="routine-error">Could not reach the planner. Check AI Gateway and try again.</p>
      ) : null}
      {proposal ? (
        <div className="routine-proposal">
          <p>{proposal.reply}</p>
          {proposal.changes.length > 0 ? (
            <>
              <ul>
                {proposal.changes.map((change, index) => (
                  <li key={`${change.taskId}-${change.type}-${index}`}>
                    <strong>{change.type === "move" ? `MOVE TO ${change.toDay}` : change.title}</strong>
                    <span>{change.reason}</span>
                  </li>
                ))}
              </ul>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    onApply(proposal, Date.now());
                    setStatus("applied");
                    setProposal(null);
                  }}
                >
                  APPLY CHANGES
                </button>
                <button type="button" onClick={() => setProposal(null)}>DISMISS</button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
      {status === "applied" ? <p className="routine-applied">WEEK UPDATED ✓</p> : null}
    </section>
  );
}
