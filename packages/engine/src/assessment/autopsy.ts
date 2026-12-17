import {
  CompiledChooseConfigSchema,
  CompiledClassifyConfigSchema,
  CompiledEliminateConfigSchema,
  CompiledGridConfigSchema,
  CompiledLinkConfigSchema,
  CompiledMeterConfigSchema,
  CompiledProbeConfigSchema,
  CompiledSegmentConfigSchema,
  CompiledSupposeConfigSchema,
  CompiledTimelineConfigSchema,
  CompiledVennConfigSchema,
  type CaseProgramV1,
  type Instruction,
  type PlayEvent,
} from "@dc/core";
import { resolveExpectedSurvivors } from "./proofCheck.js";

export type ClueAuditStatus = "used_in_proof" | "over_relied" | "ignored" | "not_needed";

export interface ClueAuditItem {
  clueId: string;
  text: string;
  source: string;
  status: ClueAuditStatus;
  reason: string;
  attachedOnAttempts: number;
}

export interface ReplayStepSummary {
  stepId: string;
  pc: number;
  op: "interact" | "accuse";
  component: string;
  title: string;
  attempts: number;
  hintsUsed: number;
  traps: string[];
  finalStatus: PlayEvent["status"];
  proofStatus?: PlayEvent["proofStatus"];
  confidence?: PlayEvent["confidence"];
  playerAnswer: unknown;
  correctAnswer: unknown;
  attachedClues: string[];
  events: PlayEvent[];
}

export interface WatsonRatingEntry {
  stepId: string;
  rating: "clear" | "needs_work";
  timestamp: string;
}

export interface ReasoningAutopsy {
  caseId: string;
  caseVersion: string;
  profileId: string;
  steps: ReplayStepSummary[];
  clueAudit: ClueAuditItem[];
  watsonInterceptCount: number;
  wrongAccuseCount: number;
  watsonRatings: WatsonRatingEntry[];
  totalDurationMs: number;
}

export interface ReplayPlaythroughOptions {
  profileId?: string;
}

function compareTimestampThenIndex(
  a: { ev: PlayEvent; idx: number },
  b: { ev: PlayEvent; idx: number }
): number {
  const ta = Date.parse(a.ev.timestamp);
  const tb = Date.parse(b.ev.timestamp);
  const va = Number.isFinite(ta) ? ta : -Infinity;
  const vb = Number.isFinite(tb) ? tb : -Infinity;
  return va - vb || a.idx - b.idx;
}

function sliceLatestRunEvents(
  program: CaseProgramV1,
  events: readonly PlayEvent[],
  profileId?: string
): { profileId: string; latestRunEvents: PlayEvent[] } {
  const matchingCase = events.filter((ev) => ev.caseId === program.header.id);
  const targetProfile = profileId ?? matchingCase[0]?.profileId ?? "default";
  const ordered = matchingCase
    .filter((ev) => ev.profileId === targetProfile)
    .map((ev, idx) => ({ ev, idx }))
    .sort(compareTimestampThenIndex)
    .map((x) => x.ev);

  if (ordered.length === 0) {
    return { profileId: targetProfile, latestRunEvents: [] };
  }

  // Segment runs when any step restarts with attempts <= previously observed attempts
  let runStart = 0;
  const stepMaxAttempts = new Map<string, number>();
  ordered.forEach((ev, idx) => {
    if (ev.eventKind === "watson_coplay") return;
    const prevAttempts = stepMaxAttempts.get(ev.stepId);
    if (prevAttempts !== undefined && ev.attempts <= prevAttempts) {
      runStart = idx;
      stepMaxAttempts.clear();
    }
    stepMaxAttempts.set(ev.stepId, Math.max(stepMaxAttempts.get(ev.stepId) ?? 0, ev.attempts));
  });

  return {
    profileId: targetProfile,
    latestRunEvents: ordered.slice(runStart),
  };
}

