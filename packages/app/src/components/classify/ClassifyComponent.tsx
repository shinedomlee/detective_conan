import React, { useEffect, useMemo, useRef, useState } from "react";
import { CompiledClassifyConfigSchema, type CompiledClassifyConfig } from "@dc/core";
import { evaluateClassify } from "@dc/engine";
import { usePickOrDrag } from "../../host/usePickOrDrag.js";
import type { ComponentHostProps } from "../../host/types.js";
import { DemoPointer } from "../shared/DemoPointer.js";

function BinIcon({ icon }: { icon?: string | undefined }) {
  switch (icon) {
    case "eye":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case "ear":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <path d="M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0" />
          <path d="M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4" />
        </svg>
      );
    case "thought":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case "check":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      );
    default:
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
  }
}

const BIN_THEMES: Record<string, { bg: string; ink: string; sub: string }> = {
  saw: { bg: "#ECFDF5", ink: "#065F46", sub: "Direct eye" },
  heard: { bg: "#EFF6FF", ink: "#1E40AF", sub: "Someone told" },
  thinks: { bg: "#FFFBEB", ink: "#92400E", sub: "Idea / guess" },
};

function parseDraftAssignments(
  config: CompiledClassifyConfig,
  initialDraft: unknown,
  workedIndices: readonly number[]
): Record<number, string> {
  const workedSet = new Set(workedIndices);
  const raw =
    (initialDraft as { assignments?: Record<string | number, string> } | undefined)?.assignments ?? {};
  const next: Record<number, string> = {};
  config.items.forEach((item, idx) => {
    if (item.locked || workedSet.has(idx)) {
      next[idx] = item.answer;
      return;
    }
    const candidate = raw[idx] ?? raw[String(idx)];
    next[idx] = candidate && candidate !== "unsorted" ? candidate : "unsorted";
  });
  return next;
}

