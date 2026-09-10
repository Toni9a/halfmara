"use client";

import { useCallback, useEffect, useState } from "react";
import { plannedHealthSessions } from "@/lib/health-workouts";

type TokenStatus = {
  connected: boolean;
  token: {
    id: string;
    label: string;
    createdAt: string;
    lastUsedAt: string | null;
  } | null;
};

type ImportedWorkout = {
  id: string;
  workoutType: string;
  localDate: string;
  startedAt: string;
  durationSeconds: number;
  distanceMeters: number | null;
  activeCalories: number | null;
  sourceApp: string;
  averageHeartRate: number | null;
  maximumHeartRate: number | null;
  matchStatus: string;
  matchKey: string | null;
  matchedTaskIds: string[];
  matchConfidence: number;
  matchReason: string;
};

export default function HealthSyncPanel({
  onTasksCompleted,
}: {
  onTasksCompleted: (taskIds: string[], updatedAt: number) => void;
}) {
  const [status, setStatus] = useState<TokenStatus>({
    connected: false,
    token: null,
  });
  const [workouts, setWorkouts] = useState<ImportedWorkout[]>([]);
  const [secret, setSecret] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const [tokenResponse, workoutResponse] = await Promise.all([
      fetch("/api/health/token"),
      fetch("/api/health/workouts"),
    ]);
    if (tokenResponse.ok) setStatus((await tokenResponse.json()) as TokenStatus);
    if (workoutResponse.ok) {
      const data = (await workoutResponse.json()) as {
        workouts: ImportedWorkout[];
      };
      setWorkouts(data.workouts);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timeout);
  }, [refresh]);

  async function createToken() {
    setMessage("Creating a private iPhone connection…");
    const response = await fetch("/api/health/token", { method: "POST" });
    if (!response.ok) {
      setMessage("Could not create the connection.");
      return;
    }
    const data = (await response.json()) as {
      token: string;
      endpoint: string;
    };
    setSecret(data.token);
    setEndpoint(data.endpoint);
    setMessage("Copy the token now. For security, it is shown only once.");
    await refresh();
  }

  async function disconnect() {
    const response = await fetch("/api/health/token", { method: "DELETE" });
    if (response.ok) {
      setSecret("");
      setEndpoint("");
      setMessage("iPhone sync disconnected.");
      await refresh();
    }
  }

  async function updateMatch(workoutId: string, matchKey: string | null) {
    const response = await fetch(`/api/health/workouts/${workoutId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ matchKey }),
    });
    if (!response.ok) {
      setMessage("That match could not be updated.");
      return;
    }
    const data = (await response.json()) as {
      matchedTaskIds: string[];
      updatedAt: number;
    };
    if (data.matchedTaskIds.length > 0) {
      onTasksCompleted(data.matchedTaskIds, data.updatedAt);
    }
    setMessage(matchKey ? "Workout matched and schedule updated." : "Match removed.");
    await refresh();
  }

  async function removeWorkout(workoutId: string) {
    const response = await fetch(`/api/health/workouts/${workoutId}`, {
      method: "DELETE",
    });
    if (response.ok) {
      setMessage("Imported workout removed.");
      await refresh();
    }
  }

  return (
    <section className="health-sync" aria-labelledby="health-sync-title">
      <header className="health-sync-head">
        <div>
          <p className="eyebrow">APPLE HEALTH · PRIVATE SYNC</p>
          <h2 id="health-sync-title">HEALTH, MEET THE WEEK.</h2>
        </div>
        <span className={`health-status ${status.connected ? "is-connected" : ""}`}>
          {loading ? "CHECKING…" : status.connected ? "CONNECTED" : "NOT CONNECTED"}
        </span>
      </header>

      <div className="health-connect">
        <div>
          <strong>SYNC WORKOUTS FROM YOUR IPHONE</strong>
          <p>
            Apple Watch, Strava and other workouts written into Apple Health can
            complete clear schedule matches automatically.
          </p>
          {status.token?.lastUsedAt ? (
            <small>
              LAST SYNC · {new Date(status.token.lastUsedAt).toLocaleString("en-GB")}
            </small>
          ) : null}
        </div>
        <div className="health-connect-actions">
          <button onClick={createToken} type="button">
            {status.connected ? "REPLACE CONNECTION" : "CONNECT IPHONE"}
          </button>
          {status.connected ? (
            <button className="is-quiet" onClick={disconnect} type="button">
              DISCONNECT
            </button>
          ) : null}
        </div>
      </div>

      {secret ? (
        <div className="health-secret">
          <div>
            <span>SHORTCUT API TOKEN · SHOWN ONCE</span>
            <code>{secret}</code>
          </div>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(secret);
              setMessage("Token copied.");
            }}
            type="button"
          >
            COPY TOKEN
          </button>
          <div>
            <span>ENDPOINT</span>
            <code>{endpoint}</code>
          </div>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(endpoint);
              setMessage("Endpoint copied.");
            }}
            type="button"
          >
            COPY URL
          </button>
        </div>
      ) : null}

      <p className="health-message" aria-live="polite">{message}</p>

      <div className="health-workout-heading">
        <span>IMPORTED WORKOUTS</span>
        <span>{workouts.length} SAVED</span>
      </div>

      {workouts.length === 0 ? (
        <div className="health-empty">
          <strong>NO HEALTH WORKOUTS YET.</strong>
          <span>Connect the Shortcut, then run a manual sync.</span>
        </div>
      ) : (
        <div className="health-workout-list">
          {workouts.map((workout) => (
            <article className="health-workout" key={workout.id}>
              <div className="health-workout-title">
                <div>
                  <span>{workout.localDate} · {workout.sourceApp}</span>
                  <h3>{workout.workoutType}</h3>
                </div>
                <span className={`match-state match-${workout.matchStatus}`}>
                  {workout.matchStatus === "matched" ? "MATCHED" : "NEEDS CONFIRMATION"}
                </span>
              </div>
              <div className="health-metrics">
                <Metric label="DURATION" value={formatDuration(workout.durationSeconds)} />
                <Metric label="DISTANCE" value={formatDistance(workout.distanceMeters)} />
                <Metric label="CALORIES" value={formatMetric(workout.activeCalories, "kcal")} />
                <Metric label="AVG HR" value={formatMetric(workout.averageHeartRate, "bpm")} />
                <Metric label="MAX HR" value={formatMetric(workout.maximumHeartRate, "bpm")} />
              </div>
              <p className="health-match-reason">
                {workout.matchReason} · {workout.matchConfidence}% confidence
              </p>
              <div className="health-match-controls">
                <label>
                  <span>MATCH TO SESSION</span>
                  <select
                    aria-label={`Match ${workout.workoutType} to session`}
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value) void updateMatch(workout.id, value);
                    }}
                    value={workout.matchStatus === "matched" ? workout.matchKey ?? "" : ""}
                  >
                    <option value="">Choose a planned session…</option>
                    {plannedHealthSessions.map((session) => (
                      <option key={session.key} value={session.key}>
                        {session.label}
                      </option>
                    ))}
                  </select>
                </label>
                {workout.matchStatus === "matched" ? (
                  <button
                    className="is-quiet"
                    onClick={() => void updateMatch(workout.id, null)}
                    type="button"
                  >
                    REMOVE MATCH
                  </button>
                ) : null}
                <button
                  className="is-quiet"
                  onClick={() => void removeWorkout(workout.id)}
                  type="button"
                >
                  DELETE IMPORT
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function formatDuration(seconds: number) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function formatDistance(meters: number | null) {
  return meters === null ? "—" : `${(meters / 1000).toFixed(2)} km`;
}

function formatMetric(value: number | null, unit: string) {
  return value === null ? "—" : `${value} ${unit}`;
}
