import React, { useEffect, useMemo, useState } from "react";
import { CompiledProbeConfigSchema, type CompiledProbeConfig } from "@dc/core";
import { evaluateProbe, evaluateProbeOutcome, isFairProbeTrial } from "@dc/engine";
import type { ComponentHostProps } from "../../host/types.js";
import { DemoPointer } from "../shared/DemoPointer.js";

interface ProbeTrial {
  settings: Record<string, string>;
  resultKey: string;
  changedFactors: string[];
}

interface ProbeDraft {
  currentSettings: Record<string, string>;
  trials: ProbeTrial[];
  selectedConclusionId: string | null;
}

function parseProbeDraft(config: CompiledProbeConfig, initialDraft: unknown): ProbeDraft {
  const raw = initialDraft as Partial<ProbeDraft> | undefined;
  return {
    currentSettings: raw?.currentSettings ? { ...raw.currentSettings } : { ...config.baseline },
    trials: Array.isArray(raw?.trials)
      ? raw.trials.map((t) => {
          const settings = { ...(t.settings ?? {}) };
          const changedFactors = Array.isArray(t.changedFactors)
            ? [...t.changedFactors]
            : isFairProbeTrial(config.baseline, settings, config.targetFactor).changedFactors;
          return {
            settings,
            resultKey: t.resultKey,
            changedFactors,
          };
        })
      : [],
    selectedConclusionId: raw?.selectedConclusionId ?? null,
  };
}

