import React, { useEffect, useMemo, useState } from "react";
import { CompiledChooseConfigSchema, type CompiledChooseConfig } from "@dc/core";
import { evaluateChoose } from "@dc/engine";
import type { ComponentHostProps } from "../../host/types.js";
import { t } from "../../i18n/uiStrings.js";

interface ChooseDraft {
  selectedOptionId: string | null;
  supportClueId: string | null;
}

function pickPreferredSupportClue(
  validSupportClues: readonly string[] | undefined,
  revealedClues: readonly string[] | undefined,
  inlineEvidenceIds: readonly string[] | undefined
): string | null {
  if (!validSupportClues || validSupportClues.length === 0) return null;
  if (inlineEvidenceIds && inlineEvidenceIds.length > 0) {
    return validSupportClues.find((cid) => inlineEvidenceIds.includes(cid)) ?? validSupportClues[0] ?? null;
  }
  return validSupportClues.find((cid) => revealedClues?.includes(cid)) ?? validSupportClues[0] ?? null;
}

function parseChooseDraft(
  config: CompiledChooseConfig,
  initialDraft: unknown,
  workedIndices: readonly number[],
  revealedClues?: readonly string[]
): ChooseDraft {
  if (workedIndices.length > 0) {
    return {
      selectedOptionId: config.answer,
      supportClueId: pickPreferredSupportClue(
        config.validSupportClues,
        revealedClues,
        config.evidence?.map((e) => e.id)
      ),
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
    parseChooseDraft(config, initialDraft, workedIndices, context?.revealedClues)
  );
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [mountTime] = useState<number>(() => Date.now());

  useEffect(() => {
    setDraft(parseChooseDraft(config, initialDraft, workedIndices, context?.revealedClues));
  }, [config, context?.revealedClues, initialDraft, workedIndices]);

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
    const demoClueId = pickPreferredSupportClue(
      config.validSupportClues,
      context?.revealedClues,
      config.evidence?.map((e) => e.id)
    );
    const demoClueText = demoClueId
      ? (cluePool.find((c) => c.id === demoClueId)?.text ??
        (context?.world?.clues[demoClueId]
          ? resolveText(context.world.clues[demoClueId]!.textKey)
          : demoClueId))
      : null;
    return (
      <div
        className="comic-panel-sm"
        style={{ padding: "1rem", background: "var(--comic-sky)" }}
        data-testid="choose-demo-board"
      >
        <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "var(--comic-cobalt)", marginBottom: "0.5rem" }}>
          {t("choose.demoTitle")}
        </div>
        <div className="comic-panel-sm" style={{ padding: "0.75rem", fontWeight: 700 }}>
          {t("choose.bestMatch")}: &ldquo;{resolveText(ansOpt.textKey)}&rdquo;
          {requiresSupport && demoClueText
            ? ` (${t("choose.backedBy")}: "${demoClueText}")`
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
            {t("common.gotItMyTurn")}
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
      const msg = requiresSupport ? t("choose.validationBoth") : t("choose.validationOption");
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

  const optionLabelById = (optionId: string | null | undefined): string => {
    if (!optionId) return "none";
    const found = config.options.find((o) => o.id === optionId);
    return found ? resolveText(found.textKey) : optionId;
  };
  const clueLabelById = (clueId: string | null | undefined): string => {
    if (!clueId) return "none";
    const found = cluePool.find((c) => c.id === clueId);
    return found ? found.text : clueId;
  };
  const expectedClueId = config.validSupportClues?.[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }} data-testid="choose-board">
      {!hidePrompt && (
        <h3 style={{ margin: 0, fontWeight: 800, fontSize: "1.02rem" }}>
          {config.promptKey ? resolveText(config.promptKey) : t("choose.defaultPrompt")}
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
            ? t("choose.reviewMatched")
            : `Your pick: "${optionLabelById(draft.selectedOptionId)}"${requiresSupport ? ` (clue: "${clueLabelById(draft.supportClueId)}")` : ""} | Correct: "${optionLabelById(config.answer)}"${requiresSupport && expectedClueId ? ` (clue: "${clueLabelById(expectedClueId)}")` : ""}`}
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
                  <span className="pill-badge pill-badge--emerald">{t("choose.correctAnswer")}</span>
                )}
                {mode === "review" && isPicked && !isAnswer && (
                  <span className="pill-badge pill-badge--crimson">{t("choose.yourPick")}</span>
                )}
                <button
                  type="button"
                  className="control-btn"
                  aria-label={`Read aloud: ${text}`}
                  onClick={() => speak(text)}
                >
                  {t("common.read")}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {requiresSupport && (
        <div className="comic-panel-sm" style={{ padding: "0.8rem", background: "var(--comic-tint)" }}>
          <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "var(--comic-cobalt)", marginBottom: "0.5rem" }}>
            {t("choose.attachClue")}
          </div>
          {cluePool.length === 0 ? (
            <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--comic-muted)" }}>
              {t("choose.noClues")}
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
            {t("common.checkAnswer")}
          </button>
        </div>
      )}
    </div>
  );
};
