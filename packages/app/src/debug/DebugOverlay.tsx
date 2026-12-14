import React, { useRef, useState } from "react";
import type { CaseProgramV1, LogEntry, VMSnapshot } from "@dc/core";

export interface DebugOverlayProps {
  open: boolean;
  program: CaseProgramV1;
  snapshot: VMSnapshot;
  logs: readonly LogEntry[];
  onClose: () => void;
  onJumpToLabel: (label: string) => void;
  onReplayLastInteraction: () => void;
  onRecoverSafe: () => void;
  onRestartCase: () => void;
  onExportBackup: () => void;
  onImportBackup?: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
}

export const DebugOverlay: React.FC<DebugOverlayProps> = ({
  open,
  program,
  snapshot,
  logs,
  onClose,
  onJumpToLabel,
  onReplayLastInteraction,
  onRecoverSafe,
  onRestartCase,
  onExportBackup,
  onImportBackup,
}) => {
  const labelNames = Object.keys(program.labels).sort();
  const [selectedLabel, setSelectedLabel] = useState<string>(labelNames[0] ?? "");
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !onImportBackup) return;
    try {
      const text = await file.text();
      const result = await onImportBackup(text);
      setImportStatus(result.ok ? "Restored save JSON." : `Import failed: ${result.error ?? "unknown error"}`);
    } catch (err) {
      setImportStatus(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      event.target.value = "";
    }
  }

  if (!open) return null;

  const src = program.sourceMap[String(snapshot.pc)];
  const curInstr = program.program[snapshot.pc];

  return (
    <aside
      aria-label="Author Debug Overlay"
      data-testid="debug-overlay"
      className="comic-panel"
      style={{
        position: "fixed",
        top: "4.5rem",
        right: "1rem",
        zIndex: 50,
        width: "min(440px, 94vw)",
        maxHeight: "78dvh",
        overflowY: "auto",
        padding: "1rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.75rem",
        background: "#FFFFFF",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 style={{ fontSize: "0.95rem", fontWeight: 800 }}>Author Debug Overlay (EN-19)</h2>
        <button type="button" className="control-btn" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="comic-panel-sm" style={{ padding: "0.65rem", fontSize: "0.8rem", background: "var(--comic-tint)" }}>
        <div>
          <strong>PC:</strong> {snapshot.pc} ({curInstr?.op ?? "unknown"}) |{" "}
          <strong>Safe PC:</strong> {snapshot.safeReturnPc}
        </div>
        <div>
          <strong>Source:</strong> {src ? `${src.file}:${src.line} (${src.beat})` : "n/a"}
        </div>
        <div>
          <strong>Clues:</strong> {snapshot.tools.clues.join(", ") || "none"} |{" "}
          <strong>Stars:</strong> {snapshot.reputationStars}
        </div>
        <div>
          <strong>Vars:</strong> <code>{JSON.stringify(snapshot.vars)}</code>
        </div>
      </div>

      {labelNames.length > 0 && (
        <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
          <select
            aria-label="Jump to label"
            value={selectedLabel}
            onChange={(e) => setSelectedLabel(e.target.value)}
            style={{
              flex: 1,
              minHeight: "40px",
              borderRadius: "8px",
              border: "2px solid var(--comic-ink)",
              padding: "0 0.45rem",
            }}
          >
            {labelNames.map((lbl) => (
              <option key={lbl} value={lbl}>
                {lbl} (@{program.labels[lbl]})
              </option>
            ))}
          </select>
          <button
            type="button"
            className="control-btn"
            onClick={() => selectedLabel && onJumpToLabel(selectedLabel)}
          >
            Jump
          </button>
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
        <button
          type="button"
          className="control-btn"
          disabled={snapshot.lastInteractionPc === null}
          onClick={onReplayLastInteraction}
        >
          Replay last interaction
        </button>
        <button type="button" className="control-btn" onClick={onRecoverSafe}>
          Recover beat start
        </button>
        <button type="button" className="control-btn" onClick={onExportBackup}>
          Export JSON
        </button>
        {onImportBackup && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="visually-hidden"
              aria-label="Import save JSON in debug overlay"
              onChange={(e) => {
                void handleFileChange(e);
              }}
            />
            <button
              type="button"
              className="control-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              Import JSON
            </button>
          </>
        )}
        <button type="button" className="control-btn" onClick={onRestartCase}>
          Reset Case
        </button>
      </div>

      {importStatus && (
        <div
          role="status"
          style={{
            fontSize: "0.75rem",
            fontWeight: 700,
            color: importStatus.startsWith("Import failed") ? "var(--comic-red)" : "var(--comic-green)",
          }}
        >
          {importStatus}
        </div>
      )}

      <div>
        <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "var(--comic-muted)", marginBottom: "0.3rem" }}>
          lastResult
        </div>
        <pre
          style={{
            margin: 0,
            padding: "0.5rem",
            fontSize: "0.72rem",
            background: "var(--comic-tint)",
            borderRadius: "8px",
            overflowX: "auto",
          }}
        >
          {snapshot.lastResult ? JSON.stringify(snapshot.lastResult, null, 2) : "null"}
        </pre>
      </div>

      <div>
        <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "var(--comic-muted)", marginBottom: "0.3rem" }}>
          RingBufferLogger ({logs.length} entries)
        </div>
        <div
          style={{
            maxHeight: "130px",
            overflowY: "auto",
            background: "#0F172A",
            color: "#E2E8F0",
            padding: "0.5rem",
            borderRadius: "8px",
            fontSize: "0.7rem",
            fontFamily: "monospace",
          }}
        >
          {logs.length === 0
            ? "No warnings or errors logged."
            : logs
                .slice(-15)
                .map((entry, idx) => (
                  <div key={`${entry.timestamp}_${idx}`}>
                    [{entry.level}] {entry.scope}: {entry.message}
                  </div>
                ))}
        </div>
      </div>
    </aside>
  );
};

