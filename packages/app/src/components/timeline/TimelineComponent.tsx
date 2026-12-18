import React, { useEffect, useMemo, useRef, useState } from "react";
import { CompiledTimelineConfigSchema, type CompiledTimelineConfig } from "@dc/core";
import { evaluateTimeline } from "@dc/engine";
import { usePickOrDrag } from "../../host/usePickOrDrag.js";
import type { ComponentHostProps } from "../../host/types.js";
import { DemoPointer } from "../shared/DemoPointer.js";

function parseTimelineDraft(
  config: CompiledTimelineConfig,
  initialDraft: unknown,
  workedIndices: readonly number[]
): Record<string, number> {
  const workedSet = new Set(workedIndices);
  const raw = (initialDraft as { placements?: Record<string, number> } | undefined)?.placements ?? {};
  const next: Record<string, number> = {};
  const occupiedSlots = new Set<number>();

  // Reserve locked / worked-hint anchor slots first so unlocked collisions never shadow an event
  config.events.forEach((ev, idx) => {
    if (ev.locked || workedSet.has(idx)) {
      next[ev.id] = ev.position;
      occupiedSlots.add(ev.position);
    }
  });
  config.events.forEach((ev, idx) => {
    if (ev.locked || workedSet.has(idx)) return;
    const cand = raw[ev.id];
    if (
      typeof cand === "number" &&
      Number.isInteger(cand) &&
      cand >= 0 &&
      cand < config.events.length &&
      !occupiedSlots.has(cand)
    ) {
      next[ev.id] = cand;
      occupiedSlots.add(cand);
    }
  });
  return next;
}

