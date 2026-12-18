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
  VMSnapshotSchema,
  evaluateVmCondition,
  evaluateVmValue,
  parseVmCondition,
  type Beat,
  type CaseProgramV1,
  type ClockPort,
  type ConfidenceLevelSchema,
  type Instruction,
  type InteractionResult,
  type LoggerPort,
  type PlayEvent,
  type TeachingPolicy,
  type VMSnapshot,
  noopLogger,
  systemClock,
} from "@dc/core";
import type { z } from "zod";
import { buildPlayEvent } from "../assessment/eventLog.js";
import {
  evaluateChoose,
  evaluateClassify,
  evaluateEliminate,
  evaluateGrid,
  evaluateLink,
  evaluateMeter,
  evaluateProbe,
  evaluateProbeOutcome,
  evaluateSegment,
  evaluateSuppose,
  evaluateTimeline,
  evaluateVenn,
  isFairProbeTrial,
  resolveEliminateTraps,
  resolveExpectedSurvivors,
  verifyProof,
  type ClassifyEvalResult,
  type GridMark,
} from "../assessment/proofCheck.js";

export type ConfidenceLevel = z.output<typeof ConfidenceLevelSchema>;

export const ENGINE_VERSION = "0.1.0";
const MAX_SILENT_STEPS = 64;

export type VMEffect =
  | { type: "SPEAK"; textKey: string; actor?: string }
  | { type: "EMIT_EVENT"; event: PlayEvent }
  | { type: "AWARD_CARD"; unitId: string; caseId: string }
  | { type: "ENQUEUE_CARRY"; textKey: string; caseId: string }
  | { type: "CASE_COMPLETED"; caseId: string };

export interface VMDeps {
  clock?: ClockPort;
  logger?: LoggerPort;
  nextEventId?: () => string;
}

export type VMAction =
  | { type: "ADVANCE" }
  | { type: "COMPLETE_DEMO" }
  | { type: "SELECT_CHOICE"; optionIndex: number }
  | { type: "UPDATE_DRAFT"; draft: unknown }
  | { type: "REQUEST_HINT" }
  | { type: "SUBMIT_INTERACTION"; result: InteractionResult }
  | {
      type: "SUBMIT_ACCUSE";
      answer: string;
      attachedClues: string[];
      confidence?: ConfidenceLevel;
      durationMs?: number;
      watsonRating?: "clear" | "needs_work";
    }
  | {
      type: "LOG_WATSON_RATING";
      stepId: string;
      rating: "clear" | "needs_work";
      assesses?: readonly string[];
    }
  | { type: "JUMP_TO_LABEL"; label: string }
  | { type: "REPLAY_LAST_INTERACTION" }
  | { type: "RECOVER_TO_SAFE_PC" };

export interface VMTransitionResult {
  state: VMSnapshot;
  effects: VMEffect[];
}

interface ResolvedDeps {
  clock: ClockPort;
  logger: LoggerPort;
  nextEventId: () => string;
}

function resolveDeps(deps?: VMDeps, eventCounterSeed = 0): ResolvedDeps {
  let seq = eventCounterSeed;
  const clock = deps?.clock ?? systemClock;
  return {
    clock,
    logger: deps?.logger ?? noopLogger,
    nextEventId:
      deps?.nextEventId ??
      (() => {
        seq += 1;
        return `evt_${clock.nowMs()}_${seq}`;
      }),
  };
}

function parseSemverTuple(raw: string): [number, number, number] | null {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/.exec(raw.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function cmpTuple(a: [number, number, number], b: [number, number, number]): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] - b[1];
  return a[2] - b[2];
}

/**
 * Pure SemVer compatibility check used by L1 Pack Loader (`EN-01`).
 */
export function isEngineVersionCompatible(range: string, currentVersion = ENGINE_VERSION): boolean {
  const cur = parseSemverTuple(currentVersion);
  if (!cur) return false;
  const trimmed = range.trim();
  if (trimmed === "*" || trimmed === "latest") return true;

  if (trimmed.startsWith("^")) {
    const req = parseSemverTuple(trimmed.slice(1));
    if (!req) return false;
    if (cmpTuple(cur, req) < 0) return false;
    if (req[0] > 0) return cur[0] === req[0];
    if (req[1] > 0) return cur[0] === 0 && cur[1] === req[1];
    return cur[0] === 0 && cur[1] === 0 && cur[2] === req[2];
  }

  if (trimmed.startsWith("~")) {
    const req = parseSemverTuple(trimmed.slice(1));
    if (!req) return false;
    return cur[0] === req[0] && cur[1] === req[1] && cur[2] >= req[2];
  }

  if (trimmed.startsWith(">=")) {
    const req = parseSemverTuple(trimmed.slice(2));
    if (!req) return false;
    return cmpTuple(cur, req) >= 0;
  }

  const exact = parseSemverTuple(trimmed);
  if (!exact) return false;
  return cmpTuple(cur, exact) === 0;
}

export function serializeSnapshot(snapshot: VMSnapshot): string {
  return JSON.stringify(snapshot);
}

export function deserializeSnapshot(json: string): VMSnapshot {
  return VMSnapshotSchema.parse(JSON.parse(json));
}

function createInitialDraft(instr: Instruction): unknown {
  if (instr.op === "interact") {
    if (instr.component === "classify@1" || instr.component === "venn@1") {
      const cfg =
        instr.component === "classify@1"
          ? CompiledClassifyConfigSchema.parse(instr.config)
          : CompiledVennConfigSchema.parse(instr.config);
      const assignments: Record<number, string> = {};
      cfg.items.forEach((item, idx) => {
        if (item.locked) {
          assignments[idx] = item.answer;
        }
      });
      return { assignments };
    }
    if (instr.component === "segment@1") {
      const cfg = CompiledSegmentConfigSchema.parse(instr.config);
      const splits: Record<number, number> = {};
      cfg.items.forEach((item, idx) => {
        if (item.locked) {
          splits[idx] = item.splitAfter;
        }
      });
      return { splits };
    }
    if (instr.component === "timeline@1") {
      const cfg = CompiledTimelineConfigSchema.parse(instr.config);
      const placements: Record<string, number> = {};
      cfg.events.forEach((ev) => {
        if (ev.locked) {
          placements[ev.id] = ev.position;
        }
      });
      return { placements };
    }
    if (instr.component === "grid@1") {
      const cfg = CompiledGridConfigSchema.parse(instr.config);
      const marks: Record<string, GridMark> = {};
      for (const given of cfg.givens ?? []) {
        marks[`${given.row}:${given.col}`] = given.value;
      }
      return { marks };
    }
    if (instr.component === "suppose@1") {
      return { selectedId: null as string | null };
    }
    if (instr.component === "choose@1") {
      return { selectedOptionId: null as string | null, supportClueId: null as string | null };
    }
    if (instr.component === "link@1") {
      const cfg = CompiledLinkConfigSchema.parse(instr.config);
      return {
        edges: cfg.solution
          .filter((e) => e.locked)
          .map((e) => ({ from: e.from, to: e.to })),
      };
    }
    if (instr.component === "probe@1") {
      const cfg = CompiledProbeConfigSchema.parse(instr.config);
      return {
        currentSettings: { ...cfg.baseline },
        trials: [] as Array<{
          settings: Record<string, string>;
          resultKey: string;
          changedFactors: string[];
        }>,
        selectedConclusionId: null as string | null,
      };
    }
    if (instr.component === "meter@1") {
      const cfg = CompiledMeterConfigSchema.parse(instr.config);
      const ratings: Record<number, string> = {};
      cfg.items.forEach((item, idx) => {
        if (item.locked) {
          ratings[idx] = item.answer;
        }
      });
      return { ratings };
    }
    if (instr.component === "eliminate@1") {
      return { eliminated: [] as string[] };
    }
    return {};
  }
  if (instr.op === "accuse") {
    return {
      selectedAnswer: null as string | null,
      attachedClues: [] as string[],
      ...(instr.confidence ? { confidence: "think" as ConfidenceLevel } : {}),
    };
  }
  return null;
}

