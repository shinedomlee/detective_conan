import React, { useMemo, useRef, useState } from "react";
import {
  type CarryItemRecord,
  type PlayEvent,
  type Profile,
  type RuntimeRegistries,
} from "@dc/core";
import { computeTopTraps, computeUnitMastery, recommendSideCases } from "@dc/engine";
import { isValidPinFormat } from "@dc/adapters";
import { BackupControls } from "../shell/BackupControls.js";

type DashboardTab = "mastery" | "traps" | "history" | "settings";

const TABS: Array<{ id: DashboardTab; label: string }> = [
  { id: "mastery", label: "Mastery" },
  { id: "traps", label: "Traps & Review" },
  { id: "history", label: "History & Carry" },
  { id: "settings", label: "Profiles & Settings" },
];

export interface ParentDashboardProps {
  profile: Profile;
  profiles: readonly Profile[];
  registries: RuntimeRegistries;
  events: readonly PlayEvent[];
  carryItems: readonly CarryItemRecord[];
  onClose: () => void;
  onSwitchProfile: (profileId: string) => Promise<void>;
  onCreateProfile: (name: string, avatar: string) => Promise<void>;
  onSetReminderMinutes: (minutes: number) => void;
  onChangePin: (newPin: string) => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
}

const STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  mastered: { label: "Mastered", cls: "pill-badge pill-badge--emerald" },
  due_for_review: { label: "Due for Review", cls: "pill-badge pill-badge--amber" },
  practising: { label: "Practising", cls: "pill-badge pill-badge--amber" },
  not_started: { label: "Not started", cls: "pill-badge" },
};

