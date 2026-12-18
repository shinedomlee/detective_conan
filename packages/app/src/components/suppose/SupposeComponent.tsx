import React, { useEffect, useMemo, useState } from "react";
import { CompiledSupposeConfigSchema, type CompiledSupposeConfig } from "@dc/core";
import { evaluateSuppose } from "@dc/engine";
import type { ComponentHostProps } from "../../host/types.js";
import { t } from "../../i18n/uiStrings.js";
import { DemoPointer } from "../shared/DemoPointer.js";

function parseSupposeDraft(
  config: CompiledSupposeConfig,
  initialDraft: unknown,
  workedIndices: readonly number[]
): string | null {
  if (workedIndices.length > 0) return config.answer;
  const cand = (initialDraft as { selectedId?: string | null } | undefined)?.selectedId;
  return cand ?? null;
}

export const SupposeComponent: React.FC<ComponentHostProps<CompiledSupposeConfig>> = ({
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
  const config = useMemo(() => CompiledSupposeConfigSchema.parse(rawConfig), [rawConfig]);
  const workedIndices = context?.workedIndices ?? [];
  const wrongIndices = context?.wrongIndices ?? [];
  const wrongSet = useMemo(() => new Set(wrongIndices), [wrongIndices]);

  const [testingId, setTestingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    parseSupposeDraft(config, initialDraft, workedIndices)
  );
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [mountTime] = useState<number>(() => Date.now());

  useEffect(() => {
    setSelectedId(parseSupposeDraft(config, initialDraft, workedIndices));
  }, [config, initialDraft, workedIndices]);

  const testedStatement = config.statements.find((s) => s.id === testingId) ?? null;
  const clashSet = useMemo(
    () => new Set(testedStatement?.clashesWith ?? []),
    [testedStatement]
  );

  if (mode === "demo") {
    const demoStmt = config.statements[demoItemIndex] ?? config.statements[0]!;
    const speakerName = context?.cast?.[demoStmt.speaker]?.name ?? demoStmt.speaker;
    return (
      <div className="comic-panel-sm" style={{ padding: "1rem", background: "var(--comic-sky)" }} data-testid="suppose-demo-board">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
            Watson&apos;s worked example (Suppose-true test)
          </div>
          <DemoPointer label="Suppose true" />
        </div>
        <div className="comic-panel-sm" style={{ padding: "0.7rem", fontWeight: 700 }}>
          Suppose <strong>{speakerName}</strong> tells the truth: &ldquo;{resolveText(demoStmt.textKey)}&rdquo;. Watch for any clash with another witness or with your Clue Board!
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

  const pickStatement = (stmtId: string) => {
    if (mode === "review" || workedIndices.length > 0) return;
    setValidationMsg(null);
    setSelectedId(stmtId);
    onDraftChange({ selectedId: stmtId });
  };

  const handleSubmit = () => {
    const res = evaluateSuppose(config, selectedId, workedIndices);
    if (!res.complete) {
      const msg = t("suppose.pickMissing");
      setValidationMsg(msg);
      speak(msg);
      return;
    }
    onSubmit({
      status: res.status,
      traps: res.traps,
      answer: { selectedId },
      attempts: (context?.attempts ?? 0) + 1,
      hintsUsed: 0,
      durationMs: Math.max(0, Date.now() - mountTime),
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }} data-testid="suppose-board">
      {!hidePrompt && (
        config.promptKey ? (
          <h3 style={{ margin: 0, fontWeight: 800, fontSize: "1.02rem" }}>{resolveText(config.promptKey)}</h3>
        ) : (
          <h3 style={{ margin: 0, fontWeight: 800, fontSize: "1.02rem" }}>{t("suppose.defaultPrompt")}</h3>
        )
      )}

      {validationMsg && (
        <div role="status" className="comic-panel-sm" style={{ padding: "0.7rem", background: "var(--comic-amber-soft)", fontWeight: 700 }}>
          {validationMsg}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
        {config.statements.map((st, idx) => {
          const text = resolveText(st.textKey);
          const speakerName = context?.cast?.[st.speaker]?.name ?? st.speaker;
          const isTesting = testingId === st.id;
          const isClashing = clashSet.has(st.id);
          const isPicked = selectedId === st.id;
          const isWrong = wrongSet.has(idx);
          const hintFocus =
            hintLevel >= 1 &&
            hintLevel < 3 &&
            mode !== "review" &&
            (wrongIndices[0] ?? (!selectedId ? 0 : -1)) === idx;

          return (
            <div
              key={st.id}
              data-testid={`suppose-card-${st.id}`}
              className={`comic-panel-sm suppose-card ${isPicked ? "draggable-card--selected" : ""} ${isClashing || isWrong ? "draggable-card--wrong" : ""} ${hintFocus ? "hint-target-highlight" : ""}`}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
                <div>
                  <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
                    <span style={{ fontWeight: 800 }}>{speakerName}</span>
                    {isClashing && <span className="pill-badge pill-badge--crimson" style={{ marginLeft: "0.5rem" }}>{t("suppose.clash")}</span>}
                    {isTesting && <span className="pill-badge pill-badge--amber" style={{ marginLeft: "0.5rem" }}>{t("suppose.testing")}</span>}
                    {mode === "review" && st.id === config.answer && (
                      <span className="pill-badge pill-badge--emerald" style={{ marginLeft: "0.5rem" }}>{t("suppose.correctBadge")}</span>
                    )}
                    {mode === "review" && isPicked && st.id !== config.answer && (
                      <span className="pill-badge pill-badge--crimson" style={{ marginLeft: "0.5rem" }}>{t("suppose.yourPick")}</span>
                    )}
                  </div>
                  <p style={{ margin: "0.25rem 0 0", fontWeight: 700 }}>&ldquo;{text}&rdquo;</p>
                </div>
                <button type="button" className="control-btn" aria-label={`Read aloud: ${speakerName} says ${text}`} onClick={() => speak(`${speakerName} says: ${text}`)}>
                  {t("common.read")}
                </button>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.55rem" }}>
                <button
                  type="button"
                  data-testid={`suppose-test-${st.id}`}
                  aria-pressed={isTesting}
                  className="control-btn"
                  style={{
                    background: isTesting ? "var(--comic-amber-soft)" : undefined,
                    borderColor: isTesting ? "var(--comic-amber-text)" : undefined,
                  }}
                  onClick={() => setTestingId(isTesting ? null : st.id)}
                >
                  {isTesting ? t("suppose.stopTesting") : t("suppose.supposeTrue")}
                </button>
                <button
                  type="button"
                  data-testid={`suppose-pick-${st.id}`}
                  aria-pressed={isPicked}
                  disabled={workedIndices.length > 0 || mode === "review"}
                  className="comic-btn"
                  style={{
                    background: isPicked ? "var(--comic-cobalt)" : "var(--comic-tint)",
                    color: isPicked ? "#FFFFFF" : "var(--comic-ink)",
                    boxShadow: "none",
                    fontSize: "0.85rem",
                  }}
                  onClick={() => pickStatement(st.id)}
                >
                  {isPicked ? "Selected as consistent" : "Choose this story"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {mode !== "review" && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="button" data-testid="suppose-submit" className="comic-btn comic-btn--primary" onClick={handleSubmit}>
            Check Story
          </button>
        </div>
      )}
    </div>
  );
};