function computeNextSafeReturnPc(
  program: CaseProgramV1,
  currentPc: number,
  currentSafePc: number,
  prevBeat: Beat | undefined
): number {
  const entry = program.sourceMap[String(currentPc)];
  if (!entry) return currentSafePc;
  if (prevBeat !== entry.beat) {
    return currentPc;
  }
  return currentSafePc;
}

/**
 * Finds the next safe forward program counter past the crashing instruction or beat (`EN-20`).
 */
function computeForwardSafePc(program: CaseProgramV1, currentPc: number): number {
  const curInstr = program.program[currentPc];
  if (curInstr && (curInstr.op === "interact" || curInstr.op === "accuse")) {
    const afterPc = program.labels[`__after_${curInstr.id}`];
    if (afterPc !== undefined && afterPc > currentPc) {
      return afterPc;
    }
  }

  const candidateLabels = Object.entries(program.labels)
    .filter(([lbl, pc]) => pc > currentPc && !lbl.startsWith("__retry_") && !/^__branch_.*_(?:wrong|trap_)/.test(lbl))
    .map(([, pc]) => pc)
    .sort((a, b) => a - b);
  if (candidateLabels.length > 0 && candidateLabels[0] !== undefined) {
    return candidateLabels[0];
  }

  const curBeat = program.sourceMap[String(currentPc)]?.beat;
  for (let i = currentPc + 1; i < program.program.length; i++) {
    const beat = program.sourceMap[String(i)]?.beat;
    const op = program.program[i]?.op;
    if ((curBeat !== undefined && beat !== undefined && beat !== curBeat) || op === "end") {
      return i;
    }
  }

  const endIdx = program.program.findIndex((ins, idx) => idx > currentPc && ins.op === "end");
  if (endIdx >= 0) return endIdx;
  return Math.max(0, Math.min(program.program.length - 1, currentPc + 1));
}

function runUntilBlocking(
  initialState: VMSnapshot,
  program: CaseProgramV1,
  deps: ResolvedDeps,
  initialPrevBeat: Beat | undefined
): VMTransitionResult {
  let state: VMSnapshot = initialState;
  const effects: VMEffect[] = [];
  let silentCount = 0;
  let lastBeat = initialPrevBeat;

  while (silentCount < MAX_SILENT_STEPS) {
    const instr = program.program[state.pc];
    if (!instr) {
      deps.logger.error("vm", `Program counter ${state.pc} out of bounds`, { caseId: state.caseId });
      return {
        state: { ...state, completed: true },
        effects: [...effects, { type: "CASE_COMPLETED", caseId: state.caseId }],
      };
    }

    const curBeat = program.sourceMap[String(state.pc)]?.beat;
    const safeReturnPc = computeNextSafeReturnPc(program, state.pc, state.safeReturnPc, lastBeat);
    if (safeReturnPc !== state.safeReturnPc) {
      state = { ...state, safeReturnPc };
    }
    if (curBeat !== undefined) {
      lastBeat = curBeat;
    }

    switch (instr.op) {
      case "scene.set": {
        state = {
          ...state,
          pc: state.pc + 1,
          stage: { ...state.stage, sceneId: instr.sceneId },
        };
        silentCount++;
        break;
      }
      case "actor.enter": {
        const actors = {
          ...state.stage.actors,
          [instr.actor]: { slot: instr.slot, pose: instr.pose ?? "neutral" },
        };
        state = { ...state, pc: state.pc + 1, stage: { ...state.stage, actors } };
        silentCount++;
        break;
      }
      case "actor.exit": {
        const actors = { ...state.stage.actors };
        delete actors[instr.actor];
        state = { ...state, pc: state.pc + 1, stage: { ...state.stage, actors } };
        silentCount++;
        break;
      }
      case "actor.pose": {
        const existing = state.stage.actors[instr.actor];
        const actors = {
          ...state.stage.actors,
          [instr.actor]: { slot: existing?.slot ?? "left", pose: instr.pose },
        };
        state = { ...state, pc: state.pc + 1, stage: { ...state.stage, actors } };
        silentCount++;
        break;
      }
      case "tool.grant": {
        const unlocked = state.tools.unlocked.includes(instr.tool)
          ? state.tools.unlocked
          : [...state.tools.unlocked, instr.tool];
        state = { ...state, pc: state.pc + 1, tools: { ...state.tools, unlocked } };
        silentCount++;
        break;
      }
      case "clue.add": {
        const clues = state.tools.clues.includes(instr.clueId)
          ? state.tools.clues
          : [...state.tools.clues, instr.clueId];
        state = { ...state, pc: state.pc + 1, tools: { ...state.tools, clues } };
        silentCount++;
        break;
      }
      case "note.add": {
        const already = state.tools.notes.some((n) => n.id === instr.id);
        const notes = already
          ? state.tools.notes
          : [
              ...state.tools.notes,
              {
                id: instr.id,
                textKey: instr.textKey,
                ...(instr.fixed !== undefined ? { fixed: instr.fixed } : {}),
              },
            ];
        state = { ...state, pc: state.pc + 1, tools: { ...state.tools, notes } };
        silentCount++;
        break;
      }
      case "set": {
        const val = evaluateVmValue(instr.expr, {
          vars: state.vars,
          last: state.lastResult,
        });
        const vars =
          val !== undefined ? { ...state.vars, [instr.name]: val } : { ...state.vars };
        state = { ...state, pc: state.pc + 1, vars };
        silentCount++;
        break;
      }
      case "if": {
        const matched = evaluateVmCondition(parseVmCondition(instr.condition), {
          vars: state.vars,
          last: state.lastResult,
        });
        const targetPc = program.labels[instr.goto];
        state = {
          ...state,
          pc: matched && targetPc !== undefined ? targetPc : state.pc + 1,
        };
        silentCount++;
        break;
      }
      case "goto": {
        const targetPc = program.labels[instr.to];
        if (targetPc === undefined) {
          deps.logger.error("vm", `Unknown label '${instr.to}' in goto`, { pc: state.pc });
          return { state: { ...state, completed: true }, effects };
        }
        state = { ...state, pc: targetPc };
        silentCount++;
        break;
      }
      case "call": {
        const targetPc = program.labels[instr.to];
        if (targetPc === undefined) {
          deps.logger.error("vm", `Unknown label '${instr.to}' in call`, { pc: state.pc });
          return { state: { ...state, completed: true }, effects };
        }
        state = {
          ...state,
          pc: targetPc,
          callStack: [...state.callStack, state.pc + 1],
        };
        silentCount++;
        break;
      }
      case "return": {
        const nextStack = [...state.callStack];
        const retPc = nextStack.pop();
        state = {
          ...state,
          pc: retPc !== undefined ? retPc : state.pc + 1,
          callStack: nextStack,
        };
        silentCount++;
        break;
      }
      case "checkpoint": {
        const cpEvent = buildPlayEvent(
          {
            profileId: state.profileId,
            caseId: state.caseId,
            caseVersion: state.caseVersion,
            setting: program.header.setting,
            stepId: instr.unknownId ? `${instr.kind}:${instr.unknownId}` : `checkpoint_${state.pc}`,
            pc: state.pc,
            assesses: [],
            traps: [],
            status: "correct",
            hintsUsed: 0,
            attempts: 1,
            durationMs: 0,
            eventKind: "checkpoint",
            ...(program.header.kind === "check" ? { isCheckPack: true } : {}),
          },
          deps
        );
        effects.push({ type: "EMIT_EVENT", event: cpEvent });
        state = { ...state, pc: state.pc + 1 };
        silentCount++;
        break;
      }

      // --- Blocking player-visible instructions ---
      case "say": {
        const activeFeedback =
          state.interactionState !== null
            ? { actor: instr.actor, textKey: instr.textKey }
            : state.activeFeedback;
        state = { ...state, activeFeedback };
        effects.push({ type: "SPEAK", actor: instr.actor, textKey: instr.textKey });
        return { state, effects };
      }
      case "narrate": {
        effects.push({ type: "SPEAK", textKey: instr.textKey });
        return { state, effects };
      }
      case "feedback": {
        state = {
          ...state,
          activeFeedback: {
            actor: instr.actor,
            textKey: instr.textKey,
            ...(instr.trap !== undefined ? { trap: instr.trap } : {}),
          },
        };
        effects.push({ type: "SPEAK", actor: instr.actor, textKey: instr.textKey });
        return { state, effects };
      }
      case "wait":
      case "choice": {
        return { state, effects };
      }
      case "interact": {
        if (instr.mode === "demo") {
          return { state, effects };
        }
        const entered = enterInteractiveStep(state, instr.id, instr, deps);
        return { state: entered, effects };
      }
      case "accuse": {
        const entered = enterInteractiveStep(state, instr.id, instr, deps);
        return { state: entered, effects };
      }
      case "card.award": {
        const alreadyEarned = state.earnedCards.includes(instr.unitId);
        const earnedCards = alreadyEarned
          ? state.earnedCards
          : [...state.earnedCards, instr.unitId];
        if (!alreadyEarned) {
          effects.push({ type: "AWARD_CARD", unitId: instr.unitId, caseId: state.caseId });
        }
        return { state: { ...state, earnedCards }, effects };
      }
      case "carry": {
        const alreadyQueued = state.carryPrompts.includes(instr.textKey);
        const carryPrompts = alreadyQueued
          ? state.carryPrompts
          : [...state.carryPrompts, instr.textKey];
        if (!alreadyQueued) {
          effects.push({ type: "ENQUEUE_CARRY", textKey: instr.textKey, caseId: state.caseId });
        }
        return { state: { ...state, carryPrompts }, effects };
      }
      case "end": {
        const wasCompleted = state.completed;
        const nextState = { ...state, completed: true, interactionState: null, activeFeedback: null };
        if (!wasCompleted) {
          effects.push({ type: "CASE_COMPLETED", caseId: state.caseId });
        }
        return { state: nextState, effects };
      }
    }
  }

  deps.logger.error("vm", "Silent execution cycle limit exceeded", { pc: state.pc });
  return { state: { ...state, pc: state.safeReturnPc }, effects };
}

