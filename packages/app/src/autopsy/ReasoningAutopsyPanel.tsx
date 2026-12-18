import React, { Suspense, useMemo, useState } from "react";
import type { CaseProgramV1, PlayEvent, RuntimeRegistries } from "@dc/core";
import { buildReasoningAutopsy, type ClueAuditStatus, type ReplayStepSummary } from "@dc/engine";
import { COMPONENT_LOADERS } from "../host/componentRegistry.js";
import type { HostRuntimeContext } from "../host/types.js";

export interface ReasoningAutopsyPanelProps {
  program: CaseProgramV1;
  events: readonly PlayEvent[];
  profileId?: string;
  registries?: RuntimeRegistries;
}

const CLUE_STATUS_META: Record<ClueAuditStatus, { label: string; bg: string; color: string }> = {
  used_in_proof: { label: "Used in proof", bg: "#DCFCE7", color: "#166534" },
  over_relied: { label: "Over-relied", bg: "#FEF3C7", color: "#92400E" },
  ignored: { label: "Ignored", bg: "#FFE4E6", color: "#9F1239" },
  not_needed: { label: "Not needed", bg: "#F1F5F9", color: "#475569" },
};

function formatAnswerPreview(value: unknown): string {
  if (value === undefined || value === null) return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return "[complex answer]";
  }
}

const COMPONENT_LABELS: Record<string, string> = {
  "classify@1": "Sort Cards",
  "eliminate@1": "Rule Out",
  "choose@1": "Choose & Back",
  "link@1": "Cause & Effect",
  "probe@1": "Fair Test",
  "meter@1": "Chance Meter",
  "grid@1": "Logic Grid",
  "timeline@1": "Timeline",
  "segment@1": "Split Sentence",
  "venn@1": "Venn Circles",
  "suppose@1": "Suppose True",
  "accuse@1": "Final Proof",
};

function formatTrapLabel(trapId: string, registries?: RuntimeRegistries): string {
  if (!registries) return trapId;
  for (const unit of Object.values(registries.curriculum.units)) {
    const def = unit.traps[trapId];
    if (def) return def.name;
  }
  return trapId;
}