export const ClassifyComponent: React.FC<ComponentHostProps<CompiledClassifyConfig>> = ({
  config: rawConfig,
  mode,
  demoItemIndex = 0,
  hintLevel,
  initialDraft,
  context,
  resolveText,
  speak,
  onDraftChange,
  onSubmit,
}) => {
  const config = useMemo(() => CompiledClassifyConfigSchema.parse(rawConfig), [rawConfig]);
  const workedIndices = context?.workedIndices ?? [];
  const wrongIndices = context?.wrongIndices ?? [];
  const workedSet = useMemo(() => new Set(workedIndices), [workedIndices]);
  const wrongSet = useMemo(() => new Set(wrongIndices), [wrongIndices]);

  const [assignments, setAssignments] = useState<Record<number, string>>(() =>
    parseDraftAssignments(config, initialDraft, workedIndices)
  );
  const assignmentsRef = useRef(assignments);
  assignmentsRef.current = assignments;
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [movedIndices, setMovedIndices] = useState<ReadonlySet<number>>(() => new Set());
  const [mountTime] = useState<number>(() => Date.now());

  // Sync worked items or external resets cleanly without clobbering local drags unnecessarily
  useEffect(() => {
    const synced = parseDraftAssignments(config, initialDraft, workedIndices);
    assignmentsRef.current = synced;
    setAssignments(synced);
  }, [config, initialDraft, workedIndices]);

  useEffect(() => {
    setMovedIndices(new Set());
  }, [wrongIndices]);

  const assignItem = (idx: number, targetBin: string) => {
    const item = config.items[idx];
    if (mode === "review" || !item || item.locked || workedSet.has(idx)) return;
    setValidationMsg(null);
    setMovedIndices((prev) => {
      if (prev.has(idx)) return prev;
      const copy = new Set(prev);
      copy.add(idx);
      return copy;
    });
    const next = { ...assignmentsRef.current, [idx]: targetBin };
    assignmentsRef.current = next;
    setAssignments(next);
    onDraftChange({ assignments: next });
  };

  const {
    selectedId,
    dragState,
    activeDropZone,
    startPointerDrag,
    handleItemClick,
    handleZoneClick,
    clearSelection,
  } = usePickOrDrag({
    onDropItem: (itemId, zoneId) => {
      const idx = Number(itemId);
      if (Number.isInteger(idx)) {
        assignItem(idx, zoneId);
      }
    },
    ...(context?.announce ? { announce: context.announce } : {}),
  });

  useEffect(() => {
    if (selectedId === null) return;
    const idx = Number(selectedId);
    const item = config.items[idx];
    if (item?.locked || workedSet.has(idx)) {
      clearSelection();
    }
  }, [clearSelection, config.items, selectedId, workedSet]);

  if (mode === "demo") {
    const demoItem = config.items[demoItemIndex] ?? config.items[0];
    const targetBin = config.bins.find((b) => b.id === demoItem?.answer);
    const demoText = demoItem ? resolveText(demoItem.textKey) : "";
    const binLabel = targetBin ? resolveText(targetBin.labelKey) : "";

    return (
      <div
        className="comic-panel-sm"
        style={{ padding: "1rem", background: "var(--comic-sky)" }}
        data-testid="classify-demo-board"
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
            Watson&apos;s worked example (item {demoItemIndex + 1})
          </div>
          <DemoPointer label="Sorted here" />
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "0.75rem",
          }}
        >
          <div className="comic-panel-sm" style={{ padding: "0.65rem 0.9rem", fontWeight: 700, flex: "1 1 220px" }}>
            &ldquo;{demoText}&rdquo;
          </div>
          <span
            className="demo-hand-anim"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.35rem",
              background: "var(--comic-amber)",
              border: "2px solid var(--comic-ink)",
              borderRadius: "999px",
              padding: "0.35rem 0.85rem",
              fontWeight: 800,
              fontSize: "0.78rem",
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
            Moves to
          </span>
          <div
            className="comic-panel-sm"
            style={{
              padding: "0.65rem 1rem",
              background: "var(--comic-amber-soft)",
              fontWeight: 800,
              display: "inline-flex",
              alignItems: "center",
              gap: "0.45rem",
            }}
          >
            <BinIcon icon={targetBin?.icon} />
            <span>{binLabel}</span>
          </div>
        </div>
        <div style={{ marginTop: "0.9rem", display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          <button
            type="button"
            className="comic-btn comic-btn--primary"
            onClick={() =>
              onSubmit({
                status: "correct",
                traps: [],
                answer: { demoItemIndex },
                attempts: 1,
                hintsUsed: 0,
                durationMs: 0,
              })
            }
          >
            Got it — my turn
          </button>
        </div>
      </div>
    );
  }

  const firstWrongIdx =
    hintLevel >= 1 && hintLevel < 3 && mode !== "review"
      ? config.items.findIndex(
          (it, i) => !it.locked && !workedSet.has(i) && wrongSet.has(i) && !movedIndices.has(i)
        )
      : -1;
  const effectiveHintIdx =
    hintLevel >= 1 && hintLevel < 3 && mode !== "review" && firstWrongIdx === -1
      ? config.items.findIndex(
          (it, i) => !it.locked && !workedSet.has(i) && (!assignments[i] || assignments[i] === "unsorted")
        )
      : firstWrongIdx;

  // Stamp variant for F1-P3 / F1-P4 / F3 patterns
  if (config.variant === "stamps") {
    const handleStampSubmit = () => {
      const result = evaluateClassify(config, assignments, workedIndices);
      if (!result.complete) {
        const msg = `Pick a stamp for all ${result.unplacedCount} remaining item(s).`;
        setValidationMsg(msg);
        speak(msg);
        return;
      }
      onSubmit({
        status: result.status,
        traps: result.traps,
        answer: { assignments },
        attempts: (context?.attempts ?? 0) + 1,
        hintsUsed: 0,
        durationMs: Math.max(0, Date.now() - mountTime),
      });
    };

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
        {validationMsg && (
          <div className="comic-panel-sm" style={{ padding: "0.75rem", background: "var(--comic-amber-soft)", fontWeight: 700 }}>
            {validationMsg}
          </div>
        )}
        {config.items.map((item, idx) => {
          const isLocked = Boolean(item.locked || workedSet.has(idx));
          const isWrong = wrongSet.has(idx) && !movedIndices.has(idx);
          const isHintTarget = effectiveHintIdx === idx && !isLocked && mode !== "review";
          const text = resolveText(item.textKey);
          const current = assignments[idx] ?? "unsorted";
          return (
            <div
              key={item.textKey}
              className={`comic-panel-sm${isHintTarget ? " hint-target-highlight" : ""}`}
              style={{
                padding: "0.75rem",
                background: isWrong ? "var(--comic-crimson-soft)" : "var(--comic-paper)",
                borderColor: isWrong ? "var(--comic-crimson)" : "var(--comic-ink)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
                <div style={{ fontWeight: 700 }}>{text}</div>
                <button
                  type="button"
                  className="control-btn"
                  style={{ minHeight: "44px", minWidth: "44px", padding: "0 0.65rem" }}
                  aria-label={`Read aloud: ${text}`}
                  onClick={() => speak(text)}
                >
                  Speak
                </button>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.6rem" }}>
                {config.bins.map((bin) => {
                  const active = current === bin.id;
                  return (
                    <button
                      key={bin.id}
                      type="button"
                      disabled={isLocked || mode === "review"}
                      aria-pressed={active}
                      className="control-btn"
                      style={{
                        background: active ? "var(--comic-cobalt)" : "var(--comic-tint)",
                        color: active ? "#ffffff" : "var(--comic-ink)",
                      }}
                      onClick={() => assignItem(idx, bin.id)}
                    >
                      <BinIcon icon={bin.icon} />
                      <span>{resolveText(bin.labelKey)}</span>
                    </button>
                  );
                })}
              </div>
              {mode === "review" && (
                <div style={{ marginTop: "0.45rem", fontSize: "0.8rem", fontWeight: 700 }}>
                  <span className={`pill-badge ${current === item.answer ? "pill-badge--emerald" : "pill-badge--crimson"}`}>
                    {current === item.answer
                      ? "Matched"
                      : `Your stamp: ${current} | Correct: ${resolveText(config.bins.find((b) => b.id === item.answer)?.labelKey ?? item.answer)}`}
                  </span>
                </div>
              )}
            </div>
          );
        })}
        {mode !== "review" && (
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="button" className="comic-btn comic-btn--primary" onClick={handleStampSubmit}>
              Check answers
            </button>
          </div>
        )}
      </div>
    );
  }

  const unsortedIndices = config.items
    .map((_, idx) => idx)
    .filter((idx) => (assignments[idx] ?? "unsorted") === "unsorted");

  const handleResetUnsorted = () => {
    clearSelection();
    setValidationMsg(null);
    const next: Record<number, string> = {};
    const movedAll = new Set<number>();
    config.items.forEach((item, idx) => {
      movedAll.add(idx);
      next[idx] = item.locked || workedSet.has(idx) ? item.answer : "unsorted";
    });
    setMovedIndices(movedAll);
    assignmentsRef.current = next;
    setAssignments(next);
    onDraftChange({ assignments: next });
  };

  const handleSubmit = () => {
    clearSelection();
    const evalRes = evaluateClassify(config, assignments, workedIndices);
    if (!evalRes.complete) {
      const msg = `Sort all remaining cards first (${evalRes.unplacedCount} still in the unsorted tray).`;
      setValidationMsg(msg);
      context?.announce(msg);
      speak(msg);
      return;
    }
    setValidationMsg(null);
    onSubmit({
      status: evalRes.status,
      traps: evalRes.traps,
      answer: { assignments },
      attempts: (context?.attempts ?? 0) + 1,
      hintsUsed: 0,
      durationMs: Math.max(0, Date.now() - mountTime),
    });
  };

  const renderCard = (idx: number) => {
    const item = config.items[idx];
    if (!item) return null;
    const isLocked = Boolean(item.locked || workedSet.has(idx));
    const isWrong = wrongSet.has(idx) && !movedIndices.has(idx);
    const isSelected = selectedId === String(idx);
    const isHintTarget = effectiveHintIdx === idx && !isLocked && mode !== "review";
    const text = resolveText(item.textKey);

    const cardReadOnly = isLocked || mode === "review";
    const assignedBin = assignments[idx] ?? "unsorted";
    const expectedLabel = resolveText(config.bins.find((b) => b.id === item.answer)?.labelKey ?? item.answer);

    if (cardReadOnly) {
      return (
        <div
          key={item.textKey}
          data-testid={`classify-card-${idx}`}
          data-locked={isLocked ? "true" : undefined}
          className={`draggable-card ${isLocked ? "draggable-card--locked" : ""}`}
        >
          <div style={{ fontWeight: 700, fontSize: "0.9em" }}>
            {idx + 1}. {text}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
            {isLocked && (
              <span
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 800,
                  padding: "0.15rem 0.5rem",
                  borderRadius: "6px",
                  background: "var(--comic-paper)",
                  border: "1.5px solid var(--comic-ink)",
                }}
              >
                {workedSet.has(idx) ? "Worked hint" : "Watson's example"} (Locked)
              </span>
            )}
            {mode === "review" && (
              <span className={`pill-badge ${assignedBin === item.answer ? "pill-badge--emerald" : "pill-badge--crimson"}`}>
                {assignedBin === item.answer ? `Matched (${expectedLabel})` : `Correct: ${expectedLabel}`}
              </span>
            )}
          </div>
        </div>
      );
    }

    return (
      <div
        key={item.textKey}
        data-testid={`classify-card-${idx}`}
        className={`draggable-card${isSelected ? " draggable-card--selected" : ""}${isWrong ? " draggable-card--wrong" : ""}${isHintTarget ? " hint-target-highlight" : ""}`}
      >
        <button
          type="button"
          className="draggable-card__handle"
          aria-pressed={isSelected}
          onPointerDown={(e) => startPointerDrag(String(idx), text, e)}
          onClick={(e) => {
            e.stopPropagation();
            handleItemClick(String(idx), text);
          }}
        >
          <span>
            {idx + 1}. {text}
          </span>
          {(isWrong || isSelected) && (
            <span style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
              {isWrong && (
                <span
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 800,
                    color: "#FFFFFF",
                    background: "var(--comic-crimson)",
                    borderRadius: "6px",
                    padding: "0.1rem 0.45rem",
                  }}
                >
                  Check source!
                </span>
              )}
              {isSelected && (
                <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
                  Selected — tap a bin
                </span>
              )}
            </span>
          )}
        </button>
        <button
          type="button"
          className="control-btn"
          style={{ minHeight: "44px", minWidth: "44px", padding: "0 0.55rem", fontSize: "0.75rem", flexShrink: 0 }}
          aria-label={`Speak sentence ${idx + 1}`}
          onClick={(e) => {
            e.stopPropagation();
            speak(text);
          }}
        >
          Read
        </button>
      </div>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }} data-testid="classify-play-board">
      {validationMsg && (
        <div
          role="status"
          className="comic-panel-sm"
          style={{ padding: "0.75rem", background: "var(--comic-amber-soft)", fontWeight: 700 }}
        >
          {validationMsg}
        </div>
      )}

      {/* Unsorted Tray */}
      <div className="comic-panel-sm" style={{ padding: "0.75rem" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.5rem",
            marginBottom: "0.5rem",
          }}
        >
          <h3 style={{ fontSize: "0.82rem", fontWeight: 800, color: "var(--comic-muted)" }}>
            Unsorted cards ({unsortedIndices.length} left)
          </h3>
          {selectedId !== null && (
            <button
              type="button"
              className="control-btn"
              style={{ minHeight: "44px", fontSize: "0.75rem" }}
              onClick={() => handleZoneClick("unsorted", "Unsorted tray")}
            >
              Move back here
            </button>
          )}
        </div>
        <div
          data-drop-zone="unsorted"
          data-testid="bin-unsorted"
          className={`unsorted-tray${activeDropZone === "unsorted" ? " drop-zone--active" : ""}`}
          onClick={() => handleZoneClick("unsorted", "Unsorted tray")}
        >
          {unsortedIndices.length === 0 ? (
            <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--comic-muted)" }}>
              {mode === "review" ? "All cards sorted (review mode)." : "All cards sorted! Tap Check answers below."}
            </span>
          ) : (
            unsortedIndices.map((idx) => (
              <div key={idx} style={{ flex: "1 1 250px", maxWidth: "340px" }}>
                {renderCard(idx)}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Classification Bins */}
      <div className="bins-grid">
        {config.bins.map((bin) => {
          const label = resolveText(bin.labelKey);
          const theme = BIN_THEMES[bin.id] ?? { bg: "var(--comic-tint)", ink: "var(--comic-ink)", sub: "" };
          const placedIndices = config.items
            .map((_, idx) => idx)
            .filter((idx) => assignments[idx] === bin.id);

          return (
            <div
              key={bin.id}
              data-drop-zone={bin.id}
              data-testid={`bin-${bin.id}`}
              className={`comic-panel drop-zone${activeDropZone === bin.id ? " drop-zone--active" : ""}`}
              style={{ background: theme.bg }}
              onClick={() => handleZoneClick(bin.id, label)}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingBottom: "0.45rem",
                  marginBottom: "0.35rem",
                  borderBottom: "2px solid var(--comic-ink)",
                }}
              >
                <button
                  type="button"
                  data-testid={`place-bin-${bin.id}`}
                  aria-label={`Place selected card in ${label}`}
                  disabled={mode === "review"}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (mode === "review") return;
                    handleZoneClick(bin.id, label);
                  }}
                  style={{
                    minHeight: "44px",
                    border: 0,
                    background: "transparent",
                    color: theme.ink,
                    fontWeight: 800,
                    fontSize: "0.95rem",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.45rem",
                    cursor: mode === "review" ? "default" : "pointer",
                    padding: 0,
                  }}
                >
                  <BinIcon icon={bin.icon} />
                  <span>{label}</span>
                </button>
                {theme.sub && (
                  <span style={{ fontSize: "0.72rem", fontWeight: 800, color: theme.ink }}>
                    {theme.sub}
                  </span>
                )}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", flex: 1 }}>
                {placedIndices.map((idx) => renderCard(idx))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating GPU-accelerated Drag Ghost */}
      {dragState && (
        <div
          aria-hidden="true"
          className="drag-ghost"
          style={{
            transform: `translate3d(${dragState.x + 10}px, ${dragState.y + 10}px, 0)`,
          }}
        >
          {dragState.label}
        </div>
      )}

      {/* Action Footer */}
      {mode !== "review" && (
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.75rem" }}>
          <button type="button" className="comic-btn comic-btn--ghost" onClick={handleResetUnsorted}>
            Reset unsorted
          </button>
          <button type="button" data-testid="classify-submit-btn" className="comic-btn comic-btn--primary" onClick={handleSubmit}>
            Check answers
          </button>
        </div>
      )}
    </div>
  );
};
