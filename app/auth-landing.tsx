"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

export default function AuthLanding() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, pin }),
      });
      const result = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(result.error || "Something went wrong.");
        return;
      }

      window.location.reload();
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-brand">
        <p className="eyebrow">HYBRID TRAINING PLANNER</p>
        <h1>THE FULL<br />WEEK</h1>
        <p>Seven days. One clear plan.</p>
      </section>

      <section className="auth-panel">
        <div className="auth-tabs" aria-label="Account action">
          <button
            className={mode === "login" ? "is-active" : ""}
            onClick={() => {
              setMode("login");
              setError("");
            }}
            type="button"
          >
            LOG IN
          </button>
          <button
            className={mode === "register" ? "is-active" : ""}
            onClick={() => {
              setMode("register");
              setError("");
            }}
            type="button"
          >
            NEW USER
          </button>
        </div>

        <div className="auth-heading">
          <span>{mode === "login" ? "WELCOME BACK" : "CREATE YOUR ACCOUNT"}</span>
          <h2>{mode === "login" ? "READY?" : "LET’S GO."}</h2>
        </div>

        <form onSubmit={submit}>
          <label>
            NAME
            <input
              autoComplete="username"
              autoFocus
              maxLength={32}
              onChange={(event) => setName(event.target.value)}
              placeholder="Your name"
              required
              value={name}
            />
          </label>

          <label>
            4-DIGIT PIN
            <input
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              inputMode="numeric"
              maxLength={4}
              minLength={4}
              onChange={(event) =>
                setPin(event.target.value.replace(/\D/g, "").slice(0, 4))
              }
              pattern="\d{4}"
              placeholder="••••"
              required
              type="password"
              value={pin}
            />
          </label>

          <p className="auth-error" role="alert">{error}</p>

          <button className="auth-submit" disabled={submitting} type="submit">
            {submitting
              ? "PLEASE WAIT…"
              : mode === "login"
                ? "ENTER THE WEEK →"
                : "CREATE USER →"}
          </button>
        </form>

        <p className="auth-memory">
          This browser will remember you for 30 days.
        </p>
        <Link className="auth-public-link" href="/profiles">VIEW PUBLIC PROFILES →</Link>
      </section>
    </main>
  );
}