export const ReasoningAutopsyPanel: React.FC<ReasoningAutopsyPanelProps> = ({
  program,
  events,
  profileId,
  registries,
}) => {
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [selectedAttemptByStep, setSelectedAttemptByStep] = useState<Record<string, number>>({});

  const autopsy = useMemo(
    () => buildReasoningAutopsy(program, events, profileId ? { profileId } : undefined),
    [program, events, profileId]
  );

  const resolveInstruction = (step: ReplayStepSummary): CaseProgramV1["program"][number] | undefined => {
    const atPc = program.program[step.pc];
    if (atPc && (atPc.op === "interact" || atPc.op === "accuse") && atPc.id === step.stepId) {
      return atPc;
    }
    return program.program.find(
      (ins) => (ins.op === "interact" || ins.op === "accuse") && ins.id === step.stepId
    );
  };

  const ratingByStepId = useMemo(() => {
    const map = new Map<string, "clear" | "needs_work">();
    for (const entry of autopsy.watsonRatings) {
      map.set(entry.stepId, entry.rating);
    }
    return map;
  }, [autopsy.watsonRatings]);

  const resolveText = useMemo(
    () => (key: string) => program.strings[key] ?? key,
    [program.strings]
  );

  const noop = () => {};

  const renderStepReplay = (step: ReplayStepSummary, attemptEvent: PlayEvent | undefined) => {
    const instr = resolveInstruction(step);
    const replayAnswer = attemptEvent?.answer ?? step.playerAnswer;
    const replayAttempts = attemptEvent?.attempts ?? step.attempts;
    if (!instr || (instr.op !== "interact" && instr.op !== "accuse")) {
      return (
        <div style={{ fontSize: "0.82rem", color: "var(--comic-muted)" }}>
          No instruction snapshot available for {step.stepId}.
        </div>
      );
    }

    const componentKey = instr.op === "accuse" ? "accuse@1" : instr.component;
    const Loader = COMPONENT_LOADERS[componentKey];
    if (!Loader) {
      return (
        <div style={{ fontSize: "0.82rem", color: "var(--comic-muted)" }}>
          Answer: {formatAnswerPreview(replayAnswer)} | Expected:{" "}
          {formatAnswerPreview(step.correctAnswer)}
        </div>
      );
    }

    const config =
      instr.op === "accuse"
        ? {
            unknown: instr.unknown,
            questionKey: instr.questionKey,
            confidence: instr.confidence,
            allowCantTell: instr.allowCantTell ?? false,
            cantTellExpected: instr.cantTellExpected ?? false,
          }
        : instr.config;

    const hostContext: HostRuntimeContext = {
      ...(program.world ? { world: program.world } : {}),
      proofs: program.proofs,
      revealedClues: program.world ? Object.keys(program.world.clues) : [],
      ...(registries ? { cast: registries.cast.actors } : {}),
      wrongIndices: [],
      workedIndices: [],
      attempts: replayAttempts,
      announce: noop,
    };

    return (
      <Suspense fallback={<div style={{ padding: "0.5rem" }}>Loading review replay...</div>}>
        <Loader
          key={`${step.stepId}::${attemptEvent?.eventId ?? "latest"}`}
          config={config as never}
          mode="review"
          initialDraft={replayAnswer}
          hintLevel={0}
          context={hostContext}
          resolveText={resolveText}
          speak={noop}
          onDraftChange={noop}
          onSubmit={noop}
        />
      </Suspense>
    );
  };

  if (autopsy.steps.length === 0) {
    return (
      <div className="autopsy-panel" data-testid="autopsy-panel">
        <div className="comic-panel-sm" style={{ padding: "0.85rem", background: "#F8FAFC" }}>
          <strong style={{ display: "block", marginBottom: "0.25rem" }}>Reasoning Autopsy</strong>
          <p style={{ fontSize: "0.88rem", color: "var(--comic-muted)" }}>
            No recorded step events found yet for {program.header.id}. Complete steps first to
            replay the child&apos;s reasoning path.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="autopsy-panel" data-testid="autopsy-panel">
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
          gap: "0.6rem",
        }}
      >
        <div className="comic-panel-sm" style={{ padding: "0.65rem", background: "var(--comic-sky)" }}>
          <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--comic-muted)" }}>
            Steps replayed
          </div>
          <div style={{ fontSize: "1.15rem", fontWeight: 800 }}>{autopsy.steps.length}</div>
        </div>
        <div className="comic-panel-sm" style={{ padding: "0.65rem", background: "#FFFBEB" }}>
          <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--comic-muted)" }}>
            Wrong accuses
          </div>
          <div style={{ fontSize: "1.15rem", fontWeight: 800 }}>{autopsy.wrongAccuseCount}</div>
        </div>
        <div className="comic-panel-sm" style={{ padding: "0.65rem", background: "#FFF1F2" }}>
          <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--comic-muted)" }}>
            Watson intercepts
          </div>
          <div style={{ fontSize: "1.15rem", fontWeight: 800 }}>{autopsy.watsonInterceptCount}</div>
        </div>
        <div className="comic-panel-sm" style={{ padding: "0.65rem", background: "#F0FDF4" }}>
          <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--comic-muted)" }}>
            Duration
          </div>
          <div style={{ fontSize: "1.15rem", fontWeight: 800 }}>
            {Math.round(autopsy.totalDurationMs / 1000)}s
          </div>
        </div>
      </div>

      {/* Clue Audit */}
      <div className="comic-panel-sm" style={{ padding: "0.85rem" }} data-testid="autopsy-clue-audit">
        <div style={{ fontWeight: 800, fontSize: "0.92rem", marginBottom: "0.5rem" }}>
          Clue Audit ({autopsy.clueAudit.length})
        </div>
        {autopsy.clueAudit.length === 0 ? (
          <div style={{ fontSize: "0.84rem", color: "var(--comic-muted)" }}>
            No world clues defined in this case.
          </div>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.45rem" }}>
            {autopsy.clueAudit.map((clue, cIdx) => {
              const meta = CLUE_STATUS_META[clue.status];
              return (
                <li
                  key={clue.clueId}
                  style={{
                    padding: "0.5rem 0.65rem",
                    border: "1.5px solid #cbd5e1",
                    borderRadius: "10px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.2rem",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 700, fontSize: "0.86rem" }}>
                      Clue {cIdx + 1}: {clue.text}
                    </span>
                    <span
                      className="comic-pill"
                      style={{ background: meta.bg, color: meta.color, fontSize: "0.72rem" }}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "var(--comic-muted)" }}>
                    {clue.reason} · Attached on {clue.attachedOnAttempts} accuse attempt(s)
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Step-by-Step Timeline */}
      <div className="comic-panel-sm" style={{ padding: "0.85rem" }} data-testid="autopsy-steps">
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.4rem", marginBottom: "0.55rem" }}>
          <span style={{ fontWeight: 800, fontSize: "0.92rem" }}>Step-by-Step Replay</span>
          {(autopsy.checkpoints.length > 0 || autopsy.engineErrorCount > 0) && (
            <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--comic-muted)" }}>
              {autopsy.checkpoints.length > 0 ? `Checkpoints: ${autopsy.checkpoints.length}` : ""}
              {autopsy.checkpoints.length > 0 && autopsy.engineErrorCount > 0 ? " · " : ""}
              {autopsy.engineErrorCount > 0 ? `Recovered errors: ${autopsy.engineErrorCount}` : ""}
            </span>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
          {autopsy.steps.map((step, idx) => {
            const isExpanded = expandedSteps[step.stepId] ?? true;
            const watsonRating = ratingByStepId.get(step.stepId);
            const defaultAttemptIdx = Math.max(0, step.events.length - 1);
            const selectedIdx = Math.min(
              defaultAttemptIdx,
              selectedAttemptByStep[step.stepId] ?? defaultAttemptIdx
            );
            const selectedEv = step.events[selectedIdx];
            return (
              <div
                key={step.stepId}
                data-testid={`autopsy-step-${step.stepId}`}
                style={{
                  border: "2px solid #cbd5e1",
                  borderRadius: "12px",
                  padding: "0.7rem",
                  background: "#FFFFFF",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.5rem",
                    marginBottom: isExpanded ? "0.6rem" : 0,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "0.9rem" }}>
                      {idx + 1}. {step.title || COMPONENT_LABELS[step.component] || step.stepId}{" "}
                      <span style={{ fontSize: "0.76rem", color: "var(--comic-muted)" }}>
                        ({COMPONENT_LABELS[step.component] ?? step.component})
                      </span>
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--comic-muted)", marginTop: "0.15rem" }}>
                      Attempts: <strong>{step.attempts}</strong> · Hints: <strong>{step.hintsUsed}</strong>
                      {step.confidence ? (
                        <>
                          {" "}
                          · Confidence: <strong>{step.confidence}</strong>
                        </>
                      ) : null}
                      {step.traps.length > 0 ? (
                        <>
                          {" "}
                          · Traps: <strong>{step.traps.map((tId) => formatTrapLabel(tId, registries)).join(", ")}</strong>
                        </>
                      ) : null}
                      {watsonRating ? (
                        <>
                          {" "}
                          · Watson Co-Play: <strong>{watsonRating}</strong>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="comic-btn"
                    style={{ minHeight: "34px", padding: "0.25rem 0.65rem", fontSize: "0.78rem" }}
                    onClick={() =>
                      setExpandedSteps((prev) => ({
                        ...prev,
                        [step.stepId]: !(prev[step.stepId] ?? true),
                      }))
                    }
                  >
                    {isExpanded ? "Hide board" : "Show board"}
                  </button>
                </div>

                {isExpanded && step.events.length > 1 && (
                  <div
                    role="group"
                    aria-label={`Select attempt for ${step.stepId}`}
                    style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginBottom: "0.55rem" }}
                  >
                    {step.events.map((attemptEv, aIdx) => (
                      <button
                        key={attemptEv.eventId}
                        type="button"
                        data-testid={`autopsy-attempt-${step.stepId}-${aIdx}`}
                        aria-pressed={selectedIdx === aIdx}
                        className="control-btn"
                        style={{
                          fontSize: "0.75rem",
                          background: selectedIdx === aIdx ? "var(--comic-cobalt)" : undefined,
                          color: selectedIdx === aIdx ? "#FFFFFF" : undefined,
                        }}
                        onClick={() =>
                          setSelectedAttemptByStep((prev) => ({
                            ...prev,
                            [step.stepId]: aIdx,
                          }))
                        }
                      >
                        Attempt {aIdx + 1} ({attemptEv.status}
                        {attemptEv.traps.length > 0
                          ? `: ${attemptEv.traps.map((tId) => formatTrapLabel(tId, registries)).join(", ")}`
                          : ""})
                      </button>
                    ))}
                  </div>
                )}

                {isExpanded && renderStepReplay(step, selectedEv)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
