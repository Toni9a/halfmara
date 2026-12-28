"use client";

import { useEffect, useState } from "react";
import { DRILL_UNIT_LABELS, getDrillLoadKey, getDrillSetKeys, type DrillEntry } from "@/lib/drill-log";
import type { TrainingTask } from "@/lib/training-plan";

export default function DrillLogger({
  task,
  weights,
  last,
  onLog,
}: {
  task: TrainingTask;
  weights: Record<string, string>;
  last: DrillEntry | null;
  onLog: (task: TrainingTask, key: string, value: string) => void;
}) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const log = task.log;

  useEffect(() => {
    if (startedAt === null) return;
    const interval = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(interval);
  }, [startedAt]);

  if (!log) return null;
  const unit = DRILL_UNIT_LABELS[log.unit];
  const keys = getDrillSetKeys(task);
  const nextIndex = keys.findIndex((key) => !weights[key]);
  const loadKey = getDrillLoadKey(task.id);
  const elapsed = startedAt === null ? 0 : Math.max(0, Math.round((now - startedAt) / 1000));
  const perSide = /each/.test(task.detail ?? "");

  const toggleTimer = (time: number) => {
    if (startedAt === null) {
      setNow(time);
      setStartedAt(time);
      return;
    }
    const seconds = Math.max(1, Math.round((time - startedAt) / 1000));
    if (nextIndex >= 0) onLog(task, keys[nextIndex], String(seconds));
    setStartedAt(null);
  };

  return (
    <div className="drill-log" role="group" aria-label={`Log ${task.title}`}>
      <div className="drill-sets">
        {keys.map((key, index) => (
          <label key={key}>
            <span>SET {index + 1}</span>
            <input
              type="text"
              inputMode="numeric"
              value={weights[key] ?? ""}
              placeholder={last?.sets[index] ?? "–"}
              aria-label={`${task.title}, set ${index + 1}, ${unit.toLowerCase()}`}
              onChange={(event) => onLog(task, key, event.target.value.replace(/\D/g, "").slice(0, 4))}
            />
            <small>{unit}</small>
          </label>
        ))}
        {log.load ? (
          <label>
            <span>WEIGHT</span>
            <input
              type="text"
              inputMode="decimal"
              value={weights[loadKey] ?? ""}
              placeholder={last?.load ?? "–"}
              aria-label={`${task.title}, weight held, kg`}
              onChange={(event) => onLog(task, loadKey, event.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 6))}
            />
            <small>KG</small>
          </label>
        ) : null}
      </div>
      {log.unit === "sec" && (startedAt !== null || nextIndex >= 0) ? (
        <button className="drill-timer" type="button" onClick={() => toggleTimer(Date.now())}>
          {startedAt === null ? `TIME SET ${nextIndex + 1}` : `STOP · ${elapsed} SEC`}
        </button>
      ) : null}
      <p>
        {last ? `Last time: ${last.sets.join(" · ")} ${unit.toLowerCase()}${last.load ? ` with ${last.load} kg` : ""}.` : "No earlier log yet."}
        {perSide ? " Log your weaker side." : ""}
      </p>
    </div>
  );
}