function resolveCorrectAnswer(instr: Instruction, program: CaseProgramV1): unknown {
  const str = (key: string): string => program.strings[key] ?? key;

  if (instr.op === "accuse") {
    const spec = program.proofs[instr.unknown];
    if (!spec) return null;
    return {
      answer: instr.cantTellExpected ? "cant_tell" : spec.answer,
      proofSets: instr.cantTellExpected ? [] : spec.sets,
    };
  }

  if (instr.op !== "interact") return null;

  switch (instr.component) {
    case "classify@1": {
      const cfg = CompiledClassifyConfigSchema.parse(instr.config);
      return cfg.items.map((it) => ({ text: str(it.textKey), answer: it.answer }));
    }
    case "venn@1": {
      const cfg = CompiledVennConfigSchema.parse(instr.config);
      return cfg.items.map((it) => ({ text: str(it.textKey), answer: it.answer }));
    }
    case "segment@1": {
      const cfg = CompiledSegmentConfigSchema.parse(instr.config);
      return cfg.items.map((it) => ({
        tokens: it.tokenKeys.map(str),
        splitAfter: it.splitAfter,
      }));
    }
    case "timeline@1": {
      const cfg = CompiledTimelineConfigSchema.parse(instr.config);
      return cfg.events.map((ev) => ({
        id: ev.id,
        text: str(ev.textKey),
        position: ev.position,
      }));
    }
    case "grid@1": {
      const cfg = CompiledGridConfigSchema.parse(instr.config);
      return cfg.solution;
    }
    case "suppose@1": {
      const cfg = CompiledSupposeConfigSchema.parse(instr.config);
      const ans = cfg.statements.find((s) => s.id === cfg.answer);
      return { id: cfg.answer, text: ans ? str(ans.textKey) : cfg.answer };
    }
    case "eliminate@1": {
      const cfg = CompiledEliminateConfigSchema.parse(instr.config);
      if (!program.world) return { survivors: cfg.expectedSurvivors ?? [] };
      return { survivors: resolveExpectedSurvivors(cfg, program.world) };
    }
    case "choose@1": {
      const cfg = CompiledChooseConfigSchema.parse(instr.config);
      const ans = cfg.options.find((o) => o.id === cfg.answer);
      return {
        answer: cfg.answer,
        text: ans ? str(ans.textKey) : cfg.answer,
        validSupportClues: cfg.validSupportClues ?? [],
      };
    }
    case "link@1": {
      const cfg = CompiledLinkConfigSchema.parse(instr.config);
      return cfg.solution.map((e) => ({ from: e.from, to: e.to }));
    }
    case "probe@1": {
      const cfg = CompiledProbeConfigSchema.parse(instr.config);
      const ans = cfg.conclusions.find((c) => c.id === cfg.answer);
      return {
        targetFactor: cfg.targetFactor,
        answer: cfg.answer,
        text: ans ? str(ans.textKey) : cfg.answer,
      };
    }
    case "meter@1": {
      const cfg = CompiledMeterConfigSchema.parse(instr.config);
      return cfg.items.map((it) => ({
        text: str(it.textKey),
        answer: it.answer,
        acceptedStops: it.acceptedStops ?? [],
      }));
    }
    default:
      return null;
  }
}

function findProgramInstruction(
  program: CaseProgramV1,
  pc: number,
  stepId: string
): Instruction | undefined {
  const byPc = program.program[pc];
  if (byPc && (byPc.op === "interact" || byPc.op === "accuse") && byPc.id === stepId) {
    return byPc;
  }
  return program.program.find(
    (ins) => (ins.op === "interact" || ins.op === "accuse") && ins.id === stepId
  );
}

function resolveStepTitle(instr: Instruction | undefined, program: CaseProgramV1, fallbackId: string): string {
  if (!instr) return fallbackId;
  if (instr.op === "accuse") {
    return program.strings[instr.questionKey] ?? fallbackId;
  }
  if (instr.op === "interact") {
    const promptKey = instr.config["promptKey"];
    if (typeof promptKey === "string") {
      return program.strings[promptKey] ?? fallbackId;
    }
    return `${instr.component} (${instr.id})`;
  }
  return fallbackId;
}

/**
 * Deterministically replays the latest run of a case from PlayEvents + CaseProgram (`EN-07`, `PC-06`).
 */
