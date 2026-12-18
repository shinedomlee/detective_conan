import React, { useEffect, useMemo, useState } from "react";
import {
  CompiledAccuseConfigSchema,
  type CompiledAccuseConfig,
  type ConfidenceLevelSchema,
} from "@dc/core";
import { getVisibleEntityAttributes } from "@dc/engine";
import type { z } from "zod";
import type { ComponentHostProps } from "../../host/types.js";
import { AttributeChips, formatClueSourceLabel } from "../shared/AttributeChips.js";

type ConfidenceLevel = z.output<typeof ConfidenceLevelSchema>;

interface AccuseDraft {
  selectedAnswer?: string | null;
  attachedClues?: string[];
  confidence?: ConfidenceLevel;
}

const CONFIDENCE_OPTIONS: { id: ConfidenceLevel; label: string }[] = [
  { id: "guess", label: "Guess" },
  { id: "think", label: "Think" },
  { id: "sure", label: "Sure" },
];

export const AccuseComponent: React.FC<ComponentHostProps<CompiledAccuseConfig>> = ({
  config: rawConfig,
  mode,
  initialDraft,
  context,
  resolveText,
  speak,
  onDraftChange,
  onSubmit,
}) => {
  const isReview = mode === "review";
  const config = useMemo(() => CompiledAccuseConfigSchema.parse(rawConfig), [rawConfig]);
  const world = context?.world;
  const revealedClues = context?.revealedClues ?? [];
  const collectionName = world?.unknowns[config.unknown]?.one_of;
  const candidateIds = useMemo(
    () => (collectionName && world?.collections[collectionName] ? Object.keys(world.collections[collectionName]) : []),
    [collectionName, world]
  );

  const parsedInitial = (initialDraft as AccuseDraft | undefined) ?? {};
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(
    parsedInitial.selectedAnswer ?? null
  );
  const [attachedClues, setAttachedClues] = useState<string[]>(parsedInitial.attachedClues ?? []);
  const [confidence, setConfidence] = useState<ConfidenceLevel | null>(
    parsedInitial.confidence ?? null
  );
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [mountTime] = useState<number>(() => Date.now());

  useEffect(() => {
    const d = (initialDraft as AccuseDraft | undefined) ?? {};
    setSelectedAnswer(d.selectedAnswer ?? null);
    setAttachedClues(d.attachedClues ?? []);
    setConfidence(d.confidence ?? null);
  }, [initialDraft]);

  const emitDraft = (
    nextAns: string | null,
    nextClues: string[],
    nextConf: ConfidenceLevel | null
  ) => {
    onDraftChange({
      selectedAnswer: nextAns,
      attachedClues: nextClues,
      ...(config.confidence && nextConf ? { confidence: nextConf } : {}),
    });
  };

  const toggleClue = (clueId: string) => {
    if (isReview) return;
    const next = attachedClues.includes(clueId)
      ? attachedClues.filter((id) => id !== clueId)
      : [...attachedClues, clueId];
    setAttachedClues(next);
    emitDraft(selectedAnswer, next, confidence);
  };

  const handlePresent = () => {
    if (!selectedAnswer) {
      const msg = "Pick an answer first before presenting your proof.";
      setValidationMsg(msg);
      speak(msg);
      return;
    }
    if (config.confidence && !confidence) {
      const msg = "Pick how sure you are (Guess, Think, or Sure!) before presenting your proof.";
      setValidationMsg(msg);
      speak(msg);
      return;
    }
    setValidationMsg(null);
    onSubmit({
      status: "correct", // Authoritatively verified by VM `SUBMIT_ACCUSE`
      traps: [],
      answer: selectedAnswer,
      attachedClues,
      ...(config.confidence && confidence ? { confidence } : {}),
      attempts: (context?.attempts ?? 0) + 1,
      hintsUsed: 0,
      durationMs: Math.max(0, Date.now() - mountTime),
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }} data-testid="accuse-board">
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
        <h3 style={{ fontSize: "1.05rem", fontWeight: 800 }}>{resolveText(config.questionKey)}</h3>
        <span style={{ fontSize: "0.78rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
          Justify, don&apos;t guess
        </span>
      </div>

      {isReview && (() => {
        const proofSpec = context?.proofs?.[config.unknown];
        const formatActorName = (id: string | null) => {
          if (!id) return "none";
          if (id === "cant_tell") return "Not enough clues yet";
          return context?.cast?.[id]?.name ?? id.charAt(0).toUpperCase() + id.slice(1);
        };
        const proofClueLabels =
          proofSpec?.sets[0]?.map((cid) => {
            const idx = revealedClues.indexOf(cid);
            return idx >= 0 ? `Clue ${idx + 1}` : cid;
          }) ?? [];
        return (
          <div className="comic-panel-sm review-summary-banner" data-testid="accuse-review-banner">
            <strong>Review Mode:</strong>{" "}
            Your answer: <strong>{formatActorName(selectedAnswer)}</strong>
            {proofSpec
              ? ` | Expected: ${config.cantTellExpected || proofSpec.sets.length === 0 ? "Not enough clues yet" : formatActorName(proofSpec.answer)}${!config.cantTellExpected && proofClueLabels.length ? ` (${proofClueLabels.join(", ")})` : ""}`
              : ""}
          </div>
        );
      })()}

      {context?.watsonIntercepted && (
        <div
          role="status"
          data-testid="watson-proof-intercept"
          className="comic-panel-sm"
          style={{
            padding: "0.85rem",
            background: "var(--comic-sky)",
            borderColor: "var(--comic-cobalt)",
            fontWeight: 700,
          }}
        >
          <strong>Watson:</strong> Wait a second — how do you know that? Attach the clue cards from your Clue Board that rule out the others!
        </div>
      )}

      {validationMsg && (
        <div
          role="status"
          className="comic-panel-sm"
          style={{ padding: "0.75rem", background: "var(--comic-amber-soft)", fontWeight: 700 }}
        >
          {validationMsg}
        </div>
      )}

      {/* Step 1: Pick Answer */}
      <div>
        <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "var(--comic-muted)", marginBottom: "0.45rem" }}>
          1. Pick the answer
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
          {candidateIds.map((id) => {
            const name = context?.cast?.[id]?.name ?? id.charAt(0).toUpperCase() + id.slice(1);
            const visibleAttrs =
              world && collectionName
                ? getVisibleEntityAttributes(world, collectionName, id, revealedClues)
                : {};
            const attrEntries = Object.entries(visibleAttrs);
            const picked = selectedAnswer === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`accuse-answer-${id}`}
                aria-pressed={picked}
                disabled={isReview}
                className="comic-btn"
                style={{
                  background: picked ? "var(--comic-cobalt)" : "var(--comic-tint)",
                  color: picked ? "#FFFFFF" : "var(--comic-ink)",
                  boxShadow: "none",
                  gap: "0.45rem",
                  flexWrap: "wrap",
                }}
                onClick={() => {
                  if (isReview) return;
                  setSelectedAnswer(id);
                  setValidationMsg(null);
                  emitDraft(id, attachedClues, confidence);
                }}
              >
                <span>{name}</span>
                {attrEntries.length > 0 && <AttributeChips attrs={attrEntries} />}
              </button>
            );
          })}

          {config.allowCantTell && (
            <button
              type="button"
              data-testid="accuse-answer-cant_tell"
              aria-pressed={selectedAnswer === "cant_tell"}
              disabled={isReview}
              className="comic-btn"
              style={{
                background: selectedAnswer === "cant_tell" ? "var(--comic-cobalt)" : "var(--comic-tint)",
                color: selectedAnswer === "cant_tell" ? "#FFFFFF" : "var(--comic-ink)",
                boxShadow: "none",
              }}
              onClick={() => {
                if (isReview) return;
                setSelectedAnswer("cant_tell");
                setValidationMsg(null);
                emitDraft("cant_tell", attachedClues, confidence);
              }}
            >
              Can&apos;t tell yet
            </button>
          )}
        </div>
      </div>

      {/* Step 2: Attach Clues */}
      <div>
        <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "var(--comic-muted)", marginBottom: "0.45rem" }}>
          2. Attach the clues that prove it
        </div>
        <div className="clues-grid">
          {revealedClues.map((clueId) => {
            const clue = world?.clues[clueId];
            if (!clue) return null;
            const attached = attachedClues.includes(clueId);
            const clueText = resolveText(clue.textKey);
            const clueIdx = revealedClues.indexOf(clueId);
            const sourceLabel = formatClueSourceLabel(clue.source);
            return (
              <button
                key={clueId}
                type="button"
                data-testid={`accuse-clue-${clueId}`}
                aria-pressed={attached}
                disabled={isReview}
                className="comic-panel-sm"
                style={{
                  padding: "0.75rem",
                  textAlign: "left",
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: "0.5rem",
                  minHeight: "54px",
                  cursor: "pointer",
                  background: attached ? "var(--comic-emerald-soft)" : "var(--comic-tint)",
                  borderColor: attached ? "var(--comic-emerald)" : "var(--comic-ink)",
                }}
                onClick={() => toggleClue(clueId)}
              >
                <div>
                  <span
                    style={{
                      fontSize: "0.72rem",
                      fontWeight: 800,
                      padding: "0.1rem 0.4rem",
                      borderRadius: "5px",
                      border: "1.5px solid var(--comic-ink)",
                      background: "#FFFFFF",
                      marginRight: "0.4rem",
                    }}
                  >
                    Clue {clueIdx + 1} · {sourceLabel}
                  </span>
                  <span style={{ fontWeight: 700, fontSize: "0.88em" }}>{clueText}</span>
                </div>
                <span style={{ fontSize: "0.75rem", fontWeight: 800, flexShrink: 0 }}>
                  {attached ? "Attached" : "+ Attach"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 3: Confidence */}
      {config.confidence && (
        <div>
          <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "var(--comic-muted)", marginBottom: "0.45rem" }}>
            3. How sure are you?
          </div>
          <div className="size-group" role="group" aria-label="Confidence level">
            {CONFIDENCE_OPTIONS.map((opt, idx) => {
              const active = confidence === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`accuse-conf-${opt.id}`}
                  aria-pressed={active}
                  disabled={isReview}
                  className={`size-btn${idx === 1 ? " size-btn--mid" : ""}`}
                  style={{
                    minWidth: "82px",
                    minHeight: "48px",
                    background: active ? "var(--comic-amber)" : "var(--comic-tint)",
                    color: "var(--comic-ink)",
                  }}
                  onClick={() => {
                    if (isReview) return;
                    setValidationMsg(null);
                    setConfidence(opt.id);
                    emitDraft(selectedAnswer, attachedClues, opt.id);
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!isReview && (
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--comic-muted)" }}>
            Watson checks your proof before locking it in at Rank 1.
          </span>
          <button
            type="button"
            data-testid="accuse-submit-btn"
            className="comic-btn comic-btn--success"
            onClick={handlePresent}
          >
            Present proof
          </button>
        </div>
      )}
    </div>
  );
};