export const ProbeComponent: React.FC<ComponentHostProps<CompiledProbeConfig>> = ({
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
  const config = useMemo(() => CompiledProbeConfigSchema.parse(rawConfig), [rawConfig]);
  const workedIndices = context?.workedIndices ?? [];
  const wrongIndices = context?.wrongIndices ?? [];
  const wrongSet = useMemo(() => new Set(wrongIndices), [wrongIndices]);
  const isReadOnly = mode === "review";
  const conclusionTextById = (concId: string | null | undefined): string => {
    if (!concId) return "none";
    const found = config.conclusions.find((c) => c.id === concId);
    return found ? resolveText(found.textKey) : concId;
  };

  const [draft, setDraft] = useState<ProbeDraft>(() => parseProbeDraft(config, initialDraft));
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [mountTime] = useState<number>(() => Date.now());
  const hasFairTrial = draft.trials.some(
    (t) => isFairProbeTrial(config.baseline, t.settings, config.targetFactor).isFair
  );

  useEffect(() => {
    setDraft(parseProbeDraft(config, initialDraft));
  }, [config, initialDraft]);

  const factorLabelMap = useMemo(() => {
    const map = new Map<string, { label: string; opts: Map<string, string> }>();
    for (const f of config.factors) {
      const opts = new Map<string, string>();
      for (const o of f.options) opts.set(o.id, resolveText(o.labelKey));
      map.set(f.id, { label: resolveText(f.labelKey), opts });
    }
    return map;
  }, [config.factors, resolveText]);

  const formatSettings = (settings: Readonly<Record<string, string>>): string =>
    config.factors
      .map((f) => {
        const entry = factorLabelMap.get(f.id);
        const optVal = settings[f.id] ?? "";
        return `${entry?.label ?? f.id}: ${entry?.opts.get(optVal) ?? optVal}`;
      })
      .join(" · ");

  if (mode === "demo") {
    return (
      <div
        className="comic-panel-sm"
        style={{ padding: "1rem", background: "var(--comic-sky)" }}
        data-testid="probe-demo-board"
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
            Watson&apos;s worked example (Fair Single-Variable Test)
          </div>
          <DemoPointer label="Change 1 factor" />
        </div>
        <div className="comic-panel-sm" style={{ padding: "0.75rem", fontWeight: 700 }}>
          Keep every setting identical to the baseline except{" "}
          <strong>{factorLabelMap.get(config.targetFactor)?.label ?? config.targetFactor}</strong>!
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

  const updateFactor = (factorId: string, optionId: string) => {
    if (isReadOnly) return;
    setValidationMsg(null);
    setDraft((prev) => {
      const next: ProbeDraft = {
        ...prev,
        currentSettings: { ...prev.currentSettings, [factorId]: optionId },
      };
      onDraftChange(next);
      return next;
    });
  };

  const runTrial = () => {
    if (isReadOnly) return;
    setValidationMsg(null);
    const resultKey = evaluateProbeOutcome(config, draft.currentSettings);
    const fairCheck = isFairProbeTrial(config.baseline, draft.currentSettings, config.targetFactor);
    const trial: ProbeTrial = {
      settings: { ...draft.currentSettings },
      resultKey,
      changedFactors: fairCheck.changedFactors,
    };
    setDraft((prev) => {
      const next: ProbeDraft = {
        ...prev,
        trials: [...prev.trials, trial],
      };
      onDraftChange(next);
      return next;
    });
    speak(`Test result: ${resolveText(resultKey)}`);
  };

  const pickConclusion = (id: string) => {
    if (isReadOnly) return;
    setValidationMsg(null);
    setDraft((prev) => {
      const next: ProbeDraft = { ...prev, selectedConclusionId: id };
      onDraftChange(next);
      return next;
    });
  };

  const handleSubmit = () => {
    const res = evaluateProbe(config, draft, workedIndices);
    if (!res.complete) {
      const msg = "Run a test trial and pick your conclusion before checking.";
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
    <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }} data-testid="probe-board">
      {!hidePrompt && (
        <h3 style={{ margin: 0, fontWeight: 800, fontSize: "1.02rem" }}>
          {config.promptKey
            ? resolveText(config.promptKey)
            : "Change one factor at a time, run a test trial, then pick your conclusion."}
        </h3>
      )}

      {mode === "review" && (
        <div className="comic-panel-sm review-summary-banner" data-testid="probe-review-banner">
          <strong>Review Mode:</strong>{" "}
          {draft.selectedConclusionId === config.answer
            ? "Chose the verified conclusion."
            : `Your conclusion: ${conclusionTextById(draft.selectedConclusionId)} | Correct: ${conclusionTextById(config.answer)}`}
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

      <div className="comic-panel-sm" style={{ padding: "0.8rem", background: "var(--comic-sky)" }}>
        <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
          Baseline Trial A (Compare against this!)
        </div>
        <div style={{ fontWeight: 700, marginTop: "0.25rem" }}>
          {formatSettings(config.baseline)} -&gt; <strong>{resolveText(config.baselineResultKey)}</strong>
        </div>
      </div>

      {mode !== "review" && (
        <div className="comic-panel-sm" style={{ padding: "0.85rem", display: "flex", flexDirection: "column", gap: "0.7rem" }}>
          <div style={{ fontSize: "0.85rem", fontWeight: 800 }}>Set Up Your Test Trial B:</div>
          {config.factors.map((f) => {
            const hintFocus =
              hintLevel >= 1 &&
              hintLevel < 3 &&
              !hasFairTrial &&
              f.id === config.targetFactor;
            return (
            <div key={f.id} className={hintFocus ? "hint-target-highlight" : undefined} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.5rem", borderRadius: "8px", padding: hintFocus ? "0.25rem 0.35rem" : undefined }}>
              <span style={{ fontWeight: 800, minWidth: "120px" }}>{resolveText(f.labelKey)}:</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                {f.options.map((opt) => {
                  const selected = draft.currentSettings[f.id] === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`probe-factor-${f.id}-${opt.id}`}
                      aria-pressed={selected}
                      className={`control-btn ${selected ? "control-btn--active" : ""}`}
                      onClick={() => updateFactor(f.id, opt.id)}
                    >
                      {resolveText(opt.labelKey)}
                    </button>
                  );
                })}
              </div>
            </div>
            );
          })}
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="button"
              data-testid="probe-run-btn"
              className="comic-btn comic-btn--ghost"
              onClick={runTrial}
            >
              Run Test Trial
            </button>
          </div>
        </div>
      )}

      <div className="comic-panel-sm" style={{ padding: "0.8rem", background: "var(--comic-tint)" }} data-testid="probe-trial-log">
        <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "var(--comic-cobalt)", marginBottom: "0.4rem" }}>
          Trial Results Log ({draft.trials.length})
        </div>
        {draft.trials.length === 0 ? (
          <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--comic-muted)" }}>
            Adjust a factor and click &ldquo;Run Test Trial&rdquo; to see the outcome.
          </div>
        ) : (
          <ul style={{ margin: 0, paddingLeft: "1.1rem", display: "flex", flexDirection: "column", gap: "0.35rem" }}>
            {draft.trials.map((t, idx) => {
              const fairCheck = isFairProbeTrial(config.baseline, t.settings, config.targetFactor);
              return (
                <li key={`${t.resultKey}-${idx}`} style={{ fontWeight: 600, fontSize: "0.88rem" }}>
                  <strong>Trial {idx + 1}:</strong> {formatSettings(t.settings)} -&gt;{" "}
                  <strong>{resolveText(t.resultKey)}</strong>{" "}
                  <span className={`pill-badge ${fairCheck.isFair ? "pill-badge--emerald" : "pill-badge--amber"}`}>
                    {fairCheck.isFair ? "Fair 1-factor test" : `${fairCheck.changedFactors.length} factors changed`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }} role="group" aria-label="Experiment conclusions">
        <div style={{ fontSize: "0.85rem", fontWeight: 800 }}>Conclusion:</div>
        {config.conclusions.map((conc, idx) => {
          const text = resolveText(conc.textKey);
          const picked = draft.selectedConclusionId === conc.id;
          const isAnswer = conc.id === config.answer;
          const isWrong = wrongSet.has(idx);
          const hintFocus = hintLevel >= 1 && hintLevel < 3 && hasFairTrial && isWrong;
          return (
            <div
              key={conc.id}
              className={`comic-panel-sm choose-card ${picked ? "draggable-card--selected" : ""} ${isWrong ? "draggable-card--wrong" : ""} ${hintFocus ? "hint-target-highlight" : ""}`}
            >
              <button
                type="button"
                aria-pressed={picked}
                data-testid={`probe-conclusion-${conc.id}`}
                disabled={isReadOnly}
                className="choose-card__btn"
                onClick={() => pickConclusion(conc.id)}
              >
                <span style={{ fontWeight: 800 }}>
                  {picked ? "● " : "○ "}
                  {text}
                </span>
              </button>
              <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                {mode === "review" && isAnswer && (
                  <span className="pill-badge pill-badge--emerald">Correct</span>
                )}
                {mode === "review" && picked && !isAnswer && (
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

      {mode !== "review" && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            data-testid="probe-submit"
            className="comic-btn comic-btn--primary"
            onClick={handleSubmit}
          >
            Check Experiment
          </button>
        </div>
      )}
    </div>
  );
};