export function replayPlaythrough(
  program: CaseProgramV1,
  events: readonly PlayEvent[],
  options: ReplayPlaythroughOptions = {}
): ReplayStepSummary[] {
  const { latestRunEvents } = sliceLatestRunEvents(program, events, options.profileId);
  const grouped = new Map<string, PlayEvent[]>();

  for (const ev of latestRunEvents) {
    if (ev.eventKind === "watson_coplay") continue;
    const key = `${ev.pc}:${ev.stepId}`;
    const bucket = grouped.get(key) ?? [];
    bucket.push(ev);
    grouped.set(key, bucket);
  }

  const steps: ReplayStepSummary[] = [];
  for (const stepEvents of grouped.values()) {
    const lastEv = stepEvents[stepEvents.length - 1];
    if (!lastEv) continue;
    const instr = findProgramInstruction(program, lastEv.pc, lastEv.stepId);
    const op: "interact" | "accuse" =
      instr?.op === "accuse" || lastEv.eventKind === "accuse" ? "accuse" : "interact";
    const component = instr?.op === "interact" ? instr.component : "accuse@1";

    const uniqueTraps: string[] = [];
    const seenTraps = new Set<string>();
    for (const ev of stepEvents) {
      for (const t of ev.traps) {
        if (!seenTraps.has(t)) {
          seenTraps.add(t);
          uniqueTraps.push(t);
        }
      }
    }

    const ansObj = lastEv.answer as { attachedClues?: string[] } | undefined;
    const attachedClues = lastEv.attachedClues ?? ansObj?.attachedClues ?? [];

    steps.push({
      stepId: lastEv.stepId,
      pc: lastEv.pc,
      op,
      component,
      title: resolveStepTitle(instr, program, lastEv.stepId),
      attempts: lastEv.attempts,
      hintsUsed: Math.max(...stepEvents.map((e) => e.hintsUsed)),
      traps: uniqueTraps,
      finalStatus: lastEv.status,
      ...(lastEv.proofStatus !== undefined ? { proofStatus: lastEv.proofStatus } : {}),
      ...(lastEv.confidence !== undefined ? { confidence: lastEv.confidence } : {}),
      playerAnswer: lastEv.answer ?? null,
      correctAnswer: instr ? resolveCorrectAnswer(instr, program) : null,
      attachedClues: [...attachedClues],
      events: stepEvents,
    });
  }

  return steps;
}

/**
 * Computes Reasoning Autopsy (`TA-11`): step replay, clue usage classification, and Watson co-play notes.
 */
