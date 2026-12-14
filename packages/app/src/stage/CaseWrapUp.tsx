import React, { useRef, useState } from "react";
import type { PlayEvent, RuntimeRegistries, VMSnapshot } from "@dc/core";

export interface CaseWrapUpProps {
  mode: "card.award" | "carry" | "end";
  unitId?: string;
  carryText?: string;
  snapshot: VMSnapshot;
  registries: RuntimeRegistries;
  events: readonly PlayEvent[];
  onContinue?: () => void;
  onExportBackup: () => void;
  onImportBackup?: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
  onRestartCase: () => void;
}

export const CaseWrapUp: React.FC<CaseWrapUpProps> = ({
  mode,
  unitId,
  carryText,
  snapshot,
  registries,
  events,
  onContinue,
  onExportBackup,
  onImportBackup,
  onRestartCase,
}) => {
  const [tab, setTab] = useState<"player" | "parent">("player");
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onImportBackup) return;
    const text = await file.text();
    const res = await onImportBackup(text);
    setImportStatus(res.ok ? "Save file restored cleanly!" : `Import failed: ${res.error ?? "Invalid file"}`);
  };

  const cardUnits = unitId ? [unitId] : snapshot.earnedCards;
  const primaryUnitId = cardUnits[0] ?? "F1";
  const unitDef = registries.curriculum.units[primaryUnitId];

  const uniqueTraps = [...new Set(events.flatMap((e) => e.traps))];
  const provedEvent = [...events].reverse().find((e) => e.proofStatus === "proved");
  const totalHints = events.reduce((acc, e) => acc + e.hintsUsed, 0);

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
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                aria-label="Import save JSON file"
                className="visually-hidden"
                onChange={(e) => void handleFileChange(e)}
              />
              {importStatus && (
                <div role="status" style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--comic-cobalt)" }}>
                  {importStatus}
                </div>
              )}
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: "0.6rem" }}>
                <button type="button" className="comic-btn comic-btn--ghost" onClick={onExportBackup}>
                  Export Save JSON
                </button>
                {onImportBackup && (
                  <button
                    type="button"
                    className="comic-btn comic-btn--ghost"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Import Save JSON
                  </button>
                )}
                <button
                  type="button"
                  data-testid="restart-case-btn"
                  className="comic-btn comic-btn--primary"
                  onClick={onRestartCase}
                >
                  Play Case 1 Again
                </button>
              </div>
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
                {[...new Set(events.flatMap((e) => e.assesses))].join(", ") || "F1.R1.a, D1.R1.a"}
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
              Traps logged in IndexedDB ({events.length} events)
            </div>
            <div style={{ fontWeight: 700, marginTop: "0.25rem" }}>
              {uniqueTraps.length > 0 ? uniqueTraps.join(", ") : "Zero traps triggered in this run."}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
            <button type="button" className="comic-btn comic-btn--primary" onClick={onExportBackup}>
              Export Telemetry &amp; Save JSON
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