export const TimelineComponent: React.FC<ComponentHostProps<CompiledTimelineConfig>> = ({
  config: rawConfig,
  mode,
  demoItemIndex = 0,
  hidePrompt,
  hintLevel,
  initialDraft,
  context,
  resolveText,
  speak,
  onDraftChange,
  onSubmit,
}) => {
  const config = useMemo(() => CompiledTimelineConfigSchema.parse(rawConfig), [rawConfig]);
  const workedIndices = context?.workedIndices ?? [];
  const wrongIndices = context?.wrongIndices ?? [];
  const workedSet = useMemo(() => new Set(workedIndices), [workedIndices]);
  const wrongSet = useMemo(() => new Set(wrongIndices), [wrongIndices]);

  const [placements, setPlacements] = useState<Record<string, number>>(() =>
    parseTimelineDraft(config, initialDraft, workedIndices)
  );
  const placementsRef = useRef(placements);
  placementsRef.current = placements;
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [mountTime] = useState<number>(() => Date.now());

  useEffect(() => {
    const synced = parseTimelineDraft(config, initialDraft, workedIndices);
    placementsRef.current = synced;
    setPlacements(synced);
  }, [config, initialDraft, workedIndices]);

  const placeEventInSlot = (eventId: string, targetSlot: number) => {
    const evIdx = config.events.findIndex((e) => e.id === eventId);
    const ev = config.events[evIdx];
    if (mode === "review" || !ev || ev.locked || workedSet.has(evIdx)) return;

    // Never overwrite a locked anchor occupying the target slot
    const occupantIdx = config.events.findIndex((e) => e.id !== eventId && placementsRef.current[e.id] === targetSlot);
    const occupant = occupantIdx >= 0 ? config.events[occupantIdx] : undefined;
    if (occupant && (occupant.locked || workedSet.has(occupantIdx))) {
      setValidationMsg(`Slot ${targetSlot + 1} already holds a locked clue event.`);
      return;
    }

    setValidationMsg(null);
    const next: Record<string, number> = { ...placementsRef.current };
    const previousSlot = next[eventId];
    if (occupant) {
      if (previousSlot !== undefined) {
        next[occupant.id] = previousSlot;
      } else {
        delete next[occupant.id];
      }
    }
    next[eventId] = targetSlot;
    placementsRef.current = next;
    setPlacements(next);
    onDraftChange({ placements: next });
  };

  const removeEvent = (eventId: string) => {
    const evIdx = config.events.findIndex((e) => e.id === eventId);
    const ev = config.events[evIdx];
    if (mode === "review" || !ev || ev.locked || workedSet.has(evIdx)) return;
    const next = { ...placementsRef.current };
    delete next[eventId];
    placementsRef.current = next;
    setPlacements(next);
    onDraftChange({ placements: next });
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
      if (zoneId === "unplaced") {
        removeEvent(itemId);
        return;
      }
      const slot = Number(zoneId);
      if (Number.isInteger(slot)) placeEventInSlot(itemId, slot);
    },
    ...(context?.announce ? { announce: context.announce } : {}),
  });

  useEffect(() => {
    if (!selectedId) return;
    const idx = config.events.findIndex((e) => e.id === selectedId);
    const ev = config.events[idx];
    if (ev?.locked || workedSet.has(idx)) clearSelection();
  }, [clearSelection, config.events, selectedId, workedSet]);

  if (mode === "demo") {
    const demoEv = config.events[demoItemIndex] ?? config.events[0]!;
    const slotLabel = config.slotKeys?.[demoEv.position]
      ? resolveText(config.slotKeys[demoEv.position]!)
      : `Step ${demoEv.position + 1}`;
    return (
      <div className="comic-panel-sm" style={{ padding: "1rem", background: "var(--comic-sky)" }} data-testid="timeline-demo-board">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
            Watson&apos;s worked example (anchor event)
          </div>
          <DemoPointer label="Anchored here" />
        </div>
        <div className="comic-panel-sm" style={{ padding: "0.7rem", fontWeight: 700 }}>
          &ldquo;{resolveText(demoEv.textKey)}&rdquo; belongs at <strong>{slotLabel}</strong>.
        </div>
        <div style={{ marginTop: "0.9rem", display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            className="comic-btn comic-btn--primary"
            onClick={() => onSubmit({ status: "correct", traps: [], answer: { demoItemIndex }, attempts: 1, hintsUsed: 0, durationMs: 0 })}
          >
            Got it — my turn
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = () => {
    const res = evaluateTimeline(config, placements, workedIndices);
    if (!res.complete) {
      const msg = `Place all ${res.unplacedCount} remaining event(s) onto timeline slots.`;
      setValidationMsg(msg);
      speak(msg);
      return;
    }
    onSubmit({
      status: res.status,
      traps: res.traps,
      answer: { placements },
      attempts: (context?.attempts ?? 0) + 1,
      hintsUsed: 0,
      durationMs: Math.max(0, Date.now() - mountTime),
    });
  };

  const hintTargetIdx =
    hintLevel >= 1 && hintLevel < 3
      ? wrongIndices[0] ??
        config.events.findIndex((e, i) => !e.locked && !workedSet.has(i) && placements[e.id] === undefined)
      : -1;

  const renderEventCard = (evIdx: number, inSlot: boolean) => {
    const ev = config.events[evIdx]!;
    const text = resolveText(ev.textKey);
    const isLocked = Boolean(ev.locked || workedSet.has(evIdx));
    const isReadOnly = isLocked || mode === "review";
    const isWrong = wrongSet.has(evIdx);
    const isSelected = selectedId === ev.id;
    const isHintTarget = hintTargetIdx === evIdx && !isReadOnly;
    const expectedSlotLabel = config.slotKeys?.[ev.position]
      ? resolveText(config.slotKeys[ev.position]!)
      : `Slot ${ev.position + 1}`;
    const matchedReview = placements[ev.id] === ev.position;

    return (
      <div
        key={ev.id}
        data-testid={`timeline-event-${ev.id}`}
        className={`draggable-card ${isSelected ? "draggable-card--selected" : ""} ${isWrong ? "draggable-card--wrong" : ""} ${isLocked ? "draggable-card--locked" : ""} ${isHintTarget ? "hint-target-highlight" : ""}`}
      >
        <button
          type="button"
          className="draggable-card__handle"
          disabled={isReadOnly}
          aria-pressed={isSelected}
          aria-label={isReadOnly ? `${text} (read only)` : `${text}. Tap to select, or drag to a timeline slot.`}
          onPointerDown={!isReadOnly ? (e) => startPointerDrag(ev.id, text, e) : undefined}
          onClick={!isReadOnly ? () => handleItemClick(ev.id, text) : undefined}
        >
          <span>{text}</span>
          {isLocked && <span className="pill-badge pill-badge--amber">{ev.locked ? "Anchor" : "Worked hint"}</span>}
          {isWrong && <span className="pill-badge pill-badge--crimson">Wrong time order</span>}
          {mode === "review" && (
            <span className={`pill-badge ${matchedReview ? "pill-badge--emerald" : "pill-badge--crimson"}`}>
              {matchedReview ? "Matched" : `Correct: ${expectedSlotLabel}`}
            </span>
          )}
        </button>
        <div style={{ display: "flex", gap: "0.3rem", flexShrink: 0 }}>
          {inSlot && !isReadOnly && (
            <button type="button" className="control-btn" onClick={() => removeEvent(ev.id)}>
              Remove
            </button>
          )}
          <button type="button" className="control-btn" aria-label={`Read aloud: ${text}`} onClick={() => speak(text)}>
            Read
          </button>
        </div>
      </div>
    );
  };

  const unplaced = config.events
    .map((ev, idx) => ({ ev, idx }))
    .filter(({ ev }) => placements[ev.id] === undefined);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }} data-testid="timeline-board">
      {!hidePrompt && config.promptKey && <h3 style={{ margin: 0, fontWeight: 800, fontSize: "1.02rem" }}>{resolveText(config.promptKey)}</h3>}

      {config.window && (
        <div className="comic-panel-sm timeline-window-banner" data-testid="timeline-window-banner">
          <span>
            <strong>Critical Window:</strong> {resolveText(config.window.labelKey)} (Slots {config.window.startIndex + 1}–{config.window.endIndex + 1})
          </span>
        </div>
      )}

      {validationMsg && (
        <div role="status" className="comic-panel-sm" style={{ padding: "0.7rem", background: "var(--comic-amber-soft)", fontWeight: 700 }}>
          {validationMsg}
        </div>
      )}

      <div
        className="unsorted-tray"
        data-drop-zone="unplaced"
        data-testid="timeline-unplaced-tray"
        onClick={(e) => {
          if (selectedId !== null && e.target === e.currentTarget) {
            removeEvent(selectedId);
            clearSelection();
          }
        }}
      >
        {unplaced.length === 0 ? (
          <span style={{ fontWeight: 700, color: "var(--comic-muted)", fontSize: "0.85rem" }}>All events placed on the timeline.</span>
        ) : (
          unplaced.map(({ idx }) => renderEventCard(idx, false))
        )}
      </div>

      <div className="timeline-rail">
        {config.events.map((_, slotIdx) => {
          const slotLabel = config.slotKeys?.[slotIdx] ? resolveText(config.slotKeys[slotIdx]!) : `Order ${slotIdx + 1}`;
          const inWindow =
            config.window !== undefined &&
            slotIdx >= config.window.startIndex &&
            slotIdx <= config.window.endIndex;
          const occupantIndices = config.events
            .map((ev, evIdx) => (placements[ev.id] === slotIdx ? evIdx : -1))
            .filter((evIdx) => evIdx >= 0);
          const isOver = activeDropZone === String(slotIdx);

          return (
            <div
              key={slotIdx}
              data-drop-zone={String(slotIdx)}
              data-testid={`timeline-slot-${slotIdx}`}
              className={`comic-panel-sm drop-zone timeline-slot ${inWindow ? "timeline-slot--window" : ""} ${isOver ? "drop-zone--active" : ""}`}
              onClick={(e) => {
                if (selectedId !== null && e.target === e.currentTarget) handleZoneClick(String(slotIdx));
              }}
            >
              <button
                type="button"
                className="comic-btn"
                disabled={mode === "review"}
                style={{ width: "100%", justifyContent: "space-between", background: isOver ? "var(--comic-cobalt)" : "var(--comic-tint)", color: isOver ? "#FFFFFF" : "var(--comic-ink)", boxShadow: "none" }}
                onClick={() => handleZoneClick(String(slotIdx))}
              >
                <span>{slotLabel}</span>
                <span style={{ fontSize: "0.75rem" }}>{inWindow ? "Window" : `Slot ${slotIdx + 1}`}</span>
              </button>
              {occupantIndices.map((idx) => renderEventCard(idx, true))}
            </div>
          );
        })}
      </div>

      {dragState && (
        <div className="drag-ghost" style={{ transform: `translate3d(${dragState.x + 12}px, ${dragState.y + 12}px, 0)` }}>
          {dragState.label}
        </div>
      )}

      {mode !== "review" && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="button" data-testid="timeline-submit" className="comic-btn comic-btn--primary" onClick={handleSubmit}>
            Check Order
          </button>
        </div>
      )}
    </div>
  );
};
