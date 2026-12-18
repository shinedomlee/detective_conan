import React, { useEffect, useMemo, useRef, useState } from "react";
import { CompiledVennConfigSchema, getVennRegionIds, type CompiledVennConfig } from "@dc/core";
import { evaluateVenn } from "@dc/engine";
import { usePickOrDrag } from "../../host/usePickOrDrag.js";
import type { ComponentHostProps } from "../../host/types.js";
import { t } from "../../i18n/uiStrings.js";
import { DemoPointer } from "../shared/DemoPointer.js";

function parseVennDraft(
  config: CompiledVennConfig,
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
    next[idx] = candidate && candidate !== "unplaced" ? candidate : "unplaced";
  });
  return next;
}

function formatRegionTitle(regionId: string, labelMap: ReadonlyMap<string, string>): string {
  if (regionId === "neither") return "Outside circles (Neither)";
  return regionId
    .split("+")
    .map((id) => labelMap.get(id) ?? id)
    .join(" + ");
}

function VennDiagramGraphic({
  circles,
  labelMap,
  assignments,
}: {
  circles: CompiledVennConfig["circles"];
  labelMap: ReadonlyMap<string, string>;
  assignments: Readonly<Record<number, string>>;
}) {
  const counts = new Map<string, number>();
  for (const region of Object.values(assignments)) {
    if (region && region !== "unplaced") {
      counts.set(region, (counts.get(region) ?? 0) + 1);
    }
  }

  const c0 = circles[0]!;
  const c1 = circles[1]!;
  const c2 = circles[2];

  return (
    <svg
      viewBox="0 0 420 190"
      className="venn-diagram-svg"
      role="img"
      aria-label={`Venn diagram with ${circles.length} group circles`}
    >
      <circle cx={155} cy={98} r={66} fill="#DBEAFE" fillOpacity="0.65" stroke="#1D4ED8" strokeWidth="2.5" />
      <circle cx={265} cy={98} r={66} fill="#FEF3C7" fillOpacity="0.65" stroke="#B45309" strokeWidth="2.5" />
      {c2 && (
        <circle cx={210} cy={62} r={54} fill="#D1FAE5" fillOpacity="0.55" stroke="#047857" strokeWidth="2.5" />
      )}
      <text x="115" y="176" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1E3A8A">
        {labelMap.get(c0.id)}
      </text>
      <text x="305" y="176" textAnchor="middle" fontSize="11" fontWeight="800" fill="#92400E">
        {labelMap.get(c1.id)}
      </text>
      {c2 && (
        <text x="210" y="14" textAnchor="middle" fontSize="11" fontWeight="800" fill="#065F46">
          {labelMap.get(c2.id)}
        </text>
      )}
      <text x="210" y="106" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0F172A">
        Overlap: {counts.get([c0.id, c1.id].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join("+")) ?? 0}
      </text>
    </svg>
  );
}

