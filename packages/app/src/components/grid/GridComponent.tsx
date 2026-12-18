import React, { useEffect, useMemo, useRef, useState } from "react";
import { CompiledGridConfigSchema, type CompiledGridConfig } from "@dc/core";
import { evaluateGrid, type GridMark } from "@dc/engine";
import type { ComponentHostProps } from "../../host/types.js";
import { DemoPointer } from "../shared/DemoPointer.js";

function buildLockedCells(
  config: CompiledGridConfig,
  workedIndices: readonly number[]
): Set<string> {
  const locked = new Set<string>();
  for (const g of config.givens ?? []) {
    locked.add(`${g.row}:${g.col}`);
  }
  const workedSet = new Set(workedIndices);
  config.rows.forEach((row, rIdx) => {
    if (workedSet.has(rIdx)) {
      for (const col of config.cols) {
        locked.add(`${row.id}:${col.id}`);
      }
    }
  });
  return locked;
}

function parseGridDraft(
  config: CompiledGridConfig,
  initialDraft: unknown,
  workedIndices: readonly number[]
): Record<string, GridMark> {
  const raw = (initialDraft as { marks?: Record<string, GridMark> } | undefined)?.marks ?? {};
  const next: Record<string, GridMark> = { ...raw };
  for (const g of config.givens ?? []) {
    next[`${g.row}:${g.col}`] = g.value;
  }
  const workedSet = new Set(workedIndices);
  config.rows.forEach((row, rIdx) => {
    if (!workedSet.has(rIdx)) return;
    const solCol = config.solution[row.id];
    if (!solCol) return;
    for (const col of config.cols) {
      next[`${row.id}:${col.id}`] = col.id === solCol ? "tick" : "cross";
    }
  });
  return next;
}