function enterInteractiveStep(
  state: VMSnapshot,
  stepId: string,
  instr: Instruction,
  deps: ResolvedDeps
): VMSnapshot {
  const keepingRetryState = state.interactionState?.stepId === stepId;
  const interactionState = keepingRetryState
    ? state.interactionState
    : {
        stepId,
        attempts: 0,
        hintsUsed: 0,
        draft: createInitialDraft(instr),
        workedIndices: [],
        wrongIndices: [],
        activeHintKey: null,
        activeHintWorkedNote: null,
        startedAtMs: deps.clock.nowMs(),
        watsonIntercepted: false,
      };
  return {
    ...state,
    lastInteractionPc: state.pc,
    interactionState,
  };
}

export interface InitVMOptions {
  profileId: string;
  program: CaseProgramV1;
  policy: TeachingPolicy;
  deps?: VMDeps;
}

/**
 * Creates the initial VM snapshot for a Case Program and runs to the first blocking instruction.
 */
export function initVM(options: InitVMOptions): VMTransitionResult {
  const { profileId, program, policy, deps } = options;
  const resolved = resolveDeps(deps);
  const baseState: VMSnapshot = {
    schemaVersion: 1,
    profileId,
    caseId: program.header.id,
    caseVersion: program.header.version,
    pc: program.entry,
    callStack: [],
    vars: {},
    lastResult: null,
    stage: { sceneId: null, actors: {} },
    tools: { unlocked: [], clues: [], notes: [] },
    interactionState: null,
    reputationStars: policy.startingStars,
    completed: false,
    safeReturnPc: program.entry,
    earnedCards: [],
    carryPrompts: [],
    lastInteractionPc: null,
    activeFeedback: null,
  };
  return runUntilBlocking(baseState, program, resolved, undefined);
}

