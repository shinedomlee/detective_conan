import React, { useEffect, useMemo, useState } from "react";
import { CompiledMeterConfigSchema, type CompiledMeterConfig } from "@dc/core";
import { evaluateMeter } from "@dc/engine";
import type { ComponentHostProps } from "../../host/types.js";
import { DemoPointer } from "../shared/DemoPointer.js";

function parseMeterDraft(
  config: CompiledMeterConfig,
  initialDraft: unknown,
  workedIndices: readonly number[]
): Record<number, string> {
  const workedSet = new Set(workedIndices);
  const raw = (initialDraft as { ratings?: Record<number, string> } | undefined)?.ratings ?? {};
  const next: Record<number, string> = {};
  config.items.forEach((item, idx) => {
    if (item.locked || workedSet.has(idx)) {
      next[idx] = item.answer;
    } else if (raw[idx] !== undefined) {
      next[idx] = raw[idx];
    }
  });
  return next;
}

export const MeterComponent: React.FC<ComponentHostProps<CompiledMeterConfig>> = ({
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
  const config = useMemo(() => CompiledMeterConfigSchema.parse(rawConfig), [rawConfig]);
  const workedIndices = context?.workedIndices ?? [];
  const workedSet = useMemo(() => new Set(workedIndices), [workedIndices]);
  const wrongIndices = context?.wrongIndices ?? [];
  const wrongSet = useMemo(() => new Set(wrongIndices), [wrongIndices]);

  const [ratings, setRatings] = useState<Record<number, string>>(() =>
    parseMeterDraft(config, initialDraft, workedIndices)
  );
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [mountTime] = useState<number>(() => Date.now());

  useEffect(() => {
    setRatings(parseMeterDraft(config, initialDraft, workedIndices));
  }, [config, initialDraft, workedIndices]);

  const stopLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of config.stops) map.set(s.id, resolveText(s.labelKey));
    return (id: string) => map.get(id) ?? id;
  }, [config.stops, resolveText]);

  if (mode === "demo") {
    const demoItem = config.items[demoItemIndex] ?? config.items[0]!;
    return (
      <div
        className="comic-panel-sm"
        style={{ padding: "1rem", background: "var(--comic-sky)" }}
        data-testid="meter-demo-board"
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
            Watson&apos;s worked example (Probability &amp; Weight Meter)
          </div>
          <DemoPointer label="Rated for you" />
        </div>
        <div className="comic-panel-sm" style={{ padding: "0.75rem", fontWeight: 700 }}>
          &ldquo;{resolveText(demoItem.textKey)}&rdquo; -&gt;{" "}
          <strong>{stopLabelById(demoItem.answer)}</strong>
        </div>
        <div style={{ marginTop: "0.9rem", display: "flex", justifyContent: "flex-end" }}>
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

  const pickStop = (itemIdx: number, stopId: string) => {
    if (mode === "review" || config.items[itemIdx]?.locked || workedSet.has(itemIdx)) return;
    setValidationMsg(null);
    setRatings((prev) => {
      const next = { ...prev, [itemIdx]: stopId };
      onDraftChange({ ratings: next });
      return next;
    });
  };

  const handleSubmit = () => {
    const res = evaluateMeter(config, ratings, workedIndices);
    if (!res.complete) {
      const msg = `Rate all ${res.unplacedCount} remaining claim(s) on the scale first.`;
      setValidationMsg(msg);
      speak(msg);
      return;
    }
    onSubmit({
      status: res.status,
      traps: res.traps,
      answer: { ratings },
      attempts: (context?.attempts ?? 0) + 1,
      hintsUsed: 0,
      durationMs: Math.max(0, Date.now() - mountTime),
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }} data-testid="meter-board">
      {!hidePrompt && (
        <h3 style={{ margin: 0, fontWeight: 800, fontSize: "1.02rem" }}>
          {config.promptKey ? resolveText(config.promptKey) : "Rate each statement on the meter."}
        </h3>
      )}

      {validationMsg && (
        <div
          role="status"
          className="comic-panel-sm"
          style={{ padding: "0.7rem", background: "var(--comic-amber-soft)", fontWeight: 700 }}
        >
          {validationMsg}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        {config.items.map((item, idx) => {
          const text = resolveText(item.textKey);
          const locked = Boolean(item.locked || workedSet.has(idx));
          const currentStopId = ratings[idx];
          const isWrong = wrongSet.has(idx);
          const hintFocus =
            hintLevel >= 1 &&
            hintLevel < 3 &&
            !locked &&
            mode !== "review" &&
            (wrongIndices[0] ?? config.items.findIndex((it, i) => !it.locked && !workedSet.has(i) && ratings[i] === undefined)) === idx;
          const acceptedSet = new Set([item.answer, ...(item.acceptedStops ?? [])]);
          const matchedInReview = currentStopId !== undefined && acceptedSet.has(currentStopId);

          return (
            <div
              key={`${item.textKey}-${idx}`}
              data-testid={`meter-item-${idx}`}
              className={`comic-panel-sm meter-item ${locked ? "draggable-card--locked" : ""} ${isWrong ? "draggable-card--wrong" : ""} ${hintFocus ? "hint-target-highlight" : ""}`}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
                <p style={{ margin: 0, fontWeight: 700 }}>{text}</p>
                <button
                  type="button"
                  className="control-btn"
                  aria-label={`Read aloud: ${text}`}
                  onClick={() => speak(text)}
                >
                  Read
                </button>
              </div>

              <div
                className="meter-stops"
                role="radiogroup"
                aria-label={`Scale for ${text}`}
              >
                {config.stops.map((stop) => {
                  const selected = currentStopId === stop.id;
                  return (
                    <button
                      key={stop.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={locked || mode === "review"}
                      data-testid={`meter-stop-${idx}-${stop.id}`}
                      className={`meter-stop-btn ${selected ? "meter-stop-btn--active" : ""}`}
                      onClick={() => pickStop(idx, stop.id)}
                    >
                      {(!context?.rank || context.rank === "R4") && <span className="meter-stop-btn__val">{stop.value}%</span>}
                      <span>{resolveText(stop.labelKey)}</span>
                    </button>
                  );
                })}
              </div>

              {mode === "review" && (
                <div style={{ marginTop: "0.35rem", fontSize: "0.82rem", fontWeight: 700 }}>
                  <span className={`pill-badge ${matchedInReview ? "pill-badge--emerald" : "pill-badge--crimson"}`}>
                    {matchedInReview
                      ? `Matched (${stopLabelById(currentStopId!)})`
                      : `Your pick: ${currentStopId ? stopLabelById(currentStopId) : "none"} | Correct: ${stopLabelById(item.answer)}`}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {mode !== "review" && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            data-testid="meter-submit"
            className="comic-btn comic-btn--primary"
            onClick={handleSubmit}
          >
            Check Scale
          </button>
        </div>
      )}
    </div>
  );
};
