import React, { useEffect, useMemo, useRef, useState } from "react";
import { CompiledSegmentConfigSchema, type CompiledSegmentConfig } from "@dc/core";
import { evaluateSegment } from "@dc/engine";
import type { ComponentHostProps } from "../../host/types.js";
import { DemoPointer } from "../shared/DemoPointer.js";

function parseSegmentDraft(
  config: CompiledSegmentConfig,
  initialDraft: unknown,
  workedIndices: readonly number[]
): Record<number, number> {
  const workedSet = new Set(workedIndices);
  const raw = (initialDraft as { splits?: Record<string | number, number> } | undefined)?.splits ?? {};
  const next: Record<number, number> = {};
  config.items.forEach((item, idx) => {
    if (item.locked || workedSet.has(idx)) {
      next[idx] = item.splitAfter;
      return;
    }
    const cand = raw[idx] ?? raw[String(idx)];
    if (typeof cand === "number" && Number.isInteger(cand)) {
      next[idx] = cand;
    }
  });
  return next;
}

export const SegmentComponent: React.FC<ComponentHostProps<CompiledSegmentConfig>> = ({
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
  const config = useMemo(() => CompiledSegmentConfigSchema.parse(rawConfig), [rawConfig]);
  const workedIndices = context?.workedIndices ?? [];
  const wrongIndices = context?.wrongIndices ?? [];
  const workedSet = useMemo(() => new Set(workedIndices), [workedIndices]);
  const wrongSet = useMemo(() => new Set(wrongIndices), [wrongIndices]);

  const [splits, setSplits] = useState<Record<number, number>>(() =>
    parseSegmentDraft(config, initialDraft, workedIndices)
  );
  const splitsRef = useRef(splits);
  splitsRef.current = splits;
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [mountTime] = useState<number>(() => Date.now());

  useEffect(() => {
    const synced = parseSegmentDraft(config, initialDraft, workedIndices);
    splitsRef.current = synced;
    setSplits(synced);
  }, [config, initialDraft, workedIndices]);

  const chooseSplit = (itemIdx: number, boundaryIdx: number) => {
    const item = config.items[itemIdx];
    if (mode === "review" || !item || item.locked || workedSet.has(itemIdx)) return;
    setValidationMsg(null);
    const next = { ...splitsRef.current, [itemIdx]: boundaryIdx };
    splitsRef.current = next;
    setSplits(next);
    onDraftChange({ splits: next });
  };

  if (mode === "demo") {
    const demoItem = config.items[demoItemIndex] ?? config.items[0];
    const leftText = demoItem
      ? demoItem.tokenKeys.slice(0, demoItem.splitAfter + 1).map(resolveText).join(" ")
      : "";
    const rightText = demoItem
      ? demoItem.tokenKeys.slice(demoItem.splitAfter + 1).map(resolveText).join(" ")
      : "";
    return (
      <div className="comic-panel-sm" style={{ padding: "1rem", background: "var(--comic-sky)" }} data-testid="segment-demo-board">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
            Watson&apos;s worked example (sentence {demoItemIndex + 1})
          </div>
          <DemoPointer label="Split here" />
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
          <span className="pill-badge pill-badge--emerald">{demoItem?.leftLabelKey ? resolveText(demoItem.leftLabelKey) : "Left part"}: &ldquo;{leftText}&rdquo;</span>
          <span aria-hidden="true" style={{ fontWeight: 900 }}>|</span>
          <span className="pill-badge pill-badge--amber">{demoItem?.rightLabelKey ? resolveText(demoItem.rightLabelKey) : "Right part"}: &ldquo;{rightText}&rdquo;</span>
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
    const res = evaluateSegment(config, splits, workedIndices);
    if (!res.complete) {
      const msg = `Pick the split point for all ${res.unplacedCount} remaining sentence(s).`;
      setValidationMsg(msg);
      speak(msg);
      return;
    }
    onSubmit({
      status: res.status,
      traps: res.traps,
      answer: { splits },
      attempts: (context?.attempts ?? 0) + 1,
      hintsUsed: 0,
      durationMs: Math.max(0, Date.now() - mountTime),
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }} data-testid="segment-board">
      {!hidePrompt && config.promptKey && <h3 style={{ margin: 0, fontWeight: 800, fontSize: "1.02rem" }}>{resolveText(config.promptKey)}</h3>}

      {validationMsg && (
        <div role="status" className="comic-panel-sm" style={{ padding: "0.7rem", background: "var(--comic-amber-soft)", fontWeight: 700 }}>
          {validationMsg}
        </div>
      )}

      {config.items.map((item, itemIdx) => {
        const isLocked = Boolean(item.locked || workedSet.has(itemIdx));
        const isWrong = wrongSet.has(itemIdx);
        const chosenSplit = splits[itemIdx];
        const hintFocus =
          hintLevel >= 1 &&
          hintLevel < 3 &&
          !isLocked &&
          mode !== "review" &&
          (wrongIndices.length > 0
            ? wrongIndices[0] === itemIdx
            : config.items.findIndex((it, i) => !it.locked && !workedSet.has(i) && splits[i] === undefined) === itemIdx);
        const tokens = item.tokenKeys.map(resolveText);
        const leftLabel = item.leftLabelKey ? resolveText(item.leftLabelKey) : "Part A";
        const rightLabel = item.rightLabelKey ? resolveText(item.rightLabelKey) : "Part B";

        return (
          <div
            key={itemIdx}
            data-testid={`segment-item-${itemIdx}`}
            className={`comic-panel-sm segment-row ${isWrong ? "draggable-card--wrong" : ""} ${isLocked ? "draggable-card--locked" : ""} ${hintFocus ? "hint-target-highlight" : ""}`}
            style={{ padding: "0.85rem", display: "flex", flexDirection: "column", gap: "0.55rem" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
              <span style={{ fontSize: "0.78rem", fontWeight: 800, color: "var(--comic-muted)" }}>
                Sentence {itemIdx + 1} · Tap | where {leftLabel} ends and {rightLabel} begins
              </span>
              <button
                type="button"
                className="control-btn"
                aria-label={`Read aloud: ${tokens.join(" ")}`}
                onClick={() => speak(tokens.join(" "))}
              >
                Read
              </button>
            </div>

            <div className="segment-tokens">
              {tokens.map((tok, tokIdx) => {
                const onLeft = chosenSplit !== undefined && tokIdx <= chosenSplit;
                const onRight = chosenSplit !== undefined && tokIdx > chosenSplit;
                return (
                  <React.Fragment key={tokIdx}>
                    <span
                      className={`segment-token ${onLeft ? "segment-token--left" : onRight ? "segment-token--right" : ""}`}
                    >
                      {tok}
                    </span>
                    {tokIdx < tokens.length - 1 && (
                      <button
                        type="button"
                        disabled={isLocked || mode === "review"}
                        aria-pressed={chosenSplit === tokIdx}
                        data-testid={`segment-split-${itemIdx}-${tokIdx}`}
                        aria-label={`Split sentence ${itemIdx + 1} after "${tok}"`}
                        className={`segment-divider-btn ${chosenSplit === tokIdx ? "segment-divider-btn--active" : ""}`}
                        onClick={() => chooseSplit(itemIdx, tokIdx)}
                      >
                        {chosenSplit === tokIdx ? "✂ Split" : "|"}
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", alignItems: "center" }}>
              {chosenSplit !== undefined && (
                <>
                  <span className="pill-badge pill-badge--emerald">{leftLabel}: {tokens.slice(0, chosenSplit + 1).join(" ")}</span>
                  <span className="pill-badge pill-badge--amber">{rightLabel}: {tokens.slice(chosenSplit + 1).join(" ")}</span>
                </>
              )}
              {isLocked && <span className="pill-badge pill-badge--amber">{item.locked ? "Demo locked" : "Worked hint"}</span>}
              {isWrong && <span className="pill-badge pill-badge--crimson">Try another split</span>}
              {mode === "review" && (
                <span className={`pill-badge ${chosenSplit === item.splitAfter ? "pill-badge--emerald" : "pill-badge--crimson"}`}>
                  {chosenSplit === item.splitAfter
                    ? "Matched"
                    : `Correct split: ${tokens.slice(0, item.splitAfter + 1).join(" ")} | ${tokens.slice(item.splitAfter + 1).join(" ")}`}
                </span>
              )}
            </div>
          </div>
        );
      })}

      {mode !== "review" && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="button" data-testid="segment-submit" className="comic-btn comic-btn--primary" onClick={handleSubmit}>
            Check Answer
          </button>
        </div>
      )}
    </div>
  );
};
