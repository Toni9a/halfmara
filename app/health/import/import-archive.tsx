"use client";

import { useState, type FormEvent } from "react";

export default function ImportArchive() {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("archive");
    if (!(file instanceof File) || file.size === 0) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/health/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: file,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setMessage(`Filled or added ${result.affectedDays} daily records. Added ${result.importedWorkouts} workouts and added details to ${result.enrichedWorkouts} existing workouts. Left ${result.skippedWorkouts} workouts as they were.`);
    } catch (error) {
      setMessage(error instanceof Error && error.message ? error.message : "The archive could not be imported.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={upload} style={{ display: "grid", gap: 16 }}>
      <label>
        Health archive JSON
        <input name="archive" type="file" accept=".json,application/json" required />
      </label>
      <button type="submit" disabled={saving}>{saving ? "Importing…" : "Import archive"}</button>
      <p role="status">{message}</p>
    </form>
  );
}
