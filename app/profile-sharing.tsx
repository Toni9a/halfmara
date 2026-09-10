"use client";

import Link from "next/link";
import { useState } from "react";

type SharingState = {
  isPublic: boolean;
  publicSlug: string | null;
};

export default function ProfileSharing() {
  const [open, setOpen] = useState(false);
  const [sharing, setSharing] = useState<SharingState | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "saving" | "error" | "copied">("idle");

  async function openPanel() {
    setOpen(true);
    if (sharing) return;
    setStatus("loading");
    try {
      const response = await fetch("/api/profile-sharing");
      if (!response.ok) throw new Error("Could not load sharing settings");
      setSharing(await response.json() as SharingState);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  async function updateSharing(isPublic: boolean) {
    setStatus("saving");
    try {
      const response = await fetch("/api/profile-sharing", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isPublic }),
      });
      if (!response.ok) throw new Error("Could not update sharing");
      setSharing(await response.json() as SharingState);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  const publicPath = sharing?.publicSlug ? `/profiles/${sharing.publicSlug}` : null;

  return (
    <>
      <button className="profile-share-trigger" onClick={() => void openPanel()} type="button">
        SHARE
      </button>
      {open ? (
        <div className="profile-share-backdrop" role="presentation" onMouseDown={() => setOpen(false)}>
          <section
            aria-labelledby="profile-sharing-title"
            aria-modal="true"
            className="profile-share-panel"
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
          >
            <button className="profile-share-close" onClick={() => setOpen(false)} type="button" aria-label="Close sharing settings">×</button>
            <p className="eyebrow">VIEW-ONLY PROFILE</p>
            <h2 id="profile-sharing-title">SHARE YOUR PROGRESS.</h2>
            <p>
              Friends can see weekly completion, logged weights and reps, exercise progress,
              and run summaries. Notes, PINs, tokens, heart rate, calories, and raw Health data stay private.
            </p>
            {status === "loading" ? <span className="profile-share-status">LOADING…</span> : null}
            {sharing ? (
              <>
                <div className="profile-share-state">
                  <span>{sharing.isPublic ? "PUBLIC" : "PRIVATE"}</span>
                  <strong>{sharing.isPublic ? "Anyone with the link can view" : "Only you can view your data"}</strong>
                </div>
                {sharing.isPublic && publicPath ? (
                  <div className="profile-share-actions">
                    <Link href={publicPath}>OPEN PROFILE ↗</Link>
                    <button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(`${window.location.origin}${publicPath}`);
                          setStatus("copied");
                        } catch {
                          setStatus("error");
                        }
                      }}
                      type="button"
                    >
                      {status === "copied" ? "COPIED ✓" : "COPY LINK"}
                    </button>
                    <button onClick={() => void updateSharing(false)} disabled={status === "saving"} type="button">
                      MAKE PRIVATE
                    </button>
                  </div>
                ) : (
                  <button
                    className="profile-share-enable"
                    disabled={status === "saving"}
                    onClick={() => void updateSharing(true)}
                    type="button"
                  >
                    {status === "saving" ? "ENABLING…" : "ENABLE PUBLIC PROFILE"}
                  </button>
                )}
              </>
            ) : null}
            {status === "error" ? <p className="profile-share-error">Could not update sharing. Please try again.</p> : null}
            <Link className="profile-directory-link" href="/profiles">VIEW PUBLIC PROFILES →</Link>
          </section>
        </div>
      ) : null}
    </>
  );
}