function applyWorkedItemHint(
  state: VMSnapshot,
  instr: Extract<Instruction, { op: "interact" }>,
  program: CaseProgramV1
): {
  draft: unknown;
  workedIndices: number[];
  wrongIndices: number[];
  workedNote: string | null;
} {
  const curInt = state.interactionState;
  const prevWorked = curInt?.workedIndices ?? [];
  const prevWrong = curInt?.wrongIndices ?? [];
  const workedSet = new Set(prevWorked);

  if (instr.component === "classify@1" || instr.component === "venn@1") {
    const items =
      instr.component === "classify@1"
        ? CompiledClassifyConfigSchema.parse(instr.config).items
        : CompiledVennConfigSchema.parse(instr.config).items;
    const rawAssignments =
      (curInt?.draft as { assignments?: Record<number, string> } | undefined)?.assignments ?? {};
    const nextAssignments: Record<number, string> = { ...rawAssignments };

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      if (!item || item.locked || workedSet.has(idx)) continue;
      if (nextAssignments[idx] !== item.answer) {
        nextAssignments[idx] = item.answer;
        return {
          draft: { assignments: nextAssignments },
          workedIndices: [...prevWorked, idx],
          wrongIndices: prevWrong.filter((i) => i !== idx),
          workedNote: item.textKey,
        };
      }
    }
    return {
      draft: { assignments: nextAssignments },
      workedIndices: [...prevWorked],
      wrongIndices: [...prevWrong],
      workedNote: null,
    };
  }

  if (instr.component === "segment@1") {
    const cfg = CompiledSegmentConfigSchema.parse(instr.config);
    const rawSplits =
      (curInt?.draft as { splits?: Record<number, number> } | undefined)?.splits ?? {};
    const nextSplits: Record<number, number> = { ...rawSplits };
    for (let idx = 0; idx < cfg.items.length; idx++) {
      const item = cfg.items[idx];
      if (!item || item.locked || workedSet.has(idx)) continue;
      if (nextSplits[idx] !== item.splitAfter) {
        nextSplits[idx] = item.splitAfter;
        return {
          draft: { splits: nextSplits },
          workedIndices: [...prevWorked, idx],
          wrongIndices: prevWrong.filter((i) => i !== idx),
          workedNote: null,
        };
      }
    }
  }

  if (instr.component === "timeline@1") {
    const cfg = CompiledTimelineConfigSchema.parse(instr.config);
    const rawPlacements =
      (curInt?.draft as { placements?: Record<string, number> } | undefined)?.placements ?? {};
    const nextPlacements: Record<string, number> = { ...rawPlacements };
    for (let idx = 0; idx < cfg.events.length; idx++) {
      const ev = cfg.events[idx];
      if (!ev || ev.locked || workedSet.has(idx)) continue;
      if (nextPlacements[ev.id] !== ev.position) {
        const prevSlot = nextPlacements[ev.id];
        for (const other of cfg.events) {
          if (other.id !== ev.id && nextPlacements[other.id] === ev.position) {
            if (prevSlot !== undefined && prevSlot !== ev.position) {
              nextPlacements[other.id] = prevSlot;
            } else {
              delete nextPlacements[other.id];
            }
          }
        }
        nextPlacements[ev.id] = ev.position;
        return {
          draft: { placements: nextPlacements },
          workedIndices: [...prevWorked, idx],
          wrongIndices: prevWrong.filter((i) => i !== idx),
          workedNote: ev.textKey,
        };
      }
    }
  }

  if (instr.component === "grid@1") {
    const cfg = CompiledGridConfigSchema.parse(instr.config);
    const rawMarks =
      (curInt?.draft as { marks?: Record<string, GridMark> } | undefined)?.marks ?? {};
    const nextMarks: Record<string, GridMark> = { ...rawMarks };
    for (let rIdx = 0; rIdx < cfg.rows.length; rIdx++) {
      const row = cfg.rows[rIdx];
      if (!row || workedSet.has(rIdx)) continue;
      const solCol = cfg.solution[row.id];
      if (!solCol) continue;
      const needsFix = cfg.cols.some((col) =>
        col.id === solCol
          ? nextMarks[`${row.id}:${col.id}`] !== "tick"
          : nextMarks[`${row.id}:${col.id}`] === "tick"
      );
      if (needsFix) {
        for (const col of cfg.cols) {
          nextMarks[`${row.id}:${col.id}`] = col.id === solCol ? "tick" : "cross";
        }
        return {
          draft: { marks: nextMarks },
          workedIndices: [...prevWorked, rIdx],
          wrongIndices: prevWrong.filter((i) => i !== rIdx),
          workedNote: row.labelKey,
        };
      }
    }
  }

  if (instr.component === "suppose@1") {
    const cfg = CompiledSupposeConfigSchema.parse(instr.config);
    const answerIdx = cfg.statements.findIndex((s) => s.id === cfg.answer);
    if (answerIdx >= 0 && !workedSet.has(answerIdx)) {
      return {
        draft: { selectedId: cfg.answer },
        workedIndices: [...prevWorked, answerIdx],
        wrongIndices: [],
        workedNote: cfg.statements[answerIdx]?.textKey ?? null,
      };
    }
  }

  if (instr.component === "choose@1") {
    const cfg = CompiledChooseConfigSchema.parse(instr.config);
    const ansIdx = cfg.options.findIndex((opt) => opt.id === cfg.answer);
    if (ansIdx >= 0 && !workedSet.has(ansIdx)) {
      const preferredClue =
        cfg.validSupportClues?.find(
          (cid) => state.tools.clues.includes(cid) || Boolean(cfg.evidence?.some((e) => e.id === cid))
        ) ??
        cfg.validSupportClues?.[0] ??
        null;
      return {
        draft: {
          selectedOptionId: cfg.answer,
          supportClueId: preferredClue,
        },
        workedIndices: [...prevWorked, ansIdx],
        wrongIndices: [],
        workedNote: cfg.options[ansIdx]?.textKey ?? null,
      };
    }
  }

  if (instr.component === "link@1") {
    const cfg = CompiledLinkConfigSchema.parse(instr.config);
    const rawEdges =
      (curInt?.draft as { edges?: Array<{ from: string; to: string }> } | undefined)?.edges ?? [];
    const existingKeys = new Set(rawEdges.map((e) => `${e.from}->${e.to}`));
    const solutionKeySet = new Set(cfg.solution.map((e) => `${e.from}->${e.to}`));
    for (let idx = 0; idx < cfg.solution.length; idx++) {
      const edge = cfg.solution[idx];
      if (!edge || edge.locked || workedSet.has(idx)) continue;
      const key = `${edge.from}->${edge.to}`;
      if (!existingKeys.has(key)) {
        const filtered = rawEdges.filter((e) => !(e.from === edge.to && e.to === edge.from));
        const nextEdges = [...filtered, { from: edge.from, to: edge.to }];
        return {
          draft: { edges: nextEdges },
          workedIndices: [...prevWorked, idx],
          wrongIndices: prevWrong.filter((i) => i !== idx),
          workedNote: edge.labelKey ?? null,
        };
      }
    }
    if (rawEdges.some((e) => !solutionKeySet.has(`${e.from}->${e.to}`))) {
      const pruned = rawEdges.filter((e) => solutionKeySet.has(`${e.from}->${e.to}`));
      const targetIdx = Math.max(0, cfg.solution.findIndex((e) => !e.locked));
      return {
        draft: { edges: pruned },
        workedIndices: workedSet.has(targetIdx) ? [...prevWorked] : [...prevWorked, targetIdx],
        wrongIndices: [],
        workedNote: cfg.solution[targetIdx]?.labelKey ?? null,
      };
    }
  }

  if (instr.component === "probe@1") {
    const cfg = CompiledProbeConfigSchema.parse(instr.config);
    const rawDraft =
      (curInt?.draft as {
        currentSettings?: Record<string, string>;
        trials?: Array<{
          settings: Record<string, string>;
          resultKey: string;
          changedFactors: string[];
        }>;
        selectedConclusionId?: string | null;
      }) ?? {};
    const trials = rawDraft.trials ?? [];
    const hasFair = trials.some(
      (t) => isFairProbeTrial(cfg.baseline, t.settings, cfg.targetFactor).isFair
    );
    if (!hasFair) {
      const targetDef = cfg.factors.find((f) => f.id === cfg.targetFactor);
      const altOpt = targetDef?.options.find((opt) => opt.id !== cfg.baseline[cfg.targetFactor]);
      if (altOpt) {
        const fairSettings = { ...cfg.baseline, [cfg.targetFactor]: altOpt.id };
        const resultKey = evaluateProbeOutcome(cfg, fairSettings);
        return {
          draft: {
            currentSettings: fairSettings,
            trials: [
              ...trials,
              { settings: fairSettings, resultKey, changedFactors: [cfg.targetFactor] },
            ],
            selectedConclusionId: rawDraft.selectedConclusionId ?? null,
          },
          workedIndices: workedSet.has(0) ? [...prevWorked] : [...prevWorked, 0],
          wrongIndices: [],
          workedNote: resultKey,
        };
      }
    }
    const ansIdx = cfg.conclusions.findIndex((c) => c.id === cfg.answer);
    if (rawDraft.selectedConclusionId !== cfg.answer && ansIdx >= 0) {
      return {
        draft: {
          currentSettings: rawDraft.currentSettings ?? { ...cfg.baseline },
          trials: [...trials],
          selectedConclusionId: cfg.answer,
        },
        workedIndices: workedSet.has(ansIdx) ? [...prevWorked] : [...prevWorked, ansIdx],
        wrongIndices: [],
        workedNote: cfg.conclusions[ansIdx]?.textKey ?? null,
      };
    }
  }

  if (instr.component === "meter@1") {
    const cfg = CompiledMeterConfigSchema.parse(instr.config);
    const rawRatings =
      (curInt?.draft as { ratings?: Record<number, string> } | undefined)?.ratings ?? {};
    const nextRatings: Record<number, string> = { ...rawRatings };
    for (let idx = 0; idx < cfg.items.length; idx++) {
      const item = cfg.items[idx];
      if (!item || item.locked || workedSet.has(idx)) continue;
      const accepted = new Set([item.answer, ...(item.acceptedStops ?? [])]);
      if (!nextRatings[idx] || !accepted.has(nextRatings[idx]!)) {
        nextRatings[idx] = item.answer;
        return {
          draft: { ratings: nextRatings },
          workedIndices: [...prevWorked, idx],
          wrongIndices: prevWrong.filter((i) => i !== idx),
          workedNote: item.textKey,
        };
      }
    }
  }

  if (instr.component === "eliminate@1" && program.world) {
    const cfg = CompiledEliminateConfigSchema.parse(instr.config);
    const collection = program.world.collections[cfg.cards] ?? {};
    const entityIds = Object.keys(collection);
    const expectedSet = new Set(resolveExpectedSurvivors(cfg, program.world));
    const prevEliminated =
      (curInt?.draft as { eliminated?: string[] } | undefined)?.eliminated ?? [];
    const eliminatedSet = new Set(prevEliminated);

    for (let idx = 0; idx < entityIds.length; idx++) {
      const id = entityIds[idx];
      if (!id || expectedSet.has(id) || eliminatedSet.has(id)) continue;
      return {
        draft: { eliminated: [...prevEliminated, id] },
        workedIndices: [...prevWorked, idx],
        wrongIndices: prevWrong.filter((i) => i !== idx),
        workedNote: id,
      };
    }
  }

  return {
    draft: curInt?.draft ?? null,
    workedIndices: [...prevWorked],
    wrongIndices: [...prevWrong],
    workedNote: null,
  };
}