export const GridComponent: React.FC<ComponentHostProps<CompiledGridConfig>> = ({
  config: rawConfig,
  mode,
  hidePrompt,
  hintLevel,
  initialDraft,
  context,
  resolveText,
  speak,
  onDraftChange,
  onSubmit,
}) => {
  const config = useMemo(() => CompiledGridConfigSchema.parse(rawConfig), [rawConfig]);
  const workedIndices = context?.workedIndices ?? [];
  const wrongIndices = context?.wrongIndices ?? [];
  const workedSet = useMemo(() => new Set(workedIndices), [workedIndices]);
  const wrongSet = useMemo(() => new Set(wrongIndices), [wrongIndices]);
  const lockedCells = useMemo(() => buildLockedCells(config, workedIndices), [config, workedIndices]);

  const [marks, setMarks] = useState<Record<string, GridMark>>(() =>
    parseGridDraft(config, initialDraft, workedIndices)
  );
  const marksRef = useRef(marks);
  marksRef.current = marks;
  const [autoCross, setAutoCross] = useState(true);
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [mountTime] = useState<number>(() => Date.now());

  useEffect(() => {
    const synced = parseGridDraft(config, initialDraft, workedIndices);
    marksRef.current = synced;
    setMarks(synced);
  }, [config, initialDraft, workedIndices]);

  const cycleCell = (rowId: string, colId: string) => {
    const cellKey = `${rowId}:${colId}`;
    if (mode === "review" || lockedCells.has(cellKey)) return;
    setValidationMsg(null);
    const cur: GridMark = marksRef.current[cellKey] ?? "empty";
    const nextVal: GridMark = cur === "empty" ? "tick" : cur === "tick" ? "cross" : "empty";
    const next: Record<string, GridMark> = { ...marksRef.current, [cellKey]: nextVal };

    if (nextVal === "tick" && autoCross) {
      for (const col of config.cols) {
        const k = `${rowId}:${col.id}`;
        if (col.id !== colId && !lockedCells.has(k) && (next[k] ?? "empty") === "empty") {
          next[k] = "cross";
        }
      }
      for (const row of config.rows) {
        const k = `${row.id}:${colId}`;
        if (row.id !== rowId && !lockedCells.has(k) && (next[k] ?? "empty") === "empty") {
          next[k] = "cross";
        }
      }
    }

    marksRef.current = next;
    setMarks(next);
    onDraftChange({ marks: next });
  };

  if (mode === "demo") {
    const firstRow = config.rows[0]!;
    const solCol = config.solution[firstRow.id] ?? "";
    const colLabel = config.cols.find((c) => c.id === solCol)?.labelKey ?? solCol;
    return (
      <div className="comic-panel-sm" style={{ padding: "1rem", background: "var(--comic-sky)" }} data-testid="grid-demo-board">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
            Watson&apos;s worked example (grid row 1)
          </div>
          <DemoPointer label="Ticked here" />
        </div>
        <div className="comic-panel-sm" style={{ padding: "0.7rem", fontWeight: 700 }}>
          Tick (✓) <strong>{resolveText(firstRow.labelKey)}</strong> → <strong>{resolveText(colLabel)}</strong>, then cross out (✗) the other cells in that row and column.
        </div>
        <div style={{ marginTop: "0.9rem", display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            className="comic-btn comic-btn--primary"
            onClick={() => onSubmit({ status: "correct", traps: [], answer: { demoItemIndex: 0 }, attempts: 1, hintsUsed: 0, durationMs: 0 })}
          >
            Got it — my turn
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = () => {
    const res = evaluateGrid(config, marks, workedIndices);
    if (!res.complete) {
      const msg = `Tick exactly one match in each of the ${res.unplacedCount} remaining row(s).`;
      setValidationMsg(msg);
      speak(msg);
      return;
    }
    onSubmit({
      status: res.status,
      traps: res.traps,
      answer: { marks },
      attempts: (context?.attempts ?? 0) + 1,
      hintsUsed: 0,
      durationMs: Math.max(0, Date.now() - mountTime),
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }} data-testid="grid-board">
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
        {!hidePrompt ? (
          <h3 style={{ margin: 0, fontWeight: 800, fontSize: "1.02rem" }}>
            {config.promptKey ? resolveText(config.promptKey) : "Match each suspect to one trait"}
          </h3>
        ) : (
          <span />
        )}
        {mode !== "review" && (
          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", fontWeight: 700, minHeight: "44px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={autoCross}
              onChange={(e) => setAutoCross(e.target.checked)}
            />
            Auto-cross row &amp; column on ✓
          </label>
        )}
      </div>

      {mode === "review" && (
        <div className="comic-panel-sm review-summary-banner" data-testid="grid-review-banner">
          <strong>Expected Grid Matches:</strong>{" "}
          {config.rows
            .map((r) => {
              const solColId = config.solution[r.id];
              const solCol = config.cols.find((c) => c.id === solColId);
              return `${resolveText(r.labelKey)} -> ${solCol ? resolveText(solCol.labelKey) : String(solColId ?? "")}`;
            })
            .join(" · ")}
        </div>
      )}

      {validationMsg && (
        <div role="status" className="comic-panel-sm" style={{ padding: "0.7rem", background: "var(--comic-amber-soft)", fontWeight: 700 }}>
          {validationMsg}
        </div>
      )}

      <div tabIndex={0} role="region" aria-label="Deduction grid" className="table-wrapper">
        <table className="logic-grid-table">
          <thead>
            <tr>
              <th scope="col">Suspect / Clue</th>
              {config.cols.map((col) => (
                <th key={col.id} scope="col">
                  {resolveText(col.labelKey)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {config.rows.map((row, rIdx) => {
              const rowLabel = resolveText(row.labelKey);
              const isWrong = wrongSet.has(rIdx);
              const isWorked = workedSet.has(rIdx);
              const hintRowIdx =
                hintLevel >= 1 && hintLevel < 3 && mode !== "review"
                  ? wrongIndices[0] ??
                    config.rows.findIndex(
                      (r, i) => !workedSet.has(i) && !config.cols.some((c) => marks[`${r.id}:${c.id}`] === "tick")
                    )
                  : -1;
              return (
                <tr key={row.id} className={`${isWrong ? "grid-row--wrong" : isWorked ? "grid-row--locked" : ""} ${hintRowIdx === rIdx ? "hint-target-highlight" : ""}`}>
                  <th scope="row">
                    <div>{rowLabel}</div>
                    {isWrong && <span className="pill-badge pill-badge--crimson">Check row</span>}
                    {isWorked && <span className="pill-badge pill-badge--amber">Worked hint</span>}
                  </th>
                  {config.cols.map((col) => {
                    const colLabel = resolveText(col.labelKey);
                    const cellKey = `${row.id}:${col.id}`;
                    const mark = marks[cellKey] ?? "empty";
                    const isLocked = lockedCells.has(cellKey);
                    const symbol = mark === "tick" ? "✓" : mark === "cross" ? "✗" : "";
                    return (
                      <td key={col.id}>
                        <button
                          type="button"
                          disabled={isLocked || mode === "review"}
                          data-testid={`grid-cell-${row.id}-${col.id}`}
                          aria-label={`${rowLabel} and ${colLabel}: ${mark}${isLocked ? " (locked)" : ""}`}
                          className={`grid-cell-btn grid-cell-btn--${mark} ${isLocked ? "grid-cell-btn--locked" : ""}`}
                          onClick={() => cycleCell(row.id, col.id)}
                        >
                          {symbol}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {mode !== "review" && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="button" data-testid="grid-submit" className="comic-btn comic-btn--primary" onClick={handleSubmit}>
            Check Grid
          </button>
        </div>
      )}
    </div>
  );
};
