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
  getTeachingPolicy,
  type CaseProgramV1,
  type PlayEvent,
  type VMSnapshot,
} from "@dc/core";
import {
  evaluateProbeOutcome,
  resolveExpectedSurvivors,
  type GridMark,
} from "../assessment/proofCheck.js";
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
      } else if (!action) {
        const wantTrap = scenario.type === "trigger_trap" && !triggeredTrap ? scenario.trapId : undefined;
        let answer: unknown = null;
        let injectedTrap = false;

        if (instr.component === "venn@1") {
          const cfg = CompiledVennConfigSchema.parse(instr.config);
          const assignments: Record<number, string> = {};
          cfg.items.forEach((item, idx) => {
            if (!item.locked && wantTrap && !injectedTrap && item.traps) {
              const badKey = Object.entries(item.traps).find(([, tag]) => tag === wantTrap)?.[0];
              if (badKey) {
                assignments[idx] = badKey;
                injectedTrap = true;
                return;
              }
            }
            assignments[idx] = item.answer;
          });
          answer = { assignments };
        } else if (instr.component === "segment@1") {
          const cfg = CompiledSegmentConfigSchema.parse(instr.config);
          const splits: Record<number, number> = {};
          cfg.items.forEach((item, idx) => {
            if (!item.locked && wantTrap && !injectedTrap && item.traps) {
              const badKey = Object.entries(item.traps).find(([, tag]) => tag === wantTrap)?.[0];
              if (badKey !== undefined) {
                splits[idx] = Number(badKey);
                injectedTrap = true;
                return;
              }
            }
            splits[idx] = item.splitAfter;
          });
          answer = { splits };
        } else if (instr.component === "timeline@1") {
          const cfg = CompiledTimelineConfigSchema.parse(instr.config);
          const placements: Record<string, number> = {};
          cfg.events.forEach((ev) => {
            placements[ev.id] = ev.position;
          });
          if (wantTrap && !injectedTrap) {
            for (const ev of cfg.events) {
              if (ev.locked || !ev.traps) continue;
              const match = Object.entries(ev.traps).find(([posStr, tag]) => {
                if (tag !== wantTrap) return false;
                const posNum = Number(posStr);
                const other = cfg.events.find((o) => o.id !== ev.id && placements[o.id] === posNum);
                return Boolean(other && !other.locked);
              });
              if (match) {
                const badPos = Number(match[0]);
                const other = cfg.events.find((o) => o.id !== ev.id && placements[o.id] === badPos);
                if (other && !other.locked) {
                  placements[other.id] = placements[ev.id]!;
                  placements[ev.id] = badPos;
                  injectedTrap = true;
                  break;
                }
              }
            }
          }
          answer = { placements };
        } else if (instr.component === "grid@1") {
          const cfg = CompiledGridConfigSchema.parse(instr.config);
          const marks: Record<string, GridMark> = {};
          for (const row of cfg.rows) {
            const solCol = cfg.solution[row.id];
            for (const col of cfg.cols) {
              marks[`${row.id}:${col.id}`] = col.id === solCol ? "tick" : "cross";
            }
          }
          if (wantTrap && !injectedTrap && cfg.traps) {
            const cellKey = Object.entries(cfg.traps).find(([, tag]) => tag === wantTrap)?.[0];
            if (cellKey) {
              const [rId] = cellKey.split(":");
              if (rId) {
                for (const col of cfg.cols) {
                  marks[`${rId}:${col.id}`] = `${rId}:${col.id}` === cellKey ? "tick" : "cross";
                }
                injectedTrap = true;
              }
            }
          }
          answer = { marks };
        } else if (instr.component === "suppose@1") {
          const cfg = CompiledSupposeConfigSchema.parse(instr.config);
          let selectedId = cfg.answer;
          if (wantTrap && !injectedTrap && cfg.traps) {
            const badStmt = Object.entries(cfg.traps).find(([, tag]) => tag === wantTrap)?.[0];
            if (badStmt) {
              selectedId = badStmt;
              injectedTrap = true;
            }
          }
          answer = { selectedId };
        } else if (instr.component === "choose@1") {
          const cfg = CompiledChooseConfigSchema.parse(instr.config);
          let selectedOptionId = cfg.answer;
          const validSupportList = cfg.validSupportClues ?? [];
          let supportClueId: string | null = cfg.evidence
            ? (validSupportList[0] ?? null)
            : (validSupportList.find((cid) => state.tools.clues.includes(cid)) ?? null);
          if (wantTrap && !injectedTrap) {
            const badOpt = Object.entries(cfg.traps ?? {}).find(([, tag]) => tag === wantTrap)?.[0];
            if (badOpt) {
              selectedOptionId = badOpt;
              injectedTrap = true;
            } else if (cfg.wrongClueTrap === wantTrap && validSupportList.length > 0) {
              const allPool = [
                ...(cfg.evidence?.map((e) => e.id) ?? []),
                ...state.tools.clues,
              ];
              const wrongClue = allPool.find((id) => !validSupportList.includes(id));
              if (wrongClue) {
                supportClueId = wrongClue;
                injectedTrap = true;
              }
            }
          }
          answer = { selectedOptionId, supportClueId };
        } else if (instr.component === "link@1") {
          const cfg = CompiledLinkConfigSchema.parse(instr.config);
          const edges = cfg.solution.map((e) => ({ from: e.from, to: e.to }));
          if (wantTrap && !injectedTrap && cfg.traps) {
            const trapEdge = Object.entries(cfg.traps).find(([, tag]) => tag === wantTrap)?.[0];
            if (trapEdge) {
              const [from, to] = trapEdge.split("->");
              if (from && to) {
                const unlockedIdx = cfg.solution.findIndex((e) => !e.locked);
                if (unlockedIdx >= 0) {
                  edges[unlockedIdx] = { from, to };
                } else {
                  edges.push({ from, to });
                }
                injectedTrap = true;
              }
            }
          }
          answer = { edges };
        } else if (instr.component === "probe@1") {
          const cfg = CompiledProbeConfigSchema.parse(instr.config);
          const trials: Array<{ settings: Record<string, string>; resultKey: string }> = [];
          let selectedConclusionId = cfg.answer;
          if (wantTrap && !injectedTrap && cfg.unfairTestTrap === wantTrap && cfg.requireFairTest) {
            const confounded = { ...cfg.baseline };
            let changed = 0;
            for (const f of cfg.factors) {
              const alt = f.options.find((o) => o.id !== cfg.baseline[f.id]);
              if (alt) {
                confounded[f.id] = alt.id;
                changed += 1;
              }
              if (changed >= 2) break;
            }
            trials.push({
              settings: confounded,
              resultKey: evaluateProbeOutcome(cfg, confounded),
            });
            injectedTrap = true;
          } else {
            const targetDef = cfg.factors.find((f) => f.id === cfg.targetFactor);
            const altOpt = targetDef?.options.find((o) => o.id !== cfg.baseline[cfg.targetFactor]);
            const fair = altOpt
              ? { ...cfg.baseline, [cfg.targetFactor]: altOpt.id }
              : { ...cfg.baseline };
            trials.push({
              settings: fair,
              resultKey: evaluateProbeOutcome(cfg, fair),
            });
            if (wantTrap && !injectedTrap && cfg.traps) {
              const badConc = Object.entries(cfg.traps).find(([, tag]) => tag === wantTrap)?.[0];
              if (badConc) {
                selectedConclusionId = badConc;
                injectedTrap = true;
              }
            }
          }
          answer = { trials, selectedConclusionId };
        } else if (instr.component === "meter@1") {
          const cfg = CompiledMeterConfigSchema.parse(instr.config);
          const ratings: Record<number, string> = {};
          cfg.items.forEach((item, idx) => {
            if (!item.locked && wantTrap && !injectedTrap && item.traps) {
              const badStop = Object.entries(item.traps).find(([, tag]) => tag === wantTrap)?.[0];
              if (badStop) {
                ratings[idx] = badStop;
                injectedTrap = true;
                return;
              }
            }
            ratings[idx] = item.answer;
          });
          answer = { ratings };
        }
        if (injectedTrap) triggeredTrap = true;
        if (answer !== null) {
          action = {
            type: "SUBMIT_INTERACTION",
            result: {
              status: injectedTrap ? "wrong" : "correct",
              traps: injectedTrap && wantTrap ? [wantTrap] : [],
              answer,
              attempts: (state.interactionState?.attempts ?? 0) + 1,
              hintsUsed: state.interactionState?.hintsUsed ?? 0,
              durationMs: 900,
            },
          };
        }
      }
    } else if (instr.op === "accuse") {
      if (instr.cantTellExpected) {
        if (scenario.type === "wrong_accuse_then_prove" && !triggeredWrongAccuse) {
          triggeredWrongAccuse = true;
          const truthCandidate = program.proofs[instr.unknown]?.answer ?? "__guess__";
          action = {
            type: "SUBMIT_ACCUSE",
            answer: truthCandidate,
            attachedClues: [...state.tools.clues],
            confidence: "guess",
            durationMs: 500,
          };
        } else {
          action = {
            type: "SUBMIT_ACCUSE",
            answer: "cant_tell",
            attachedClues: [...state.tools.clues],
            confidence: "sure",
            durationMs: 700,
          };
        }
      } else {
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