function handleHintRequest(
  state: VMSnapshot,
  instr: Instruction,
  program: CaseProgramV1,
  deps: ResolvedDeps
): VMTransitionResult {
  if (instr.op !== "interact" || !state.interactionState) {
    return { state, effects: [] };
  }
  const cur = state.interactionState;
  const maxHints = Math.min(3, instr.hints.length);
  if (cur.hintsUsed >= maxHints) {
    return { state, effects: [] };
  }

  const hintIdx = cur.hintsUsed;
  const hintSpec = instr.hints[hintIdx];
  const nextHintsUsed = cur.hintsUsed + 1;

  if (!hintSpec) {
    return { state, effects: [] };
  }

  const emitHintEvent = (isWorkedItem: boolean) =>
    buildPlayEvent(
      {
        profileId: state.profileId,
        caseId: state.caseId,
        caseVersion: state.caseVersion,
        setting: program.header.setting,
        stepId: instr.id,
        pc: state.pc,
        assesses: instr.assesses,
        traps: [],
        status: "partial",
        hintsUsed: nextHintsUsed,
        attempts: Math.max(1, cur.attempts),
        durationMs: 0,
        eventKind: "hint",
        answer: { hintLevel: nextHintsUsed, isWorkedItem },
        ...(program.header.kind === "check" ? { isCheckPack: true } : {}),
      },
      deps
    );

  if (hintSpec === "@worked-item") {
    const worked = applyWorkedItemHint(state, instr, program);
    if (worked.workedIndices.length === cur.workedIndices.length) {
      return { state, effects: [] };
    }
    return {
      state: {
        ...state,
        activeFeedback: null,
        interactionState: {
          ...cur,
          hintsUsed: nextHintsUsed,
          draft: worked.draft,
          workedIndices: worked.workedIndices,
          wrongIndices: worked.wrongIndices,
          activeHintKey: "@worked-item",
          activeHintWorkedNote: worked.workedNote,
        },
      },
      effects: [{ type: "EMIT_EVENT", event: emitHintEvent(true) }],
    };
  }

  return {
    state: {
      ...state,
      activeFeedback: null,
      interactionState: {
        ...cur,
        hintsUsed: nextHintsUsed,
        activeHintKey: hintSpec,
        activeHintWorkedNote: null,
      },
    },
    effects: [
      { type: "SPEAK", textKey: hintSpec, actor: "watson" },
      { type: "EMIT_EVENT", event: emitHintEvent(false) },
    ],
  };
}

function resolveOutcomeJump(
  outcomes: Record<string, string>,
  labels: Record<string, number>,
  status: InteractionResult["status"],
  traps: readonly string[],
  fallbackPc: number
): number {
  if (status === "correct") {
    const lbl = outcomes["correct"];
    return lbl && labels[lbl] !== undefined ? labels[lbl] : fallbackPc;
  }
  for (const trap of traps) {
    const lbl = outcomes[`trap:${trap}`];
    if (lbl && labels[lbl] !== undefined) return labels[lbl];
  }
  const wrongLbl = outcomes["wrong"];
  if (wrongLbl && labels[wrongLbl] !== undefined) return labels[wrongLbl];
  const elseLbl = outcomes["else"];
  if (elseLbl && labels[elseLbl] !== undefined) return labels[elseLbl];
  return fallbackPc;
}

