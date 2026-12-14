import {
  CompiledClassifyConfigSchema,
  CompiledEliminateConfigSchema,
  getTeachingPolicy,
  type CaseProgramV1,
  type PlayEvent,
  type VMSnapshot,
} from "@dc/core";
import { resolveExpectedSurvivors } from "../assessment/proofCheck.js";
import {
  deserializeSnapshot,
  initVM,
  reduceVM,
  serializeSnapshot,
  type VMAction,
  type VMEffect,
} from "../vm/stepVm.js";

export type BotScenario =
  | { type: "happy_path" }
  | { type: "trigger_trap"; trapId: string }
  | { type: "unproved_accuse_then_prove" }
  | { type: "wrong_accuse_then_prove" }
  | { type: "use_all_hints" };

export interface BotRunOptions {
  profileId?: string;
  snapshotRoundTripEveryStep?: boolean;
  maxSteps?: number;
}

export interface BotRunResult {
  finalState: VMSnapshot;
  events: PlayEvent[];
  effects: VMEffect[];
  stepsExecuted: number;
}

function buildClassifyAssignments(
  config: ReturnType<typeof CompiledClassifyConfigSchema.parse>,
  trapId?: string
): Record<number, string> {
  const assignments: Record<number, string> = {};
  let injectedTrap = false;

  config.items.forEach((item, idx) => {
    if (item.locked) {
      assignments[idx] = item.answer;
      return;
    }
    if (trapId && !injectedTrap && item.traps) {
      const picked = Object.entries(item.traps).find(([, tag]) => tag === trapId)?.[0];
      if (picked) {
        assignments[idx] = picked;
        injectedTrap = true;
        return;
      }
    }
    assignments[idx] = item.answer;
  });

  return assignments;
}

/**
 * Deterministic playthrough bot that solves or deliberately tests trap/hint/proof paths
 * directly against a compiled `.case.json` program (`EN-04`, `CC-11`).
 */
export function runBotPlaythrough(
  program: CaseProgramV1,
  scenario: BotScenario,
  options: BotRunOptions = {}
): BotRunResult {
  const profileId = options.profileId ?? "bot";
  const roundTrip = options.snapshotRoundTripEveryStep ?? false;
  const maxSteps = options.maxSteps ?? 200;
  const policy = getTeachingPolicy(program.header.rank);

  let stepSeq = 0;
  const fixedClock = {
    nowMs: () => 1_700_000_000_000 + stepSeq * 100,
    nowIso: () => new Date(1_700_000_000_000 + stepSeq * 100).toISOString(),
  };
  let eventSeq = 0;
  const deps = {
    clock: fixedClock,
    nextEventId: () => `bot_evt_${++eventSeq}`,
  };

  const initial = initVM({ profileId, program, policy, deps });
  let state = roundTrip ? deserializeSnapshot(serializeSnapshot(initial.state)) : initial.state;
  const events: PlayEvent[] = [];
  const effects: VMEffect[] = [...initial.effects];

  let triggeredTrap = false;
  let triggeredUnproved = false;
  let triggeredWrongAccuse = false;
  let usedAllHints = false;
  let steps = 0;

  while (!state.completed && steps < maxSteps) {
    stepSeq += 1;
    steps += 1;
    const instr = program.program[state.pc];
    if (!instr) break;

    let action: VMAction | null = null;
    if (
      instr.op === "say" ||
      instr.op === "narrate" ||
      instr.op === "wait" ||
      instr.op === "feedback" ||
      instr.op === "card.award" ||
      instr.op === "carry"
    ) {
      action = { type: "ADVANCE" };
    } else if (instr.op === "choice") {
      action = { type: "SELECT_CHOICE", optionIndex: 0 };
    } else if (instr.op === "interact" && instr.mode === "demo") {
      action = { type: "COMPLETE_DEMO" };
    } else if (instr.op === "interact" && instr.mode === "play") {
      if (scenario.type === "use_all_hints" && !usedAllHints) {
        if ((state.interactionState?.hintsUsed ?? 0) < instr.hints.length) {
          action = { type: "REQUEST_HINT" };
        } else {
          usedAllHints = true;
        }
      }

      if (!action && instr.component === "classify@1") {
        const cfg = CompiledClassifyConfigSchema.parse(instr.config);
        const wantTrap = scenario.type === "trigger_trap" && !triggeredTrap ? scenario.trapId : undefined;
        if (wantTrap) triggeredTrap = true;
        const assignments = buildClassifyAssignments(cfg, wantTrap);
        action = {
          type: "SUBMIT_INTERACTION",
          result: {
            status: wantTrap ? "wrong" : "correct",
            traps: wantTrap ? [wantTrap] : [],
            answer: { assignments },
            attempts: (state.interactionState?.attempts ?? 0) + 1,
            hintsUsed: state.interactionState?.hintsUsed ?? 0,
            durationMs: 1200,
          },
        };
      } else if (!action && instr.component === "eliminate@1" && program.world) {
        const cfg = CompiledEliminateConfigSchema.parse(instr.config);
        const entities = Object.keys(program.world.collections[cfg.cards] ?? {});
        const expected = new Set(resolveExpectedSurvivors(cfg, program.world));
        const eliminated = entities.filter((id) => !expected.has(id));
        action = {
          type: "SUBMIT_INTERACTION",
          result: {
            status: "correct",
            traps: [],
            answer: { eliminated },
            attempts: (state.interactionState?.attempts ?? 0) + 1,
            hintsUsed: state.interactionState?.hintsUsed ?? 0,
            durationMs: 900,
          },
        };
      }
    } else if (instr.op === "accuse") {
      const proof = program.proofs[instr.unknown];
      if (!proof) break;

      if (scenario.type === "wrong_accuse_then_prove" && !triggeredWrongAccuse) {
        triggeredWrongAccuse = true;
        const wrongCandidate =
          Object.keys(program.world?.collections[program.world.unknowns[instr.unknown]?.one_of ?? ""] ?? {})
            .find((id) => id !== proof.answer) ?? "__wrong__";
        action = {
          type: "SUBMIT_ACCUSE",
          answer: wrongCandidate,
          attachedClues: [...(proof.sets[0] ?? [])],
          confidence: "guess",
          durationMs: 500,
        };
      } else if (scenario.type === "unproved_accuse_then_prove" && !triggeredUnproved) {
        triggeredUnproved = true;
        action = {
          type: "SUBMIT_ACCUSE",
          answer: proof.answer,
          attachedClues: (proof.sets[0] ?? []).slice(0, 1),
          confidence: "think",
          durationMs: 600,
        };
      } else {
        action = {
          type: "SUBMIT_ACCUSE",
          answer: proof.answer,
          attachedClues: [...(proof.sets[0] ?? [])],
          confidence: "sure",
          durationMs: 1100,
        };
      }
    }

    if (!action) {
      throw new Error(`Bot stuck at pc=${state.pc} op=${instr.op}`);
    }

    const stepResult = reduceVM(state, action, program, policy, deps);
    state = roundTrip
      ? deserializeSnapshot(serializeSnapshot(stepResult.state))
      : stepResult.state;
    effects.push(...stepResult.effects);
    for (const eff of stepResult.effects) {
      if (eff.type === "EMIT_EVENT") events.push(eff.event);
    }
  }

  return {
    finalState: state,
    events,
    effects,
    stepsExecuted: steps,
  };
}

