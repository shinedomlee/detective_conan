import React, { useMemo, useRef, useState } from "react";
import {
  getTeachingPolicy,
  type CarryItemRecord,
  type PackManifest,
  type PlayEvent,
  type PlaytestNoteRecord,
  type Profile,
  type RuntimeRegistries,
  type VMSnapshot,
} from "@dc/core";
import {
  computeBeforeAfterComparison,
  computeCalibration,
  computeTopTraps,
  computeUnitMastery,
  isAssessmentEvent,
  recommendSideCases,
} from "@dc/engine";
import { isValidPinFormat } from "@dc/adapters";
import { BackupControls } from "../shell/BackupControls.js";
import type { CaseLockStatus } from "../welcome/caseCatalog.js";

const MS_PER_WEEK = 7 * 86_400_000;

type DashboardTab = "mastery" | "traps" | "check" | "history" | "settings";

const TABS: Array<{ id: DashboardTab; label: string }> = [
  { id: "mastery", label: "Mastery" },
  { id: "traps", label: "Traps & Review" },
  { id: "check", label: "Calibration & Check" },
  { id: "history", label: "History & Carry" },
  { id: "settings", label: "Profiles & Settings" },
];

export interface ParentDashboardProps {
  profile: Profile;
  profiles: readonly Profile[];
  registries: RuntimeRegistries;
  events: readonly PlayEvent[];
  carryItems: readonly CarryItemRecord[];
  playtestNotes?: readonly PlaytestNoteRecord[];
  checkCases?: readonly { id: string; title: string }[];
  allManifests?: readonly PackManifest[];
  allCaseOptions?: readonly { id: string; title: string; version: string; packId: string }[];
  snapshotsByCaseId?: Record<string, VMSnapshot>;
  lockMap?: ReadonlyMap<string, CaseLockStatus>;
  onClose: () => void;
  onSwitchProfile: (profileId: string) => Promise<void>;
  onCreateProfile: (name: string, avatar: string) => Promise<void>;
  onSetReminderMinutes: (minutes: number) => void;
  onToggleWatsonCoPlay?: () => void;
  onToggleUnlockAll?: () => void;
  onAddPlaytestNote?: (caseId: string, note: string) => Promise<void>;
  onExportCsv?: () => void;
  onLaunchCase?: (caseId: string) => void;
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
  playtestNotes = [],
  checkCases = [],
  allManifests = [],
  allCaseOptions = [],
  snapshotsByCaseId = {},
  lockMap,
  onClose,
  onSwitchProfile,
  onCreateProfile,
  onSetReminderMinutes,
  onToggleWatsonCoPlay,
  onToggleUnlockAll,
  onAddPlaytestNote,
  onExportCsv,
  onLaunchCase,
  onChangePin,
  onExportBackup,
  onImportBackup,
}) => {
  const [activeTab, setActiveTab] = useState<DashboardTab>("mastery");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [newName, setNewName] = useState("");
  const [newAvatar, setNewAvatar] = useState("watson");
  const [newPin, setNewPin] = useState("");
  const [noteCaseId, setNoteCaseId] = useState(allCaseOptions[0]?.id ?? "GENERAL");
  const [noteText, setNoteText] = useState("");
  const [showAllCarry, setShowAllCarry] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const nowIso = useMemo(() => new Date().toISOString(), []);
  const policy = useMemo(() => getTeachingPolicy(profile.rank), [profile.rank]);
  const masteryMap = useMemo(
    () =>
      computeUnitMastery(events, registries.curriculum, nowIso, {
        profileId: profile.id,
        policy,
      }),
    [events, nowIso, policy, profile.id, registries.curriculum]
  );
  const topTraps = useMemo(
    () => computeTopTraps(events, registries.curriculum, nowIso, 14, 3, profile.id),
    [events, nowIso, profile.id, registries.curriculum]
  );
  const recommendations = useMemo(
    () => recommendSideCases(masteryMap, topTraps, registries.curriculum),
    [masteryMap, registries.curriculum, topTraps]
  );
  const sideCaseByUnit = useMemo(() => {
    const map = new Map<string, { id: string; title: string; locked: boolean; lockReason?: string }>();
    const sidePacks = allManifests.filter((m) => m.kind === "side");
    const candidatesByUnit = new Map<
      string,
      Array<{ id: string; title: string; locked: boolean; lockReason?: string; unsolved: boolean; newSetting: boolean }>
    >();
    for (const pack of sidePacks) {
      for (const c of pack.cases) {
        const lockInfo = lockMap?.get(c.id);
        const unsolved = snapshotsByCaseId[c.id]?.completed !== true;
        for (const u of c.units ?? []) {
          const solvedSettings = new Set(masteryMap[u]?.distinctSettings ?? []);
          const list = candidatesByUnit.get(u) ?? [];
          list.push({
            id: c.id,
            title: c.title ?? c.id,
            locked: lockInfo?.locked ?? false,
            ...(lockInfo?.reason !== undefined ? { lockReason: lockInfo.reason } : {}),
            unsolved,
            newSetting: !solvedSettings.has(c.setting ?? pack.setting),
          });
          candidatesByUnit.set(u, list);
        }
      }
    }
    for (const [u, list] of candidatesByUnit) {
      const best =
        list.find((x) => !x.locked && x.unsolved && x.newSetting) ??
        list.find((x) => !x.locked && x.unsolved) ??
        list.find((x) => !x.locked) ??
        list[0];
      if (best) {
        map.set(u, {
          id: best.id,
          title: best.title,
          locked: best.locked,
          ...(best.lockReason !== undefined ? { lockReason: best.lockReason } : {}),
        });
      }
    }
    return map;
  }, [allManifests, lockMap, masteryMap, snapshotsByCaseId]);
  const calibration = useMemo(
    () => computeCalibration(events, { profileId: profile.id }),
    [events, profile.id]
  );
  const beforeAfter = useMemo(
    () => computeBeforeAfterComparison(events, registries.curriculum, { profileId: profile.id }),
    [events, profile.id, registries.curriculum]
  );
  const profileNotes = useMemo(
    () => playtestNotes.filter((n) => n.profileId === profile.id).slice().reverse(),
    [playtestNotes, profile.id]
  );
  const weeklyCarryItems = useMemo(() => {
    if (showAllCarry) return carryItems;
    const cutoff = Date.now() - MS_PER_WEEK;
    return carryItems.filter((item) => {
      const ts = Date.parse(item.shownAt);
      return Number.isFinite(ts) && ts >= cutoff;
    });
  }, [carryItems, showAllCarry]);

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddPlaytestNote || !noteText.trim()) return;
    setBusy(true);
    try {
      await onAddPlaytestNote(noteCaseId.trim() || "GENERAL", noteText.trim());
      setNoteText("");
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : "Could not save playtest note.");
    } finally {
      setBusy(false);
    }
  };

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

  const recentEvents = [...events].filter(isAssessmentEvent).reverse().slice(0, 40);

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
                      Clean solves: {m?.cleanSolveCount ?? 0}/{policy.masteryCriteria.minSolves} · Settings:{" "}
                      {m?.distinctSettings.length ?? 0}/{policy.masteryCriteria.minSettings} · Span: {m?.spanDays ?? 0}d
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
                  {recommendations.map((rec) => {
                    const sideTarget = sideCaseByUnit.get(rec.unitId);
                    return (
                      <div
                        key={rec.unitId}
                        className="comic-panel-sm"
                        style={{
                          padding: "0.75rem",
                          display: "flex",
                          flexWrap: "wrap",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "0.5rem",
                        }}
                      >
                        <div>
                          <strong>{rec.unitId} ({rec.kidName}):</strong> {rec.reason}
                        </div>
                        {onLaunchCase && sideTarget && (
                          <button
                            type="button"
                            data-testid={`launch-side-${rec.unitId}`}
                            disabled={sideTarget.locked}
                            title={sideTarget.lockReason}
                            className="comic-btn comic-btn--primary"
                            style={{ minHeight: "36px", padding: "0.3rem 0.7rem", fontSize: "0.8rem" }}
                            onClick={() => {
                              onLaunchCase(sideTarget.id);
                              onClose();
                            }}
                          >
                            {sideTarget.locked ? "Side Locked (Finish PRE)" : `Play Side Practice (${sideTarget.id})`}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <section
            id="parent-panel-check"
            role="tabpanel"
            aria-labelledby="parent-tab-check"
            hidden={activeTab !== "check"}
            data-testid="parent-panel-check"
            style={{ display: activeTab === "check" ? "flex" : "none", flexDirection: "column", gap: "1rem" }}
          >
            <div className="comic-panel-sm" style={{ padding: "0.85rem" }} data-testid="calibration-panel">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                <h2 style={{ fontSize: "1rem", fontWeight: 800, margin: 0 }}>Confidence Calibration</h2>
                {onExportCsv && (
                  <button
                    type="button"
                    data-testid="export-csv-btn"
                    className="comic-btn comic-btn--ghost"
                    style={{ minHeight: "38px", padding: "0.35rem 0.75rem", fontSize: "0.82rem" }}
                    onClick={onExportCsv}
                  >
                    Export CSV Telemetry
                  </button>
                )}
              </div>
              <p style={{ margin: "0.45rem 0", fontSize: "0.88rem", fontWeight: 600 }}>
                {calibration.insight}
              </p>
              <div style={{ fontSize: "0.82rem", color: "var(--comic-muted)", marginBottom: "0.6rem" }}>
                Rated predictions: <strong>{calibration.totalRated}</strong> · Calibration score:{" "}
                <strong>{calibration.score !== null ? `${calibration.score}%` : "—"}</strong>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.5rem" }}>
                {calibration.buckets.map((bucket) => (
                  <div key={bucket.level} className="comic-panel-sm" style={{ padding: "0.65rem", background: "var(--comic-tint)" }}>
                    <div style={{ fontWeight: 800, textTransform: "uppercase", fontSize: "0.78rem" }}>
                      {bucket.level} (target {Math.round(bucket.targetRate * 100)}%)
                    </div>
                    <div style={{ fontSize: "0.9rem", fontWeight: 700, marginTop: "0.2rem" }}>
                      {bucket.total === 0
                        ? "No ratings yet"
                        : `${bucket.correct}/${bucket.total} (${Math.round((bucket.accuracy ?? 0) * 100)}%)`}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="comic-panel-sm" style={{ padding: "0.85rem" }} data-testid="before-after-panel">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.45rem" }}>
                <h2 style={{ fontSize: "1rem", fontWeight: 800, margin: 0 }}>Before &amp; After Check Pack</h2>
                {onLaunchCase && checkCases.length > 0 && (
                  <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                    {checkCases.map((chk) => {
                      const chkLocked = Boolean(lockMap?.get(chk.id)?.locked);
                      const chkReason = lockMap?.get(chk.id)?.reason;
                      return (
                        <button
                          key={chk.id}
                          type="button"
                          disabled={chkLocked}
                          title={chkReason}
                          data-testid={chk.id === "CHECK-R1-PRE" ? "launch-check-pre-btn" : chk.id === "CHECK-R1-POST" ? "launch-check-post-btn" : `launch-${chk.id}`}
                          className="comic-btn comic-btn--primary"
                          style={{ minHeight: "38px", padding: "0.35rem 0.75rem", fontSize: "0.82rem" }}
                          onClick={() => {
                            onLaunchCase(chk.id);
                            onClose();
                          }}
                        >
                          {chkLocked ? `${chk.title} Locked` : `Run ${chk.title}`}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              {!beforeAfter.valid && beforeAfter.invalidReason && (
                <div
                  role="status"
                  data-testid="before-after-invalid-banner"
                  className="comic-panel-sm"
                  style={{ padding: "0.65rem", background: "var(--comic-amber-soft)", color: "var(--comic-crimson)", fontWeight: 700, marginBottom: "0.55rem" }}
                >
                  Comparison marked invalid: {beforeAfter.invalidReason}
                </div>
              )}
              <p style={{ margin: "0 0 0.5rem", fontSize: "0.86rem", fontWeight: 600 }}>
                {beforeAfter.summary}
              </p>
              {beforeAfter.units.length > 0 && (
                <div tabIndex={0} role="region" aria-label="Before and after unit comparison" className="table-wrapper">
                  <table className="logic-grid-table">
                    <thead>
                      <tr>
                        <th scope="col">Unit</th>
                        <th scope="col">Group</th>
                        <th scope="col">Before</th>
                        <th scope="col">After</th>
                        <th scope="col">Delta</th>
                      </tr>
                    </thead>
                    <tbody>
                      {beforeAfter.units.map((u) => (
                        <tr key={u.unitId}>
                          <th scope="row">{u.unitId} · {u.kidName}</th>
                          <td>{u.taught ? "Taught" : "Untaught"}</td>
                          <td>{u.preAccuracy !== null ? `${Math.round(u.preAccuracy * 100)}%` : "—"}</td>
                          <td>{u.postAccuracy !== null ? `${Math.round(u.postAccuracy * 100)}%` : "—"}</td>
                          <td>{u.delta !== null ? `${u.delta >= 0 ? "+" : ""}${Math.round(u.delta * 100)}%` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="comic-panel-sm" style={{ padding: "0.85rem" }} data-testid="playtest-notes-section">
              <h2 style={{ fontSize: "1rem", fontWeight: 800, marginTop: 0, marginBottom: "0.5rem" }}>
                Playtest Notes ({profileNotes.length})
              </h2>
              {onAddPlaytestNote && (
                <form onSubmit={(e) => void handleNoteSubmit(e)} style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center", marginBottom: "0.65rem" }}>
                  <label htmlFor="playtest-note-case-select" className="visually-hidden">Case ID</label>
                  <select
                    id="playtest-note-case-select"
                    data-testid="playtest-note-case"
                    value={noteCaseId}
                    onChange={(e) => setNoteCaseId(e.target.value)}
                    style={{ width: "190px", padding: "0.5rem 0.65rem", minHeight: "42px", borderRadius: "8px", border: "2px solid var(--comic-ink)", font: "inherit", fontSize: "max(16px, 0.9em)", fontWeight: 700 }}
                  >
                    <option value="GENERAL">GENERAL (Overall)</option>
                    {allCaseOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.id} · v{c.version}
                      </option>
                    ))}
                  </select>
                  <label htmlFor="playtest-note-text-input" className="visually-hidden">Observation note</label>
                  <input
                    id="playtest-note-text-input"
                    data-testid="playtest-note-input"
                    type="text"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Record parent or playtest observation..."
                    style={{ flex: 1, minWidth: "200px", padding: "0.5rem 0.65rem", minHeight: "42px", borderRadius: "8px", border: "2px solid var(--comic-ink)", font: "inherit" }}
                  />
                  <button type="submit" disabled={busy || !noteText.trim()} data-testid="playtest-note-submit" className="comic-btn comic-btn--primary">
                    Save Note
                  </button>
                </form>
              )}
              {profileNotes.length === 0 ? (
                <div style={{ fontSize: "0.84rem", color: "var(--comic-muted)", fontWeight: 600 }}>
                  No playtest observations recorded yet.
                </div>
              ) : (
                <ul style={{ margin: 0, paddingLeft: "1.2rem", display: "grid", gap: "0.35rem" }}>
                  {profileNotes.map((n) => (
                    <li key={n.id} style={{ fontSize: "0.86rem", fontWeight: 600 }}>
                      <strong>{n.caseId}</strong> (v{n.caseVersion}, {n.createdAt.slice(0, 10)}
                      {n.anchorEventId ? `, log ${n.eventCount ?? 0}` : ""}): {n.note}
                    </li>
                  ))}
                </ul>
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
                        <th scope="col">Date</th>
                        <th scope="col">Case</th>
                        <th scope="col">Step</th>
                        <th scope="col">Status</th>
                        <th scope="col">Proof</th>
                        <th scope="col">Traps</th>
                        <th scope="col">Hints</th>
                        <th scope="col">Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentEvents.map((ev) => (
                        <tr key={ev.eventId}>
                          <td>{ev.timestamp.slice(0, 10)}</td>
                          <th scope="row">{ev.caseId}</th>
                          <td>{ev.stepId}</td>
                          <td>{ev.status}</td>
                          <td>
                            {ev.proofStatus === "proved"
                              ? "Proved"
                              : ev.proofStatus === "right_unproved"
                                ? "Unproved"
                                : "—"}
                          </td>
                          <td>{ev.traps.join(", ") || "—"}</td>
                          <td>{ev.hintsUsed}</td>
                          <td>{Math.round(ev.durationMs / 1000)}s</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
                <h2 style={{ fontSize: "1rem", fontWeight: 800, margin: 0 }}>
                  Weekly Real-Life Carry Prompts ({weeklyCarryItems.length} / {carryItems.length})
                </h2>
                {carryItems.length > 0 && (
                  <button
                    type="button"
                    data-testid="carry-show-all-toggle"
                    className="control-btn"
                    onClick={() => setShowAllCarry((v) => !v)}
                  >
                    {showAllCarry ? "Show last 7 days" : `Show all (${carryItems.length})`}
                  </button>
                )}
              </div>
              {weeklyCarryItems.length === 0 ? (
                <p style={{ margin: 0, color: "var(--comic-muted)", fontWeight: 600 }}>
                  {carryItems.length === 0
                    ? "Finish any case to add its real-world dinner-table prompt here."
                    : "No carry prompts from the past 7 days — click Show all to view older weeks."}
                </p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: "1.2rem", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                  {weeklyCarryItems.map((q) => (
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
                <h2 style={{ fontSize: "0.98rem", fontWeight: 800, margin: 0 }}>Session Break Reminder</h2>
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

            {onToggleWatsonCoPlay && (
              <div className="comic-panel-sm" style={{ padding: "0.85rem", display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <h2 style={{ fontSize: "0.98rem", fontWeight: 800, margin: 0 }}>Watson Co-Play Prompt</h2>
                  <div style={{ fontSize: "0.82rem", color: "var(--comic-muted)", fontWeight: 600 }}>
                    Show a non-blocking prompt card during accusation steps for parent-child explanation checks.
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="watson-coplay-toggle"
                  aria-pressed={profile.settings.watsonCoPlay !== false}
                  className={`comic-btn ${profile.settings.watsonCoPlay !== false ? "comic-btn--emerald" : "comic-btn--ghost"}`}
                  onClick={onToggleWatsonCoPlay}
                >
                  {profile.settings.watsonCoPlay !== false ? "Co-Play On" : "Co-Play Off"}
                </button>
              </div>
            )}

            {onToggleUnlockAll && (
              <div className="comic-panel-sm" style={{ padding: "0.85rem", display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <h2 style={{ fontSize: "0.98rem", fontWeight: 800, margin: 0 }}>Unlock All Cases (Parent Override)</h2>
                  <div style={{ fontSize: "0.82rem", color: "var(--comic-muted)", fontWeight: 600 }}>
                    Lets kids jump to any casebook out of order. Note: skipping Before Check first invalidates the Before/After score comparison.
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="unlock-all-toggle"
                  aria-pressed={Boolean(profile.settings.unlockAllCases)}
                  className={`comic-btn ${profile.settings.unlockAllCases ? "comic-btn--emerald" : "comic-btn--ghost"}`}
                  onClick={onToggleUnlockAll}
                >
                  {profile.settings.unlockAllCases ? "All Unlocked" : "Sequential Lock On"}
                </button>
              </div>
            )}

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