function handleInteractSubmit(
  state: VMSnapshot,
  instr: Extract<Instruction, { op: "interact" }>,
  submitted: InteractionResult,
  program: CaseProgramV1,
  policy: TeachingPolicy,
  deps: ResolvedDeps
): VMTransitionResult {
  const curInt = state.interactionState;
  const workedIndices = curInt?.workedIndices ?? [];
  const hintsUsed = curInt?.hintsUsed ?? submitted.hintsUsed;
  const durationMs =
    submitted.durationMs > 0
      ? submitted.durationMs
      : Math.max(0, deps.clock.nowMs() - (curInt?.startedAtMs ?? deps.clock.nowMs()));

  let authoritativeStatus: InteractionResult["status"] = submitted.status;
  let authoritativeTraps: string[] = [...submitted.traps];
  let wrongIndices: number[] = [];
  let savedDraft: unknown = curInt?.draft ?? submitted.answer;

  const applyEvalResult = (evalRes: ClassifyEvalResult): boolean => {
    if (!evalRes.complete) return false;
    authoritativeStatus = evalRes.status;
    authoritativeTraps = evalRes.traps;
    wrongIndices = evalRes.wrongIndices;
    return true;
  };

  if (instr.component === "classify@1") {
    const cfg = CompiledClassifyConfigSchema.parse(instr.config);
    const ansObj = submitted.answer as { assignments?: Record<number, string> } | undefined;
    const draftObj = curInt?.draft as { assignments?: Record<number, string> } | undefined;
    const rawAssignments = ansObj?.assignments ?? draftObj?.assignments ?? {};
    if (!applyEvalResult(evaluateClassify(cfg, rawAssignments, workedIndices))) {
      return { state, effects: [] };
    }
    savedDraft = { assignments: { ...rawAssignments } };
  } else if (instr.component === "venn@1") {
    const cfg = CompiledVennConfigSchema.parse(instr.config);
    const ansObj = submitted.answer as { assignments?: Record<number, string> } | undefined;
    const draftObj = curInt?.draft as { assignments?: Record<number, string> } | undefined;
    const rawAssignments = ansObj?.assignments ?? draftObj?.assignments ?? {};
    if (!applyEvalResult(evaluateVenn(cfg, rawAssignments, workedIndices))) {
      return { state, effects: [] };
    }
    savedDraft = { assignments: { ...rawAssignments } };
  } else if (instr.component === "segment@1") {
    const cfg = CompiledSegmentConfigSchema.parse(instr.config);
    const ansObj = submitted.answer as { splits?: Record<number, number> } | undefined;
    const draftObj = curInt?.draft as { splits?: Record<number, number> } | undefined;
    const splits = ansObj?.splits ?? draftObj?.splits ?? {};
    if (!applyEvalResult(evaluateSegment(cfg, splits, workedIndices))) {
      return { state, effects: [] };
    }
    savedDraft = { splits: { ...splits } };
  } else if (instr.component === "timeline@1") {
    const cfg = CompiledTimelineConfigSchema.parse(instr.config);
    const ansObj = submitted.answer as { placements?: Record<string, number> } | undefined;
    const draftObj = curInt?.draft as { placements?: Record<string, number> } | undefined;
    const placements = ansObj?.placements ?? draftObj?.placements ?? {};
    if (!applyEvalResult(evaluateTimeline(cfg, placements, workedIndices))) {
      return { state, effects: [] };
    }
    savedDraft = { placements: { ...placements } };
  } else if (instr.component === "grid@1") {
    const cfg = CompiledGridConfigSchema.parse(instr.config);
    const ansObj = submitted.answer as { marks?: Record<string, GridMark> } | undefined;
    const draftObj = curInt?.draft as { marks?: Record<string, GridMark> } | undefined;
    const marks = ansObj?.marks ?? draftObj?.marks ?? {};
    if (!applyEvalResult(evaluateGrid(cfg, marks, workedIndices))) {
      return { state, effects: [] };
    }
    savedDraft = { marks: { ...marks } };
  } else if (instr.component === "suppose@1") {
    const cfg = CompiledSupposeConfigSchema.parse(instr.config);
    const ansObj = submitted.answer as { selectedId?: string | null } | undefined;
    const draftObj = curInt?.draft as { selectedId?: string | null } | undefined;
    const selectedId =
      ansObj?.selectedId !== undefined ? ansObj.selectedId : (draftObj?.selectedId ?? null);
    if (!applyEvalResult(evaluateSuppose(cfg, selectedId, workedIndices))) {
      return { state, effects: [] };
    }
    savedDraft = { selectedId };
  } else if (instr.component === "choose@1") {
    const cfg = CompiledChooseConfigSchema.parse(instr.config);
    const ansObj = submitted.answer as
      | { selectedOptionId?: string | null; supportClueId?: string | null }
      | undefined;
    const draftObj = curInt?.draft as
      | { selectedOptionId?: string | null; supportClueId?: string | null }
      | undefined;
    const selectedOptionId =
      ansObj?.selectedOptionId !== undefined
        ? ansObj.selectedOptionId
        : (draftObj?.selectedOptionId ?? null);
    const supportClueId =
      ansObj?.supportClueId !== undefined
        ? ansObj.supportClueId
        : (draftObj?.supportClueId ?? null);
    if (!applyEvalResult(evaluateChoose(cfg, { selectedOptionId, supportClueId }, workedIndices))) {
      return { state, effects: [] };
    }
    savedDraft = { selectedOptionId, supportClueId };
  } else if (instr.component === "link@1") {
    const cfg = CompiledLinkConfigSchema.parse(instr.config);
    const ansObj = submitted.answer as { edges?: Array<{ from: string; to: string }> } | undefined;
    const draftObj = curInt?.draft as { edges?: Array<{ from: string; to: string }> } | undefined;
    const edges = ansObj?.edges ?? draftObj?.edges ?? [];
    if (!applyEvalResult(evaluateLink(cfg, edges, workedIndices))) {
      return { state, effects: [] };
    }
    savedDraft = { edges: edges.map((e) => ({ from: e.from, to: e.to })) };
  } else if (instr.component === "probe@1") {
    const cfg = CompiledProbeConfigSchema.parse(instr.config);
    const ansObj = submitted.answer as
      | {
          currentSettings?: Record<string, string>;
          trials?: Array<{ settings: Record<string, string>; resultKey?: string; changedFactors?: string[] }>;
          selectedConclusionId?: string | null;
        }
      | undefined;
    const draftObj = curInt?.draft as
      | {
          currentSettings?: Record<string, string>;
          trials?: Array<{ settings: Record<string, string>; resultKey?: string; changedFactors?: string[] }>;
          selectedConclusionId?: string | null;
        }
      | undefined;
    const trials = ansObj?.trials ?? draftObj?.trials ?? [];
    const selectedConclusionId =
      ansObj?.selectedConclusionId !== undefined
        ? ansObj.selectedConclusionId
        : (draftObj?.selectedConclusionId ?? null);
    if (!applyEvalResult(evaluateProbe(cfg, { trials, selectedConclusionId }, workedIndices))) {
      return { state, effects: [] };
    }
    savedDraft = {
      currentSettings: ansObj?.currentSettings ?? draftObj?.currentSettings ?? { ...cfg.baseline },
      trials: trials.map((t) => ({ ...t, settings: { ...t.settings } })),
      selectedConclusionId,
    };
  } else if (instr.component === "meter@1") {
    const cfg = CompiledMeterConfigSchema.parse(instr.config);
    const ansObj = submitted.answer as { ratings?: Record<number, string> } | undefined;
    const draftObj = curInt?.draft as { ratings?: Record<number, string> } | undefined;
    const ratings = ansObj?.ratings ?? draftObj?.ratings ?? {};
    if (!applyEvalResult(evaluateMeter(cfg, ratings, workedIndices))) {
      return { state, effects: [] };
    }
    savedDraft = { ratings: { ...ratings } };
  } else if (instr.component === "eliminate@1" && program.world) {
    const cfg = CompiledEliminateConfigSchema.parse(instr.config);
    const ansObj = submitted.answer as { eliminated?: string[] } | undefined;
    const draftObj = curInt?.draft as { eliminated?: string[] } | undefined;
    const eliminated = ansObj?.eliminated ?? draftObj?.eliminated ?? [];
    const evalRes = evaluateEliminate(cfg, program.world, eliminated);
    authoritativeStatus = evalRes.status;
    authoritativeTraps = resolveEliminateTraps(cfg, program.world, eliminated, evalRes.wrongIds);
    const collectionKeys = Object.keys(program.world.collections[cfg.cards] ?? {});
    wrongIndices = evalRes.wrongIds
      .map((id) => collectionKeys.indexOf(id))
      .filter((idx) => idx >= 0);
    savedDraft = { eliminated: [...eliminated] };
  }

  const nextAttempts = (curInt?.attempts ?? 0) + 1;
  const finalResult: InteractionResult = {
    status: authoritativeStatus,
    traps: authoritativeTraps,
    answer: savedDraft,
    attempts: nextAttempts,
    hintsUsed,
    durationMs,
  };

  const event = buildPlayEvent(
    {
      profileId: state.profileId,
      caseId: state.caseId,
      caseVersion: state.caseVersion,
      setting: program.header.setting,
      stepId: instr.id,
      pc: state.pc,
      assesses: instr.assesses,
      traps: authoritativeTraps,
      status: authoritativeStatus,
      hintsUsed,
      attempts: nextAttempts,
      durationMs,
      eventKind: "interaction",
      answer: savedDraft,
      ...(program.header.kind === "check" ? { isCheckPack: true } : {}),
    },
    deps
  );

  const nextPc = resolveOutcomeJump(
    instr.outcomes,
    program.labels,
    authoritativeStatus,
    authoritativeTraps,
    state.pc + 1
  );

  const nextState: VMSnapshot = {
    ...state,
    pc: nextPc,
    lastResult: finalResult,
    activeFeedback: null,
    interactionState:
      authoritativeStatus === "correct"
        ? null
        : {
            stepId: instr.id,
            attempts: nextAttempts,
            hintsUsed,
            draft: savedDraft,
            workedIndices: [...workedIndices],
            wrongIndices: policy.showWrongItems ? wrongIndices : [],
            activeHintKey: curInt?.activeHintKey ?? null,
            activeHintWorkedNote: curInt?.activeHintWorkedNote ?? null,
            ...(curInt?.startedAtMs !== undefined ? { startedAtMs: curInt.startedAtMs } : {}),
            watsonIntercepted: false,
          },
  };

  const jumped = runUntilBlocking(nextState, program, deps, program.sourceMap[String(state.pc)]?.beat);
  return {
    state: jumped.state,
    effects: [{ type: "EMIT_EVENT", event }, ...jumped.effects],
  };
}

