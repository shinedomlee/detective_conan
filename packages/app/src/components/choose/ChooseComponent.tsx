import React, { useEffect, useMemo, useState } from "react";
import { CompiledChooseConfigSchema, type CompiledChooseConfig } from "@dc/core";
import { evaluateChoose } from "@dc/engine";
import type { ComponentHostProps } from "../../host/types.js";

interface ChooseDraft {
  selectedOptionId: string | null;
  supportClueId: string | null;
}

function parseChooseDraft(
  config: CompiledChooseConfig,
  initialDraft: unknown,
  workedIndices: readonly number[]
): ChooseDraft {
  if (workedIndices.length > 0) {
    return {
      selectedOptionId: config.answer,
      supportClueId: config.validSupportClues?.[0] ?? null,
    };
  }
  const raw = initialDraft as Partial<ChooseDraft> | undefined;
  return {
    selectedOptionId: raw?.selectedOptionId ?? null,
    supportClueId: raw?.supportClueId ?? null,
  };
}

export const ChooseComponent: React.FC<ComponentHostProps<CompiledChooseConfig>> = ({
  config: rawConfig,
  mode,
  hidePrompt,
  initialDraft,
  context,
  resolveText,
  speak,
  onDraftChange,
  onSubmit,
}) => {
  const config = useMemo(() => CompiledChooseConfigSchema.parse(rawConfig), [rawConfig]);
  const workedIndices = context?.workedIndices ?? [];
  const wrongIndices = context?.wrongIndices ?? [];
  const wrongSet = useMemo(() => new Set(wrongIndices), [wrongIndices]);
  const requiresSupport = (config.validSupportClues?.length ?? 0) > 0;
  const isLocked = mode === "review" || workedIndices.length > 0;

  const [draft, setDraft] = useState<ChooseDraft>(() =>
    parseChooseDraft(config, initialDraft, workedIndices)
  );
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [mountTime] = useState<number>(() => Date.now());

  useEffect(() => {
    setDraft(parseChooseDraft(config, initialDraft, workedIndices));
  }, [config, initialDraft, workedIndices]);

  const cluePool = useMemo(() => {
    if (config.evidence && config.evidence.length > 0) {
      return config.evidence.map((ev) => ({
        id: ev.id,
        text: resolveText(ev.textKey),
      }));
    }
    const worldClues = context?.world?.clues ?? {};
    return (context?.revealedClues ?? []).map((cid) => {
      const def = worldClues[cid];
      return {
        id: cid,
        text: def ? resolveText(def.textKey) : cid,
      };
    });
  }, [config.evidence, context?.revealedClues, context?.world?.clues, resolveText]);

  const validSupportSet = useMemo(
    () => new Set(config.validSupportClues ?? []),
    [config.validSupportClues]
  );

  if (mode === "demo") {
    const ansOpt = config.options.find((o) => o.id === config.answer) ?? config.options[0]!;
    return (
      <div
        className="comic-panel-sm"
        style={{ padding: "1rem", background: "var(--comic-sky)" }}
        data-testid="choose-demo-board"
      >
        <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "var(--comic-cobalt)", marginBottom: "0.5rem" }}>
          Watson&apos;s worked example (Choose + Evidence)
        </div>
        <div className="comic-panel-sm" style={{ padding: "0.75rem", fontWeight: 700 }}>
          Best match: &ldquo;{resolveText(ansOpt.textKey)}&rdquo;
          {requiresSupport && config.validSupportClues?.[0]
            ? ` (backed by clue ${config.validSupportClues[0]})`
            : ""}
          .
        </div>
        <div style={{ marginTop: "0.9rem", display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            className="comic-btn comic-btn--primary"
            onClick={() =>
              onSubmit({
                status: "correct",
                traps: [],
                answer: { demoItemIndex: 0 },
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

  const updateDraft = (patch: Partial<ChooseDraft>) => {
    if (isLocked) return;
    setValidationMsg(null);
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      onDraftChange(next);
      return next;
    });
  };

  const handleSubmit = () => {
    const res = evaluateChoose(config, draft, workedIndices);
    if (!res.complete) {
      const msg = requiresSupport
        ? "Pick an option AND attach one supporting clue first."
        : "Pick the best option before checking.";
      setValidationMsg(msg);
      speak(msg);
      return;
    }
    onSubmit({
      status: res.status,
      traps: res.traps,
      answer: draft,
      attempts: (context?.attempts ?? 0) + 1,
      hintsUsed: 0,
      durationMs: Math.max(0, Date.now() - mountTime),
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }} data-testid="choose-board">
      {!hidePrompt && (
        <h3 style={{ margin: 0, fontWeight: 800, fontSize: "1.02rem" }}>
          {config.promptKey ? resolveText(config.promptKey) : "Pick the best answer and backing clue."}
        </h3>
      )}

      {mode === "review" && (
        <div
          className="comic-panel-sm review-summary-banner"
          data-testid="choose-review-banner"
        >
          <strong>Review Mode:</strong>{" "}
          {draft.selectedOptionId === config.answer &&
          (!requiresSupport || (draft.supportClueId !== null && validSupportSet.has(draft.supportClueId)))
            ? "Matched expected option & backing clue."
            : `Your pick: ${draft.selectedOptionId ?? "none"}${requiresSupport ? ` (clue: ${draft.supportClueId ?? "none"})` : ""} | Correct: ${config.answer}${requiresSupport && config.validSupportClues?.[0] ? ` (clue: ${config.validSupportClues[0]})` : ""}`}
        </div>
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

      <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }} role="group" aria-label="Choose options">
        {config.options.map((opt, idx) => {
          const text = resolveText(opt.textKey);
          const isPicked = draft.selectedOptionId === opt.id;
          const isAnswer = opt.id === config.answer;
          const isWrong = wrongSet.has(idx);

          return (
            <div
              key={opt.id}
              data-testid={`choose-card-${opt.id}`}
              className={`comic-panel-sm choose-card ${isPicked ? "draggable-card--selected" : ""} ${isWrong ? "draggable-card--wrong" : ""}`}
            >
              <button
                type="button"
                aria-pressed={isPicked}
                data-testid={`choose-option-${opt.id}`}
                disabled={isLocked}
                className="choose-card__btn"
                onClick={() => updateDraft({ selectedOptionId: opt.id })}
              >
                <span style={{ fontWeight: 800 }}>
                  {isPicked ? "● " : "○ "}
                  {text}
                </span>
              </button>
              <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                {mode === "review" && isAnswer && (
                  <span className="pill-badge pill-badge--emerald">Correct Answer</span>
                )}
                {mode === "review" && isPicked && !isAnswer && (
                  <span className="pill-badge pill-badge--crimson">Your Pick</span>
                )}
                <button
                  type="button"
                  className="control-btn"
                  aria-label={`Read aloud: ${text}`}
                  onClick={() => speak(text)}
                >
                  Read
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {requiresSupport && (
        <div className="comic-panel-sm" style={{ padding: "0.8rem", background: "var(--comic-tint)" }}>
          <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "var(--comic-cobalt)", marginBottom: "0.5rem" }}>
            Attach supporting clue:
          </div>
          {cluePool.length === 0 ? (
            <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--comic-muted)" }}>
              No supporting clues unlocked yet.
            </div>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
              {cluePool.map((clue) => {
                const selected = draft.supportClueId === clue.id;
                const isValidClue = validSupportSet.has(clue.id);
                return (
                  <button
                    key={clue.id}
                    type="button"
                    data-testid={`choose-clue-${clue.id}`}
                    aria-pressed={selected}
                    disabled={isLocked}
                    className={`comic-btn ${selected ? "comic-btn--primary" : "comic-btn--ghost"}`}
                    style={{ textAlign: "left" }}
                    onClick={() => updateDraft({ supportClueId: clue.id })}
                  >
                    <strong>{clue.id}:</strong> {clue.text}
                    {mode === "review" && isValidClue ? " ✓" : ""}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {mode !== "review" && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            data-testid="choose-submit"
            className="comic-btn comic-btn--primary"
            onClick={handleSubmit}
          >
            Check Answer
          </button>
        </div>
      )}
    </div>
  );
};