export const ParentDashboard: React.FC<ParentDashboardProps> = ({
  profile,
  profiles,
  registries,
  events,
  carryItems,
  onClose,
  onSwitchProfile,
  onCreateProfile,
  onSetReminderMinutes,
  onChangePin,
  onExportBackup,
  onImportBackup,
}) => {
  const [activeTab, setActiveTab] = useState<DashboardTab>("mastery");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [newName, setNewName] = useState("");
  const [newAvatar, setNewAvatar] = useState("watson");
  const [newPin, setNewPin] = useState("");
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const nowIso = useMemo(() => new Date().toISOString(), []);
  const masteryMap = useMemo(
    () =>
      computeUnitMastery(events, registries.curriculum, nowIso, {
        profileId: profile.id,
      }),
    [events, nowIso, profile.id, registries.curriculum]
  );
  const topTraps = useMemo(
    () => computeTopTraps(events, registries.curriculum, nowIso, 14, 3, profile.id),
    [events, nowIso, profile.id, registries.curriculum]
  );
  const recommendations = useMemo(
    () => recommendSideCases(masteryMap, topTraps, registries.curriculum),
    [masteryMap, registries.curriculum, topTraps]
  );

  const handleTabKeyDown = (idx: number, e: React.KeyboardEvent) => {
    let next = idx;
    if (e.key === "ArrowRight") next = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    else return;
    e.preventDefault();
    const tab = TABS[next]!;
    setActiveTab(tab.id);
    tabRefs.current[next]?.focus();
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setSettingsMsg("Enter a detective name first.");
      return;
    }
    setBusy(true);
    try {
      await onCreateProfile(trimmed, newAvatar);
      setNewName("");
      setSettingsMsg(`Switched to profile '${trimmed}'.`);
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : "Could not create profile.");
    } finally {
      setBusy(false);
    }
  };

  const handlePinUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPinFormat(newPin)) {
      setSettingsMsg("New PIN must be 4 numeric digits.");
      return;
    }
    setBusy(true);
    try {
      await onChangePin(newPin);
      setNewPin("");
      setSettingsMsg("Parent PIN updated.");
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : "Could not update PIN.");
    } finally {
      setBusy(false);
    }
  };

  const recentEvents = [...events].reverse().slice(0, 40);

  return (
    <div className="app-shell" data-testid="parent-dashboard">
      <header className="top-bar">
        <div className="brand-group">
          <div className="case-kicker">Parent &amp; Mentor Console</div>
          <h1 className="case-title">Dashboard · {profile.name}</h1>
        </div>
        <button
          type="button"
          className="comic-btn comic-btn--primary"
          data-testid="parent-close-btn"
          onClick={onClose}
        >
          Back to Kid Mode
        </button>
      </header>

      <main className={`stage-main stage-main--${profile.settings.textSize}`}>
        <div className="comic-panel" style={{ padding: "1rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div className="parent-tabs" role="tablist" aria-label="Parent dashboard sections">
            {TABS.map((t, idx) => (
              <button
                key={t.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`parent-tab-${t.id}`}
                type="button"
                role="tab"
                data-testid={`parent-tab-${t.id}`}
                aria-controls={`parent-panel-${t.id}`}
                aria-selected={activeTab === t.id}
                tabIndex={activeTab === t.id ? 0 : -1}
                className="parent-tab-btn"
                onClick={() => setActiveTab(t.id)}
                onKeyDown={(e) => handleTabKeyDown(idx, e)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <section
            id="parent-panel-mastery"
            role="tabpanel"
            aria-labelledby="parent-tab-mastery"
            hidden={activeTab !== "mastery"}
            data-testid="parent-panel-mastery"
          >
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "0.75rem" }}>
              {Object.entries(registries.curriculum.units).map(([unitId, unit]) => {
                const m = masteryMap[unitId];
                const badge = STATUS_BADGES[m?.status ?? "not_started"]!;
                return (
                  <article key={unitId} className="comic-panel-sm" style={{ padding: "0.85rem", display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                      <strong>{unitId} · {unit.kidName}</strong>
                      <span className={badge.cls}>{badge.label}</span>
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "var(--comic-muted)", fontWeight: 600 }}>
                      {unit.formalName}
                    </div>
                    <div style={{ fontSize: "0.82rem", fontWeight: 700 }}>
                      Clean solves: {m?.cleanSolveCount ?? 0}/3 · Settings: {m?.distinctSettings.length ?? 0}/2 · Span: {m?.spanDays ?? 0}d
                    </div>
                    {m && m.missingCriteria.length > 0 && (
                      <div style={{ fontSize: "0.78rem", color: "var(--comic-muted)" }}>
                        Next: {m.missingCriteria[0]}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          <section
            id="parent-panel-traps"
            role="tabpanel"
            aria-labelledby="parent-tab-traps"
            hidden={activeTab !== "traps"}
            data-testid="parent-panel-traps"
            style={{ display: activeTab === "traps" ? "flex" : "none", flexDirection: "column", gap: "1rem" }}
          >
            <div>
              <h2 style={{ fontSize: "1rem", fontWeight: 800, marginBottom: "0.5rem" }}>
                Top Traps (Last 14 Days)
              </h2>
              {topTraps.length === 0 ? (
                <p style={{ margin: 0, color: "var(--comic-muted)", fontWeight: 600 }}>
                  No traps triggered in the past 14 days.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
                  {topTraps.map((trap) => (
                    <div key={trap.trapId} className="comic-panel-sm" style={{ padding: "0.75rem", background: "var(--comic-amber-soft)" }}>
                      <div style={{ fontWeight: 800 }}>
                        {trap.trapId} — {trap.name} ({trap.count}×)
                      </div>
                      <div style={{ fontSize: "0.85rem", marginTop: "0.2rem" }}>{trap.explanation}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h2 style={{ fontSize: "1rem", fontWeight: 800, marginBottom: "0.5rem" }}>
                Recommended Side Practice &amp; Spaced Review
              </h2>
              {recommendations.length === 0 ? (
                <p style={{ margin: 0, color: "var(--comic-muted)", fontWeight: 600 }}>
                  Start cases to build personalised side-case recommendations.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  {recommendations.map((rec) => (
                    <div key={rec.unitId} className="comic-panel-sm" style={{ padding: "0.75rem" }}>
                      <strong>{rec.unitId} ({rec.kidName}):</strong> {rec.reason}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section
            id="parent-panel-history"
            role="tabpanel"
            aria-labelledby="parent-tab-history"
            hidden={activeTab !== "history"}
            data-testid="parent-panel-history"
            style={{ display: activeTab === "history" ? "flex" : "none", flexDirection: "column", gap: "1rem" }}
          >
            <div>
              <h2 style={{ fontSize: "1rem", fontWeight: 800, marginBottom: "0.5rem" }}>
                Recent Case Steps ({recentEvents.length} logged)
              </h2>
              {recentEvents.length === 0 ? (
                <p style={{ margin: 0, color: "var(--comic-muted)", fontWeight: 600 }}>
                  No steps recorded yet — start any case to log reasoning progress.
                </p>
              ) : (
                <div tabIndex={0} role="region" aria-label="Case attempt history" className="table-wrapper">
                  <table className="logic-grid-table">
                    <thead>
                      <tr>
                        <th scope="col">Case</th>
                        <th scope="col">Step</th>
                        <th scope="col">Status</th>
                        <th scope="col">Traps</th>
                        <th scope="col">Hints</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentEvents.map((ev) => (
                        <tr key={ev.eventId}>
                          <th scope="row">{ev.caseId}</th>
                          <td>{ev.stepId}</td>
                          <td>{ev.status}</td>
                          <td>{ev.traps.join(", ") || "—"}</td>
                          <td>{ev.hintsUsed}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h2 style={{ fontSize: "1rem", fontWeight: 800, marginBottom: "0.5rem" }}>
                Weekly Real-Life Carry Prompts ({carryItems.length})
              </h2>
              {carryItems.length === 0 ? (
                <p style={{ margin: 0, color: "var(--comic-muted)", fontWeight: 600 }}>
                  Finish any case to add its real-world dinner-table prompt here.
                </p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: "1.2rem", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                  {carryItems.map((q) => (
                    <li key={q.id} style={{ fontWeight: 600 }}>
                      <strong>{q.caseId}:</strong> {q.text ?? q.textKey} ({q.shownAt.slice(0, 10)})
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section
            id="parent-panel-settings"
            role="tabpanel"
            aria-labelledby="parent-tab-settings"
            hidden={activeTab !== "settings"}
            data-testid="parent-panel-settings"
            style={{ display: activeTab === "settings" ? "flex" : "none", flexDirection: "column", gap: "1rem" }}
          >
            {settingsMsg && (
              <div role="status" className="comic-panel-sm" style={{ padding: "0.65rem", background: "var(--comic-emerald-soft)", fontWeight: 700 }}>
                {settingsMsg}
              </div>
            )}

            <div className="comic-panel-sm" style={{ padding: "0.85rem" }}>
              <h2 style={{ fontSize: "0.98rem", fontWeight: 800, marginTop: 0 }}>Detective Profiles</h2>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
                {profiles.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`switch-profile-${p.id}`}
                    aria-pressed={p.id === profile.id}
                    className="comic-btn"
                    style={{
                      background: p.id === profile.id ? "var(--comic-cobalt)" : "var(--comic-tint)",
                      color: p.id === profile.id ? "#FFFFFF" : "var(--comic-ink)",
                      boxShadow: "none",
                    }}
                    onClick={() => void onSwitchProfile(p.id)}
                  >
                    {p.name} ({p.rank})
                  </button>
                ))}
              </div>

              <form onSubmit={(e) => void handleCreateProfile(e)} style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
                <label htmlFor="new-detective-name" className="visually-hidden">New detective name</label>
                <input
                  id="new-detective-name"
                  data-testid="new-profile-name-input"
                  type="text"
                  placeholder="New kid profile name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  style={{ padding: "0.55rem 0.75rem", minHeight: "44px", borderRadius: "8px", border: "2px solid var(--comic-ink)", font: "inherit", fontSize: "max(16px, 1em)" }}
                />
                <label htmlFor="new-detective-avatar" className="visually-hidden">Avatar</label>
                <select
                  id="new-detective-avatar"
                  value={newAvatar}
                  onChange={(e) => setNewAvatar(e.target.value)}
                  style={{ padding: "0.55rem", minHeight: "44px", borderRadius: "8px", border: "2px solid var(--comic-ink)", font: "inherit", fontSize: "max(16px, 1em)" }}
                >
                  <option value="watson">Watson</option>
                  <option value="mei">Mei</option>
                  <option value="ali">Ali</option>
                </select>
                <button type="submit" disabled={busy} data-testid="create-profile-btn" className="comic-btn comic-btn--primary">
                  Add Profile
                </button>
              </form>
            </div>

            <div className="comic-panel-sm" style={{ padding: "0.85rem", display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <h2 style={{ fontSize: "0.98rem", fontWeight: 800, margin: 0 }}>Session Break Reminder (EN-14)</h2>
                <div style={{ fontSize: "0.82rem", color: "var(--comic-muted)", fontWeight: 600 }}>
                  Gently reminds kids to rest their eyes after continuous play.
                </div>
              </div>
              <select
                data-testid="reminder-select"
                aria-label="Session break reminder minutes"
                value={profile.settings.sessionReminderMinutes ?? 20}
                onChange={(e) => onSetReminderMinutes(Number(e.target.value))}
                style={{ padding: "0.55rem 0.75rem", minHeight: "44px", borderRadius: "8px", border: "2px solid var(--comic-ink)", font: "inherit", fontSize: "max(16px, 1em)", fontWeight: 700 }}
              >
                <option value={0}>Off</option>
                <option value={15}>Every 15 min</option>
                <option value={20}>Every 20 min</option>
                <option value={30}>Every 30 min</option>
              </select>
            </div>

            <form onSubmit={(e) => void handlePinUpdate(e)} className="comic-panel-sm" style={{ padding: "0.85rem", display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center", justifyContent: "space-between" }}>
              <label htmlFor="change-pin-input" style={{ fontWeight: 800 }}>Update 4-Digit Parent PIN</label>
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                <input
                  id="change-pin-input"
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  placeholder="4 digits"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  style={{ width: "120px", padding: "0.55rem", minHeight: "44px", borderRadius: "8px", border: "2px solid var(--comic-ink)", font: "inherit", fontSize: "max(16px, 1em)" }}
                />
                <button type="submit" disabled={busy} className="comic-btn comic-btn--ghost">
                  Change PIN
                </button>
              </div>
            </form>

            <div className="comic-panel-sm" style={{ padding: "0.85rem", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
              <span style={{ fontWeight: 800 }}>Backup &amp; Telemetry JSON</span>
              <BackupControls
                importAriaLabel="Import save JSON from Parent Dashboard"
                onExportBackup={onExportBackup}
                onImportBackup={onImportBackup}
              />
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