function handleAccuseSubmit(
  state: VMSnapshot,
  instr: Extract<Instruction, { op: "accuse" }>,
  action: Extract<VMAction, { type: "SUBMIT_ACCUSE" }>,
  program: CaseProgramV1,
  policy: TeachingPolicy,
  deps: ResolvedDeps
): VMTransitionResult {
  const curInt = state.interactionState;
  const proofSpec = program.proofs[instr.unknown];
  if (!proofSpec) {
    deps.logger.error("vm", `Missing proof spec for unknown '${instr.unknown}'`);
    return { state, effects: [] };
  }

  const nextAttempts = (curInt?.attempts ?? 0) + 1;
  const hintsUsed = curInt?.hintsUsed ?? 0;
  const durationMs =
    action.durationMs !== undefined
      ? Math.max(0, action.durationMs)
      : Math.max(0, deps.clock.nowMs() - (curInt?.startedAtMs ?? deps.clock.nowMs()));

  let check = verifyProof(proofSpec, action.answer, action.attachedClues);
  if (instr.allowCantTell && action.answer === "cant_tell") {
    const unlockedSet = new Set(state.tools.clues);
    const alreadyProvable =
      proofSpec.sets.length > 0 &&
      proofSpec.sets.some((set) => set.every((cid) => unlockedSet.has(cid)));
    check = alreadyProvable
      ? { proofStatus: "wrong", matchedSet: null, missingClues: [] }
      : { proofStatus: "proved", matchedSet: [], missingClues: [] };
  } else if (instr.cantTellExpected) {
    check = { proofStatus: "wrong", matchedSet: null, missingClues: [] };
  }
  const draft = {
    selectedAnswer: action.answer,
    attachedClues: [...action.attachedClues],
    ...(action.confidence !== undefined ? { confidence: action.confidence } : {}),
  };

  // Rank 1 Watson gate: right suspect without complete proof intercepts before locking in (TA-04)
  if (
    check.proofStatus === "right_unproved" &&
    policy.watsonProofCheckBeforeAccuse &&
    proofSpec.sets.length > 0
  ) {
    const unprovedTraps = [instr.unprovedTrap ?? "F4-T1"];
    const result: InteractionResult = {
      status: "partial",
      traps: unprovedTraps,
      answer: draft,
      attempts: nextAttempts,
      hintsUsed,
      durationMs,
      proofStatus: "right_unproved",
      ...(action.confidence !== undefined ? { confidence: action.confidence } : {}),
      attachedClues: [...action.attachedClues],
    };
    const event = buildPlayEvent(
      {
        profileId: state.profileId,
        caseId: state.caseId,
        caseVersion: state.caseVersion,
        setting: program.header.setting,
        stepId: instr.id,
        pc: state.pc,
        assesses: program.header.assesses,
        traps: unprovedTraps,
        status: "partial",
        proofStatus: "right_unproved",
        hintsUsed,
        attempts: nextAttempts,
        ...(action.confidence !== undefined ? { confidence: action.confidence } : {}),
        durationMs,
        eventKind: "accuse",
        answer: draft,
        attachedClues: [...action.attachedClues],
        ...(action.watsonRating !== undefined ? { watsonRating: action.watsonRating } : {}),
        ...(program.header.kind === "check" ? { isCheckPack: true } : {}),
      },
      deps
    );
    return {
      state: {
        ...state,
        activeFeedback: null,
        lastResult: result,
        interactionState: {
          stepId: instr.id,
          attempts: nextAttempts,
          hintsUsed,
          draft,
          workedIndices: [...(curInt?.workedIndices ?? [])],
          wrongIndices: [],
          activeHintKey: curInt?.activeHintKey ?? null,
          activeHintWorkedNote: curInt?.activeHintWorkedNote ?? null,
          ...(curInt?.startedAtMs !== undefined ? { startedAtMs: curInt.startedAtMs } : {}),
          watsonIntercepted: true,
        },
      },
      effects: [{ type: "EMIT_EVENT", event }],
    };
  }

  const isProved = check.proofStatus === "proved";
  const finalStatus: InteractionResult["status"] = isProved ? "correct" : "wrong";
  const accuseTraps = isProved
    ? []
    : check.proofStatus === "right_unproved"
      ? [instr.unprovedTrap ?? "F4-T1"]
      : [instr.wrongTrap ?? "D1-T1"];
  const nextStars = isProved
    ? state.reputationStars
    : Math.max(0, state.reputationStars - policy.wrongAccuseStarCost);

  const result: InteractionResult = {
    status: finalStatus,
    traps: accuseTraps,
    answer: draft,
    attempts: nextAttempts,
    hintsUsed,
    durationMs,
    proofStatus: check.proofStatus,
    ...(action.confidence !== undefined ? { confidence: action.confidence } : {}),
    attachedClues: [...action.attachedClues],
  };

  const event = buildPlayEvent(
    {
      profileId: state.profileId,
      caseId: state.caseId,
      caseVersion: state.caseVersion,
      setting: program.header.setting,
      stepId: instr.id,
      pc: state.pc,
      assesses: program.header.assesses,
      traps: accuseTraps,
      status: finalStatus,
      proofStatus: check.proofStatus,
      hintsUsed,
      attempts: nextAttempts,
      ...(action.confidence !== undefined ? { confidence: action.confidence } : {}),
      durationMs,
      eventKind: "accuse",
      answer: draft,
      attachedClues: [...action.attachedClues],
      ...(action.watsonRating !== undefined ? { watsonRating: action.watsonRating } : {}),
      ...(program.header.kind === "check" ? { isCheckPack: true } : {}),
    },
    deps
  );

  const nextPc = resolveOutcomeJump(
    instr.outcomes,
    program.labels,
    finalStatus,
    accuseTraps,
    state.pc + 1
  );

  const nextState: VMSnapshot = {
    ...state,
    pc: nextPc,
    reputationStars: nextStars,
    lastResult: result,
    activeFeedback: null,
    interactionState: isProved
      ? null
      : {
          stepId: instr.id,
          attempts: nextAttempts,
          hintsUsed,
          draft,
          workedIndices: [...(curInt?.workedIndices ?? [])],
          wrongIndices: [],
          activeHintKey: curInt?.activeHintKey ?? null,
          activeHintWorkedNote: curInt?.activeHintWorkedNote ?? null,
          ...(curInt?.startedAtMs !== undefined ? { startedAtMs: curInt.startedAtMs } : {}),
          watsonIntercepted: false,
        },
  };

  const jumped = runUntilBlocking(nextState, program, deps, program.sourceMap[String(state.pc)]?.beat);
  return {
    state: jumped.state,
    effects: [{ type: "EMIT_EVENT", event }, ...jumped.effects],
  };
}