export function buildReasoningAutopsy(
  program: CaseProgramV1,
  events: readonly PlayEvent[],
  options: ReplayPlaythroughOptions = {}
): ReasoningAutopsy {
  const { profileId, latestRunEvents } = sliceLatestRunEvents(program, events, options.profileId);
  const steps = replayPlaythrough(program, latestRunEvents, { profileId });

  const watsonRatingByStep = new Map<string, WatsonRatingEntry>();
  let watsonInterceptCount = 0;
  let wrongAccuseCount = 0;
  let totalDurationMs = 0;

  for (const ev of latestRunEvents) {
    if (ev.eventKind === "watson_coplay" && ev.watsonRating) {
      watsonRatingByStep.set(ev.stepId, {
        stepId: ev.stepId,
        rating: ev.watsonRating,
        timestamp: ev.timestamp,
      });
      continue;
    }
    totalDurationMs += ev.durationMs;
    if (ev.proofStatus === "right_unproved") watsonInterceptCount += 1;
    if (ev.proofStatus === "wrong" && ev.status === "wrong") wrongAccuseCount += 1;
    if (ev.watsonRating && ev.eventKind !== "watson_coplay") {
      watsonRatingByStep.set(ev.stepId, {
        stepId: ev.stepId,
        rating: ev.watsonRating,
        timestamp: ev.timestamp,
      });
    }
  }
  const watsonRatings = [...watsonRatingByStep.values()];

  const clueAttachmentCounts = new Map<string, number>();
  const accuseSteps = steps.filter((s) => s.op === "accuse");
  for (const step of accuseSteps) {
    for (const ev of step.events) {
      const evClues =
        ev.attachedClues ?? ((ev.answer as { attachedClues?: string[] } | undefined)?.attachedClues ?? []);
      for (const cid of evClues) {
        clueAttachmentCounts.set(cid, (clueAttachmentCounts.get(cid) ?? 0) + 1);
      }
    }
  }

  const nonCantTellAccuseSteps = accuseSteps.filter((step) => {
    const instr = findProgramInstruction(program, step.pc, step.stepId);
    return !(instr?.op === "accuse" && instr.cantTellExpected);
  });
  const finalAccuse =
    nonCantTellAccuseSteps[nonCantTellAccuseSteps.length - 1] ??
    accuseSteps[accuseSteps.length - 1];
  const finalAttachedSet = new Set(finalAccuse?.attachedClues ?? []);

  const targetAccuseInstr = finalAccuse
    ? findProgramInstruction(program, finalAccuse.pc, finalAccuse.stepId)
    : undefined;
  const activeProofSets =
    targetAccuseInstr?.op === "accuse" && !targetAccuseInstr.cantTellExpected
      ? (program.proofs[targetAccuseInstr.unknown]?.sets ?? [])
      : [];

  const anyProofClueSet = new Set(activeProofSets.flat());
  const requiredInAllSets = new Set<string>();
  if (activeProofSets.length > 0) {
    for (const cid of activeProofSets[0] ?? []) {
      if (activeProofSets.every((s) => s.includes(cid))) {
        requiredInAllSets.add(cid);
      }
    }
  }

  const worldClues = program.world?.clues ?? {};
  const revealedInProgram: string[] = [];
  for (const ins of program.program) {
    if (ins.op === "clue.add" && !revealedInProgram.includes(ins.clueId)) {
      revealedInProgram.push(ins.clueId);
    }
  }
  for (const cid of clueAttachmentCounts.keys()) {
    if (!revealedInProgram.includes(cid)) revealedInProgram.push(cid);
  }

  const clueAudit: ClueAuditItem[] = revealedInProgram.map((clueId) => {
    const clueDef = worldClues[clueId];
    const text = clueDef ? (program.strings[clueDef.textKey] ?? clueId) : clueId;
    const source = clueDef?.source ?? "object";
    const attachedCount = clueAttachmentCounts.get(clueId) ?? 0;

    let status: ClueAuditStatus;
    let reason: string;

    if (activeProofSets.length === 0) {
      status = attachedCount > 1 && !finalAttachedSet.has(clueId) ? "over_relied" : "not_needed";
      reason =
        status === "over_relied"
          ? "Attached repeatedly even though a unique conclusion was not yet provable."
          : "Context clue in a case with no final proving clue set.";
    } else if (finalAttachedSet.has(clueId) && anyProofClueSet.has(clueId)) {
      status = "used_in_proof";
      reason = "Attached cleanly to justify the proved conclusion.";
    } else if (!finalAttachedSet.has(clueId) && requiredInAllSets.has(clueId)) {
      status = "ignored";
      reason = "Required by every valid proof set but left off the accusation.";
    } else if (attachedCount >= 2 && !anyProofClueSet.has(clueId)) {
      status = "over_relied";
      reason = "Leaned on repeatedly in accusations without belonging to a minimal proof set.";
    } else if (finalAttachedSet.has(clueId) && !anyProofClueSet.has(clueId)) {
      status = "over_relied";
      reason = "Attached to the accusation even though it was not needed to prove the answer.";
    } else if (anyProofClueSet.has(clueId) && finalAccuse?.proofStatus === "proved") {
      status = "not_needed";
      reason = "Part of an alternative proof set while another valid proof set was used.";
    } else if (anyProofClueSet.has(clueId)) {
      status = "ignored";
      reason = "Needed by a valid proof set while the final accusation remained unproved.";
    } else {
      status = "not_needed";
      reason = "Background clue helpful for eliminating suspects but outside the minimal proof.";
    }

    return {
      clueId,
      text,
      source,
      status,
      reason,
      attachedOnAttempts: attachedCount,
    };
  });

  return {
    caseId: program.header.id,
    caseVersion: program.header.version,
    profileId,
    steps,
    clueAudit,
    watsonInterceptCount,
    wrongAccuseCount,
    watsonRatings,
    totalDurationMs,
  };
}
