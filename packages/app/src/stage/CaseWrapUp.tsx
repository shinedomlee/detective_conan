import React, { Suspense, useMemo, useState } from "react";
import type { CaseProgramV1, PlayEvent, RuntimeRegistries, VMSnapshot } from "@dc/core";
import { isAssessmentEvent, segmentCaseRuns } from "@dc/engine";
import { BackupControls } from "../shell/BackupControls.js";

const LazyReasoningAutopsyPanel = React.lazy(() =>
  import("../autopsy/ReasoningAutopsyPanel.js").then((m) => ({
    default: m.ReasoningAutopsyPanel,
  }))
);

export interface CaseWrapUpProps {
  mode: "card.award" | "carry" | "end";
  unitId?: string;
  carryText?: string;
  snapshot: VMSnapshot;
  program?: CaseProgramV1;
  profileId?: string;
  registries: RuntimeRegistries;
  events: readonly PlayEvent[];
  onContinue?: () => void;
  onExportBackup: () => void;
  onRestartCase: () => void;
  onBackToCases?: () => void;
  onOpenParentDashboard?: () => void;
}

export const CaseWrapUp: React.FC<CaseWrapUpProps> = ({
  mode,
  unitId,
  carryText,
  snapshot,
  program,
  profileId,
  registries,
  events,
  onContinue,
  onExportBackup,
  onRestartCase,
  onBackToCases,
  onOpenParentDashboard,
}) => {
  const [tab, setTab] = useState<"player" | "parent" | "autopsy">("player");

  const cardUnits = unitId ? [unitId] : snapshot.earnedCards;
  const primaryUnitId = cardUnits[0];
  const unitDef = primaryUnitId ? registries.curriculum.units[primaryUnitId] : undefined;

  const latestSummary = useMemo(() => {
    const runs = segmentCaseRuns(events);
    const latestRunEvents = (runs[runs.length - 1]?.events ?? events).filter(isAssessmentEvent);
    const hintsByStep = new Map<string, number>();
    for (const ev of latestRunEvents) {
      hintsByStep.set(ev.stepId, Math.max(hintsByStep.get(ev.stepId) ?? 0, ev.hintsUsed));
    }
    const totalHints = [...hintsByStep.values()].reduce((acc, n) => acc + n, 0);
    const uniqueTraps = [...new Set(latestRunEvents.flatMap((e) => e.traps))];
    const provedEvent = [...latestRunEvents].reverse().find((e) => e.proofStatus === "proved");
    const loggedObjectives = [...new Set(latestRunEvents.flatMap((e) => e.assesses))];
    return { totalHints, uniqueTraps, provedEvent, loggedObjectives, latestRunEvents };
  }, [events]);

  const { totalHints, uniqueTraps, provedEvent, loggedObjectives } = latestSummary;

  return (
    <section
      className="comic-panel"
      style={{ padding: "1.15rem", display: "flex", flexDirection: "column", gap: "1rem" }}
      data-testid="case-wrapup"
    >
      {mode === "end" && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.5rem",
            paddingBottom: "0.65rem",
            borderBottom: "2px solid #e2e8f0",
          }}
        >
          <h2 style={{ fontSize: "1.15rem", fontWeight: 800 }}>Case {snapshot.caseId} Complete!</h2>
          <div className="size-group" role="group" aria-label="Wrap-up view mode">
            <button
              type="button"
              data-testid="wrap-player-btn"
              aria-pressed={tab === "player"}
              className="size-btn"
              style={{
                padding: "0 0.9rem",
                background: tab === "player" ? "var(--comic-cobalt)" : "#FFFFFF",
                color: tab === "player" ? "#FFFFFF" : "var(--comic-ink)",
              }}
              onClick={() => setTab("player")}
            >
              Player view
            </button>
            <button
              type="button"
              data-testid="wrap-parent-btn"
              aria-pressed={tab === "parent"}
              className="size-btn"
              style={{
                padding: "0 0.9rem",
                borderLeft: "2px solid var(--comic-ink)",
                background: tab === "parent" ? "var(--comic-cobalt)" : "#FFFFFF",
                color: tab === "parent" ? "#FFFFFF" : "var(--comic-ink)",
              }}
              onClick={() => setTab("parent")}
            >
              Parent peek
            </button>
            <button
              type="button"
              data-testid="wrap-autopsy-btn"
              aria-pressed={tab === "autopsy"}
              className="size-btn"
              style={{
                padding: "0 0.9rem",
                borderLeft: "2px solid var(--comic-ink)",
                background: tab === "autopsy" ? "var(--comic-cobalt)" : "#FFFFFF",
                color: tab === "autopsy" ? "#FFFFFF" : "var(--comic-ink)",
              }}
              onClick={() => setTab("autopsy")}
            >
              Autopsy
            </button>
          </div>
        </div>
      )}

      {(mode !== "end" || tab === "player") && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
          {(mode === "card.award" || mode === "end") && unitDef && (
            <div
              className="comic-panel-sm"
              style={{
                padding: "1.1rem",
                borderLeft: "10px solid var(--comic-cobalt)",
              }}
              data-testid="casebook-card-award"
            >
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.5rem" }}>
                <div>
                  <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
                    Casebook Card Earned | Unit {primaryUnitId}
                  </div>
                  <h3 style={{ fontSize: "1.35rem", fontWeight: 800, marginTop: "0.15rem" }}>
                    {unitDef.kidName}
                  </h3>
                  <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--comic-muted)" }}>
                    Formal name: {unitDef.formalName}
                  </div>
                </div>
                <span
                  style={{
                    alignSelf: "flex-start",
                    padding: "0.3rem 0.65rem",
                    borderRadius: "8px",
                    border: "2px solid var(--comic-ink)",
                    background: "var(--comic-emerald-soft)",
                    color: "var(--comic-emerald-text)",
                    fontSize: "0.78rem",
                    fontWeight: 800,
                  }}
                >
                  Added to Casebook
                </span>
              </div>
              <p style={{ margin: "0.75rem 0 0", fontWeight: 700 }}>&ldquo;{unitDef.card.rule}&rdquo;</p>
              <div
                style={{
                  marginTop: "0.65rem",
                  padding: "0.65rem 0.8rem",
                  borderRadius: "10px",
                  border: "2px solid var(--comic-ink)",
                  background: "var(--comic-sky)",
                  fontSize: "0.88rem",
                }}
              >
                <strong>Example:</strong> {unitDef.card.example}
              </div>
            </div>
          )}

          {(mode === "carry" || mode === "end") && carryText && (
            <div
              className="comic-panel-sm"
              style={{
                padding: "0.95rem 1.05rem",
                background: "var(--comic-amber-soft)",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.75rem",
              }}
              data-testid="carry-prompt-card"
            >
              <div style={{ flex: "1 1 280px" }}>
                <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "var(--comic-amber-text)" }}>
                  Try this at home (Carry Prompt)
                </div>
                <p style={{ margin: "0.25rem 0 0", fontWeight: 800 }}>&ldquo;{carryText}&rdquo;</p>
              </div>
              {mode === "end" && (
                <div
                  className="comic-panel-sm"
                  style={{ padding: "0.5rem 0.85rem", fontSize: "0.78rem", fontWeight: 800 }}
                >
                  Great work! Take a short break before your next case.
                </div>
              )}
            </div>
          )}

          {mode !== "end" && onContinue && (
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                data-testid="wrap-continue-btn"
                className="comic-btn comic-btn--primary"
                onClick={onContinue}
              >
                {mode === "card.award" ? "Continue to Carry Prompt" : "Finish Case"}
              </button>
            </div>
          )}

          {mode === "end" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", alignItems: "flex-end" }}>
              <BackupControls
                variant="comic"
                importAriaLabel="Import save JSON file"
                onExportBackup={onExportBackup}
                trailingActions={
                  <>
                    <button
                      type="button"
                      data-testid="restart-case-btn"
                      className="comic-btn comic-btn--primary"
                      onClick={onRestartCase}
                    >
                      Play Case Again
                    </button>
                    {onBackToCases && (
                      <button
                        type="button"
                        data-testid="wrap-back-cases-btn"
                        className="comic-btn comic-btn--ghost"
                        onClick={onBackToCases}
                      >
                        Back to Casebook
                      </button>
                    )}
                  </>
                }
              />
            </div>
          )}
        </div>
      )}

      {mode === "end" && tab === "parent" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }} data-testid="parent-peek-panel">
          <div className="stats-grid">
            <div className="comic-panel-sm" style={{ padding: "0.75rem", background: "var(--comic-tint)" }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--comic-muted)" }}>
                Objectives logged
              </div>
              <div style={{ fontWeight: 800, marginTop: "0.25rem" }}>
                {loggedObjectives.join(", ") || program?.header.assesses.join(", ") || "None logged"}
              </div>
            </div>
            <div className="comic-panel-sm" style={{ padding: "0.75rem", background: "var(--comic-tint)" }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--comic-muted)" }}>
                Proof status
              </div>
              <div style={{ fontWeight: 800, marginTop: "0.25rem" }}>
                {provedEvent
                  ? `Proved (${(provedEvent.confidence ?? "sure").toUpperCase()})`
                  : "Completed"}
              </div>
            </div>
            <div className="comic-panel-sm" style={{ padding: "0.75rem", background: "var(--comic-tint)" }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--comic-muted)" }}>
                Hints used
              </div>
              <div style={{ fontWeight: 800, marginTop: "0.25rem" }}>{totalHints}</div>
            </div>
            <div className="comic-panel-sm" style={{ padding: "0.75rem", background: "var(--comic-tint)" }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--comic-muted)" }}>
                Reputation
              </div>
              <div style={{ fontWeight: 800, marginTop: "0.25rem" }}>{snapshot.reputationStars} / 3 stars</div>
            </div>
          </div>

          <div className="comic-panel-sm" style={{ padding: "0.85rem", background: "var(--comic-amber-soft)" }}>
            <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "var(--comic-amber-text)" }}>
              Traps logged in latest run ({latestSummary.latestRunEvents.length} steps)
            </div>
            <div style={{ fontWeight: 700, marginTop: "0.25rem" }}>
              {uniqueTraps.length > 0 ? uniqueTraps.join(", ") : "Zero traps triggered in this run."}
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: "0.6rem" }}>
            {onOpenParentDashboard && (
              <button
                type="button"
                data-testid="wrap-open-parent-dashboard-btn"
                className="comic-btn comic-btn--ghost"
                onClick={onOpenParentDashboard}
              >
                Full Parent Dashboard
              </button>
            )}
            <button type="button" className="comic-btn comic-btn--primary" onClick={onExportBackup}>
              Export Telemetry &amp; Save JSON
            </button>
          </div>
        </div>
      )}

      {mode === "end" && tab === "autopsy" && (
        <div data-testid="autopsy-tab-content">
          {program ? (
            <Suspense fallback={<div style={{ padding: "0.75rem" }}>Loading Reasoning Autopsy...</div>}>
              <LazyReasoningAutopsyPanel
                program={program}
                events={events}
                {...(profileId ? { profileId } : {})}
                registries={registries}
              />
            </Suspense>
          ) : (
            <div className="comic-panel-sm" style={{ padding: "0.85rem" }}>
              Reasoning Autopsy requires an active case program.
            </div>
          )}
        </div>
      )}
    </section>
  );
};