/**
 * Pure deterministic Step VM reducer (`L2`). Never mutates input state or performs I/O.
 */
export function reduceVM(
  state: VMSnapshot,
  action: VMAction,
  program: CaseProgramV1,
  policy: TeachingPolicy,
  deps?: VMDeps
): VMTransitionResult {
  const resolved = resolveDeps(deps);
  const instr = program.program[state.pc];

  switch (action.type) {
    case "ADVANCE": {
      if (
        !instr ||
        (instr.op !== "say" &&
          instr.op !== "narrate" &&
          instr.op !== "wait" &&
          instr.op !== "feedback" &&
          instr.op !== "card.award" &&
          instr.op !== "carry")
      ) {
        return { state, effects: [] };
      }
      const nextState: VMSnapshot = {
        ...state,
        pc: state.pc + 1,
      };
      return runUntilBlocking(
        nextState,
        program,
        resolved,
        program.sourceMap[String(state.pc)]?.beat
      );
    }

    case "COMPLETE_DEMO": {
      if (!instr || instr.op !== "interact" || instr.mode !== "demo") {
        return { state, effects: [] };
      }
      const demoEvent = buildPlayEvent(
        {
          profileId: state.profileId,
          caseId: state.caseId,
          caseVersion: state.caseVersion,
          setting: program.header.setting,
          stepId: instr.id,
          pc: state.pc,
          assesses: instr.assesses,
          traps: [],
          status: "correct",
          hintsUsed: 0,
          attempts: 1,
          durationMs: 0,
          eventKind: "demo",
          answer: { demo: true },
          ...(program.header.kind === "check" ? { isCheckPack: true } : {}),
        },
        resolved
      );
      const next = runUntilBlocking(
        { ...state, pc: state.pc + 1 },
        program,
        resolved,
        program.sourceMap[String(state.pc)]?.beat
      );
      return {
        state: next.state,
        effects: [{ type: "EMIT_EVENT", event: demoEvent }, ...next.effects],
      };
    }

    case "SELECT_CHOICE": {
      if (!instr || instr.op !== "choice") {
        return { state, effects: [] };
      }
      const opt = instr.options[action.optionIndex];
      if (!opt) return { state, effects: [] };
      const targetPc = program.labels[opt.goto];
      if (targetPc === undefined) return { state, effects: [] };
      const choiceEvent = buildPlayEvent(
        {
          profileId: state.profileId,
          caseId: state.caseId,
          caseVersion: state.caseVersion,
          setting: program.header.setting,
          stepId: `choice_${state.pc}`,
          pc: state.pc,
          assesses: [],
          traps: [],
          status: "correct",
          hintsUsed: 0,
          attempts: 1,
          durationMs: 0,
          eventKind: "choice",
          answer: { optionIndex: action.optionIndex, goto: opt.goto },
          ...(program.header.kind === "check" ? { isCheckPack: true } : {}),
        },
        resolved
      );
      const next = runUntilBlocking({ ...state, pc: targetPc }, program, resolved, undefined);
      return {
        state: next.state,
        effects: [{ type: "EMIT_EVENT", event: choiceEvent }, ...next.effects],
      };
    }

    case "UPDATE_DRAFT": {
      if (!state.interactionState) {
        return { state, effects: [] };
      }
      return {
        state: {
          ...state,
          interactionState: {
            ...state.interactionState,
            draft: action.draft,
            watsonIntercepted: false,
          },
        },
        effects: [],
      };
    }

    case "REQUEST_HINT": {
      if (!instr) return { state, effects: [] };
      return handleHintRequest(state, instr, program, resolved);
    }

    case "SUBMIT_INTERACTION": {
      if (!instr || instr.op !== "interact" || instr.mode !== "play") {
        return { state, effects: [] };
      }
      return handleInteractSubmit(state, instr, action.result, program, policy, resolved);
    }

    case "SUBMIT_ACCUSE": {
      if (!instr || instr.op !== "accuse") {
        return { state, effects: [] };
      }
      return handleAccuseSubmit(state, instr, action, program, policy, resolved);
    }

    case "LOG_WATSON_RATING": {
      const event = buildPlayEvent(
        {
          profileId: state.profileId,
          caseId: state.caseId,
          caseVersion: state.caseVersion,
          setting: program.header.setting,
          stepId: action.stepId,
          pc: state.pc,
          assesses: action.assesses ?? program.header.assesses,
          traps: [],
          status: action.rating === "clear" ? "correct" : "partial",
          watsonRating: action.rating,
          hintsUsed: 0,
          attempts: 1,
          durationMs: 0,
          eventKind: "watson_coplay",
          ...(program.header.kind === "check" ? { isCheckPack: true } : {}),
        },
        resolved
      );
      return {
        state,
        effects: [{ type: "EMIT_EVENT", event }],
      };
    }

    case "JUMP_TO_LABEL": {
      const targetPc = program.labels[action.label];
      if (targetPc === undefined) return { state, effects: [] };
      const jumped: VMSnapshot = {
        ...state,
        pc: targetPc,
        completed: false,
        interactionState: null,
        activeFeedback: null,
      };
      return runUntilBlocking(jumped, program, resolved, undefined);
    }

    case "REPLAY_LAST_INTERACTION": {
      if (state.lastInteractionPc === null) return { state, effects: [] };
      const target = program.program[state.lastInteractionPc];
      if (!target || (target.op !== "interact" && target.op !== "accuse")) {
        return { state, effects: [] };
      }
      const reset: VMSnapshot = {
        ...state,
        pc: state.lastInteractionPc,
        callStack: [],
        completed: false,
        interactionState: null,
        activeFeedback: null,
      };
      return runUntilBlocking(reset, program, resolved, undefined);
    }

    case "RECOVER_TO_SAFE_PC": {
      const forwardPc = computeForwardSafePc(program, state.pc);
      const errEvent = buildPlayEvent(
        {
          profileId: state.profileId,
          caseId: state.caseId,
          caseVersion: state.caseVersion,
          setting: program.header.setting,
          stepId: instr && "id" in instr ? instr.id : `pc_${state.pc}`,
          pc: state.pc,
          assesses: [],
          traps: [],
          status: "wrong",
          hintsUsed: 0,
          attempts: Math.max(1, state.interactionState?.attempts ?? 1),
          durationMs: 0,
          eventKind: "engine_error",
          ...(program.header.kind === "check" ? { isCheckPack: true } : {}),
        },
        resolved
      );
      const reset: VMSnapshot = {
        ...state,
        pc: forwardPc,
        safeReturnPc: forwardPc,
        callStack: [],
        completed: false,
        interactionState: null,
        activeFeedback: null,
      };
      const jumped = runUntilBlocking(reset, program, resolved, undefined);
      return {
        state: jumped.state,
        effects: [{ type: "EMIT_EVENT", event: errEvent }, ...jumped.effects],
      };
    }
  }
}