export const VennComponent: React.FC<ComponentHostProps<CompiledVennConfig>> = ({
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
  const config = useMemo(() => CompiledVennConfigSchema.parse(rawConfig), [rawConfig]);
  const workedIndices = context?.workedIndices ?? [];
  const wrongIndices = context?.wrongIndices ?? [];
  const workedSet = useMemo(() => new Set(workedIndices), [workedIndices]);
  const wrongSet = useMemo(() => new Set(wrongIndices), [wrongIndices]);

  const labelMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of config.circles) {
      m.set(c.id, resolveText(c.labelKey));
    }
    return m;
  }, [config.circles, resolveText]);

  const regions = useMemo(
    () => getVennRegionIds(config.circles.map((c) => c.id)),
    [config.circles]
  );

  const [assignments, setAssignments] = useState<Record<number, string>>(() =>
    parseVennDraft(config, initialDraft, workedIndices)
  );
  const assignmentsRef = useRef(assignments);
  assignmentsRef.current = assignments;
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [mountTime] = useState<number>(() => Date.now());

  useEffect(() => {
    const synced = parseVennDraft(config, initialDraft, workedIndices);
    assignmentsRef.current = synced;
    setAssignments(synced);
  }, [config, initialDraft, workedIndices]);

  const assignItem = (idx: number, regionId: string) => {
    const item = config.items[idx];
    if (mode === "review" || !item || item.locked || workedSet.has(idx)) return;
    setValidationMsg(null);
    const next = { ...assignmentsRef.current, [idx]: regionId };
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
      if (Number.isInteger(idx)) assignItem(idx, zoneId);
    },
    ...(context?.announce ? { announce: context.announce } : {}),
  });

  useEffect(() => {
    if (selectedId === null) return;
    const idx = Number(selectedId);
    const item = config.items[idx];
    if (item?.locked || workedSet.has(idx)) clearSelection();
  }, [clearSelection, config.items, selectedId, workedSet]);

  if (mode === "demo") {
    const demoItem = config.items[demoItemIndex] ?? config.items[0];
    const demoText = demoItem ? resolveText(demoItem.textKey) : "";
    const targetRegion = demoItem ? formatRegionTitle(demoItem.answer, labelMap) : "";
    return (
      <div className="comic-panel-sm" style={{ padding: "1rem", background: "var(--comic-sky)" }} data-testid="venn-demo-board">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
            Watson&apos;s worked example (item {demoItemIndex + 1})
          </div>
          <DemoPointer label="Placed here" />
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.75rem" }}>
          <div className="comic-panel-sm" style={{ padding: "0.65rem 0.9rem", fontWeight: 700, flex: "1 1 220px" }}>
            &ldquo;{demoText}&rdquo;
          </div>
          <span className="demo-hand-anim" style={{ padding: "0.35rem 0.85rem", borderRadius: "999px", border: "2px solid var(--comic-ink)", background: "var(--comic-amber)", fontWeight: 800, fontSize: "0.78rem" }}>
            Places into → {targetRegion}
          </span>
        </div>
        <div style={{ marginTop: "0.9rem", display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            className="comic-btn comic-btn--primary"
            onClick={() =>
              onSubmit({ status: "correct", traps: [], answer: { demoItemIndex }, attempts: 1, hintsUsed: 0, durationMs: 0 })
            }
          >
            Got it — my turn
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = () => {
    const res = evaluateVenn(config, assignments, workedIndices);
    if (!res.complete) {
      const msg = `Place all ${res.unplacedCount} remaining item(s) into a circle or 'Outside both'.`;
      setValidationMsg(msg);
      speak(msg);
      return;
    }
    onSubmit({
      status: res.status,
      traps: res.traps,
      answer: { assignments },
      attempts: (context?.attempts ?? 0) + 1,
      hintsUsed: 0,
      durationMs: Math.max(0, Date.now() - mountTime),
    });
  };

  const hintTargetIdx =
    hintLevel >= 1 && hintLevel < 3
      ? config.items.findIndex((_, i) => !config.items[i]!.locked && !workedSet.has(i) && wrongSet.has(i))
      : -1;
  const fallbackHintIdx =
    hintLevel >= 1 && hintLevel < 3 && hintTargetIdx === -1
      ? config.items.findIndex((it, i) => !it.locked && !workedSet.has(i) && (!assignments[i] || assignments[i] === "unplaced"))
      : hintTargetIdx;

  const renderCard = (idx: number) => {
    const item = config.items[idx]!;
    const text = resolveText(item.textKey);
    const isLocked = Boolean(item.locked || workedSet.has(idx));
    const isReadOnly = isLocked || mode === "review";
    const isWrong = wrongSet.has(idx);
    const isSelected = selectedId === String(idx);
    const isHintTarget = fallbackHintIdx === idx && !isReadOnly;
    const currentRegion = assignments[idx];
    const placed = currentRegion && currentRegion !== "unplaced";
    const matchedReview = currentRegion === item.answer;

    return (
      <div
        key={idx}
        data-testid={`venn-item-${idx}`}
        className={`draggable-card ${isSelected ? "draggable-card--selected" : ""} ${isWrong ? "draggable-card--wrong" : ""} ${isLocked ? "draggable-card--locked" : ""} ${isHintTarget ? "hint-target-highlight" : ""}`}
      >
        <button
          type="button"
          className="draggable-card__handle"
          disabled={isReadOnly}
          aria-pressed={isSelected}
          aria-label={isReadOnly ? `${text} (read only)` : `${text}. Tap to select, or drag to a Venn region.`}
          onPointerDown={!isReadOnly ? (e) => startPointerDrag(String(idx), text, e) : undefined}
          onClick={!isReadOnly ? () => handleItemClick(String(idx), text) : undefined}
        >
          <span>{text}</span>
          {isLocked && <span className="pill-badge pill-badge--amber">{item.locked ? t("common.demoLocked") : t("common.workedHint")}</span>}
          {isWrong && <span className="pill-badge pill-badge--crimson">{t("common.checkClues")}</span>}
          {mode === "review" && (
            <span className={`pill-badge ${matchedReview ? "pill-badge--emerald" : "pill-badge--crimson"}`}>
              {matchedReview ? t("common.matched") : `${t("common.correctLabel")}: ${formatRegionTitle(item.answer, labelMap)}`}
            </span>
          )}
        </button>
        <div style={{ display: "flex", gap: "0.3rem", flexShrink: 0 }}>
          {placed && !isReadOnly && (
            <button
              type="button"
              className="control-btn"
              style={{ fontSize: "0.75rem" }}
              onClick={() => assignItem(idx, "unplaced")}
            >
              {t("common.return")}
            </button>
          )}
          <button
            type="button"
            className="control-btn"
            style={{ fontSize: "0.75rem" }}
            aria-label={`Read aloud: ${text}`}
            onClick={() => speak(text)}
          >
            {t("common.read")}
          </button>
        </div>
      </div>
    );
  };

  const unplaced = config.items.map((_, i) => i).filter((i) => !assignments[i] || assignments[i] === "unplaced");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }} data-testid="venn-board">
      {!hidePrompt && config.promptKey && <h3 style={{ margin: 0, fontWeight: 800, fontSize: "1.02rem" }}>{resolveText(config.promptKey)}</h3>}

      <VennDiagramGraphic circles={config.circles} labelMap={labelMap} assignments={assignments} />

      {validationMsg && (
        <div role="status" className="comic-panel-sm" style={{ padding: "0.7rem", background: "var(--comic-amber-soft)", fontWeight: 700 }}>
          {validationMsg}
        </div>
      )}

      <div>
        <div className="field-kicker">
          {mode === "review"
            ? t("venn.reviewKicker")
            : selectedId !== null
              ? t("venn.tapRegionKicker")
              : t("venn.dragOrTapKicker")}
        </div>
        <div
          className="unsorted-tray"
          data-drop-zone="unplaced"
          data-testid="venn-unsorted-tray"
          onClick={(e) => {
            if (mode !== "review" && selectedId !== null && e.target === e.currentTarget) handleZoneClick("unplaced");
          }}
        >
          {unplaced.length === 0 ? (
            <span style={{ fontWeight: 700, color: "var(--comic-muted)", fontSize: "0.85rem" }}>{t("venn.allPlaced")}</span>
          ) : (
            unplaced.map(renderCard)
          )}
        </div>
      </div>

      <div className="venn-regions-grid">
        {regions.map((regionId) => {
          const isOver = activeDropZone === regionId;
          const regionIndices = config.items.map((_, i) => i).filter((i) => assignments[i] === regionId);
          return (
            <div
              key={regionId}
              data-drop-zone={regionId}
              data-testid={`venn-zone-${regionId}`}
              className={`comic-panel-sm drop-zone venn-zone ${isOver ? "drop-zone--active" : ""}`}
              onClick={(e) => {
                if (selectedId !== null && e.target === e.currentTarget) handleZoneClick(regionId);
              }}
            >
              <button
                type="button"
                className="comic-btn"
                disabled={mode === "review"}
                style={{ width: "100%", justifyContent: "space-between", background: isOver ? "var(--comic-cobalt)" : "var(--comic-tint)", color: isOver ? "#FFFFFF" : "var(--comic-ink)", boxShadow: "none" }}
                onClick={() => handleZoneClick(regionId)}
              >
                <span>{formatRegionTitle(regionId, labelMap)}</span>
                <span style={{ fontSize: "0.78rem" }}>{selectedId !== null ? t("common.placeHere") : `${regionIndices.length}`}</span>
              </button>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                {regionIndices.map(renderCard)}
              </div>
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
          <button type="button" data-testid="venn-submit" className="comic-btn comic-btn--primary" onClick={handleSubmit}>
            Check Answer
          </button>
        </div>
      )}
    </div>
  );
};
