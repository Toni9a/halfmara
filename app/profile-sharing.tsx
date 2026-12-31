"use client";

import Link from "next/link";
import { useState } from "react";

type SharingState = {
  isPublic: boolean;
  publicSlug: string | null;
};

type DataAccessState = {
  enabled: boolean;
  connectorEnabled: boolean;
  gymLogEnabled: boolean;
};

/** Some browsers refuse the clipboard API, so fall back to copying a hidden selection. */
async function copyPrivately(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return;
  } catch {
    const field = document.createElement("textarea");
    field.value = value;
    field.readOnly = true;
    field.style.cssText = "position:fixed;top:0;opacity:0";
    document.body.append(field);
    field.focus();
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    if (!copied) throw new Error("Copy was blocked");
  }
}

export default function ProfileSharing() {
  const [open, setOpen] = useState(false);
  const [sharing, setSharing] = useState<SharingState | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "saving" | "error" | "copied">("idle");
  const [dataAccess, setDataAccess] = useState<DataAccessState | null>(null);
  const [dataLink, setDataLink] = useState<string | null>(null);
  const [connectorToken, setConnectorToken] = useState<string | null>(null);
  const [gymLogKey, setGymLogKey] = useState<string | null>(null);
  const [gymLogStatus, setGymLogStatus] = useState<"idle" | "saving" | "error" | "copied" | "copy-error">("idle");
  const [dataStatus, setDataStatus] = useState<"idle" | "saving" | "error" | "copied" | "copy-error">("idle");

  async function openPanel() {
    setOpen(true);
    if (sharing && dataAccess) return;
    setStatus("loading");
    try {
      const [sharingResponse, dataResponse] = await Promise.all([
        fetch("/api/profile-sharing"),
        fetch("/api/chatgpt-data/access"),
      ]);
      if (!sharingResponse.ok || !dataResponse.ok) {
        throw new Error("Could not load sharing settings");
      }
      setSharing(await sharingResponse.json() as SharingState);
      setDataAccess(await dataResponse.json() as DataAccessState);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  async function createDataLink() {
    setDataStatus("saving");
    try {
      const response = await fetch("/api/chatgpt-data/access", { method: "POST" });
      if (!response.ok) throw new Error("Could not create data link");
      const result = await response.json() as { enabled: boolean; path: string };
      setDataAccess((current) => ({ enabled: result.enabled, connectorEnabled: current?.connectorEnabled ?? false, gymLogEnabled: current?.gymLogEnabled ?? false }));
      setDataLink(`${window.location.origin}${result.path}`);
      setDataStatus("idle");
    } catch {
      setDataStatus("error");
    }
  }

  async function revokeDataLink() {
    setDataStatus("saving");
    try {
      const response = await fetch("/api/chatgpt-data/access", { method: "DELETE" });
      if (!response.ok) throw new Error("Could not revoke data link");
      setDataAccess((current) => ({ enabled: false, connectorEnabled: current?.connectorEnabled ?? false, gymLogEnabled: current?.gymLogEnabled ?? false }));
      setDataLink(null);
      setDataStatus("idle");
    } catch {
      setDataStatus("error");
    }
  }

  async function updateConnectorAccess(method: "POST" | "DELETE") {
    setDataStatus("saving");
    try {
      const response = await fetch("/api/chatgpt-data/access?purpose=mcp", { method });
      if (!response.ok) throw new Error("Could not update connector access");
      const token = method === "POST" ? (await response.json() as { token: string }).token : null;
      setConnectorToken(token);
      setDataAccess((current) => ({ enabled: current?.enabled ?? false, connectorEnabled: token !== null, gymLogEnabled: current?.gymLogEnabled ?? false }));
      setDataStatus("idle");
    } catch {
      setDataStatus("error");
    }
  }

  async function updateGymLogAccess(method: "POST" | "DELETE") {
    setGymLogStatus("saving");
    try {
      const response = await fetch("/api/chatgpt-data/access?purpose=log", { method });
      if (!response.ok) throw new Error("Could not update gym log access");
      const key = method === "POST" ? (await response.json() as { token: string }).token : null;
      setGymLogKey(key);
      setDataAccess((current) => current && { ...current, gymLogEnabled: key !== null });
      setGymLogStatus("idle");
    } catch {
      setGymLogStatus("error");
    }
  }

  async function copyGymLogKey() {
    if (!gymLogKey) return;
    try {
      await copyPrivately(gymLogKey);
      setGymLogStatus("copied");
    } catch {
      setGymLogStatus("copy-error");
    }
  }

  async function copyForChatgpt() {
    if (!dataLink) return;
    const prompt = `Use this read-only JSON feed as my fitness history. Search and analyse it whenever I ask about my workouts, runs, exercise weights or reps: ${dataLink}`;
    try {
      await navigator.clipboard.writeText(prompt);
      setDataStatus("copied");
    } catch {
      setDataStatus("error");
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
            <div className="chatgpt-data-share">
              <p className="eyebrow">CHATGPT DATA LINK</p>
              <h3>LET ANOTHER CHAT READ YOUR TRAINING.</h3>
              <p>
                Creates a private, read-only link to your training history, runs, and daily
                health and nutrition records. Anyone with the link can read those records.
              </p>
              {dataAccess ? (
                <div className="chatgpt-data-state">
                  <span>{dataAccess.enabled ? "ACCESS ON" : "ACCESS OFF"}</span>
                  <strong>
                    {dataLink
                      ? "Your new link is ready. Copy it now."
                      : dataAccess.enabled
                        ? "A link is active. Replace it if you no longer have the original."
                        : "No external data link is active."}
                  </strong>
                </div>
              ) : null}
              {dataLink ? (
                <div className="chatgpt-data-actions">
                  <button onClick={() => void copyForChatgpt()} type="button">
                    {dataStatus === "copied" ? "COPIED ✓" : "COPY FOR CHATGPT"}
                  </button>
                  <a href={dataLink} target="_blank" rel="noreferrer">OPEN JSON ↗</a>
                  <button className="is-secondary" onClick={() => void revokeDataLink()} disabled={dataStatus === "saving"} type="button">
                    REVOKE LINK
                  </button>
                </div>
              ) : (
                <div className="chatgpt-data-actions">
                  <button onClick={() => void createDataLink()} disabled={dataStatus === "saving"} type="button">
                    {dataStatus === "saving"
                      ? "CREATING…"
                      : dataAccess?.enabled
                        ? "REPLACE LINK"
                        : "CREATE READ-ONLY LINK"}
                  </button>
                  {dataAccess?.enabled ? (
                    <button className="is-secondary" onClick={() => void revokeDataLink()} disabled={dataStatus === "saving"} type="button">
                      DISABLE ACCESS
                    </button>
                  ) : null}
                </div>
              )}
              {dataAccess ? (
                <div className="chatgpt-data-actions">
                  <button onClick={() => void updateConnectorAccess("POST")} disabled={dataStatus === "saving"} type="button">
                    {dataAccess.connectorEnabled ? "REPLACE MCP TOKEN" : "CREATE MCP TOKEN"}
                  </button>
                  {dataAccess.connectorEnabled ? (
                    <button onClick={() => void updateConnectorAccess("DELETE")} disabled={dataStatus === "saving"} type="button">
                      REVOKE MCP TOKEN
                    </button>
                  ) : null}
                  {connectorToken ? (
                    <button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(connectorToken);
                          setDataStatus("copied");
                        } catch {
                          setDataStatus("error");
                        }
                      }}
                      type="button"
                    >
                      {dataStatus === "copied" ? "MCP TOKEN COPIED" : "COPY MCP TOKEN"}
                    </button>
                  ) : null}
                </div>
              ) : null}
              {dataStatus === "error" ? (
                <p className="profile-share-error">Could not update ChatGPT access. Please try again.</p>
              ) : null}
            </div>
            {dataAccess ? (
              <div className="chatgpt-data-share">
                <p className="eyebrow">GYM LOG KEY</p>
                <h3>LET CLAUDE ADD YOUR SETS.</h3>
                <p>
                  This key can only add gym sets from the last 7 days. It cannot read your data,
                  or change or delete a set you already have.
                </p>
                <div className="chatgpt-data-state">
                  <span>{dataAccess.gymLogEnabled ? "LOGGING ON" : "LOGGING OFF"}</span>
                  <strong>
                    {gymLogKey
                      ? "Your new key is ready. Copy it now."
                      : dataAccess.gymLogEnabled
                        ? "A key is active. Turn it off to stop all logging."
                        : "No gym log key is active."}
                  </strong>
                </div>
                <div className="chatgpt-data-actions">
                  {gymLogKey ? (
                    <button onClick={() => void copyGymLogKey()} type="button">
                      {gymLogStatus === "copied" ? "KEY COPIED ✓" : "COPY GYM LOG KEY"}
                    </button>
                  ) : (
                    <button onClick={() => void updateGymLogAccess("POST")} disabled={gymLogStatus === "saving"} type="button">
                      {dataAccess.gymLogEnabled ? "REPLACE GYM LOG KEY" : "CREATE GYM LOG KEY"}
                    </button>
                  )}
                  {dataAccess.gymLogEnabled ? (
                    <button onClick={() => void updateGymLogAccess("DELETE")} disabled={gymLogStatus === "saving"} type="button">
                      TURN OFF LOGGING
                    </button>
                  ) : null}
                </div>
                {gymLogStatus === "copy-error" ? (
                  <p className="profile-share-error">Your browser blocked the copy. Open this page in Chrome or Safari and replace the key there.</p>
                ) : null}
                {gymLogStatus === "error" ? (
                  <p className="profile-share-error">Could not update the gym log key. Please try again.</p>
                ) : null}
              </div>
            ) : null}
            <Link className="profile-directory-link" href="/profiles">VIEW PUBLIC PROFILES →</Link>
          </section>
        </div>
      ) : null}
    </>
  );
}
