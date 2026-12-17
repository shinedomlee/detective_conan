import {
  getVennRegionIds,
  type CompiledClassifyConfig,
  type CompiledEliminateConfig,
  type CompiledGridConfig,
  type CompiledSegmentConfig,
  type CompiledSupposeConfig,
  type CompiledTimelineConfig,
  type CompiledVennConfig,
  type CompiledWorld,
  type ProofSpec,
  type ProofStatusSchema,
} from "@dc/core";
import type { z } from "zod";

export type ProofStatus = z.output<typeof ProofStatusSchema>;

export interface ProofCheckResult {
  proofStatus: ProofStatus;
  matchedSet: string[] | null;
  missingClues: string[];
}

export type ClassifyEvalResult =
  | {
      complete: false;
      unplacedCount: number;
      unplacedIndices: number[];
    }
  | {
      complete: true;
      status: "correct" | "wrong";
      wrongIndices: number[];
      traps: string[];
    };

export interface EliminateEvalResult {
  status: "correct" | "wrong";
  survivors: string[];
  wrongIds: string[];
}

/**
 * Verifies an accusation answer and attached clues against compiled minimal proof sets (TA-05).
 */
export function verifyProof(
  proofSpec: ProofSpec,
  selectedAnswer: string,
  attachedClues: readonly string[]
): ProofCheckResult {
  if (proofSpec.sets.length === 0 || selectedAnswer !== proofSpec.answer) {
    return { proofStatus: "wrong", matchedSet: null, missingClues: [] };
  }

  const attachedSet = new Set(attachedClues);
  const matchingSets = proofSpec.sets
    .filter((set) => set.every((clueId) => attachedSet.has(clueId)))
    .sort((a, b) => a.length - b.length);

  if (matchingSets.length > 0) {
    return {
      proofStatus: "proved",
      matchedSet: [...(matchingSets[0] ?? [])],
      missingClues: [],
    };
  }

  const candidates = proofSpec.sets
    .map((set) => set.filter((clueId) => !attachedSet.has(clueId)))
    .sort((a, b) => a.length - b.length || a.join(",").localeCompare(b.join(",")));

  return {
    proofStatus: "right_unproved",
    matchedSet: null,
    missingClues: [...(candidates[0] ?? [])],
  };
}

function evaluateMappedItems(
  items: ReadonlyArray<{ answer: string; locked?: boolean | undefined; traps?: Record<string, string> | undefined }>,
  assignments: Readonly<Record<number, string>>,
  validTargets: ReadonlySet<string>,
  unplacedSentinel: string | null,
  workedIndices: readonly number[]
): ClassifyEvalResult {
  const workedSet = new Set(workedIndices);
  const unplacedIndices: number[] = [];

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    if (!item || item.locked || workedSet.has(idx)) continue;
    const picked = assignments[idx];
    if (!picked || (unplacedSentinel !== null && picked === unplacedSentinel) || !validTargets.has(picked)) {
      unplacedIndices.push(idx);
    }
  }

  if (unplacedIndices.length > 0) {
    return {
      complete: false,
      unplacedCount: unplacedIndices.length,
      unplacedIndices,
    };
  }

  const wrongIndices: number[] = [];
  const traps: string[] = [];
  const seenTraps = new Set<string>();

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    if (!item || item.locked || workedSet.has(idx)) continue;
    const picked = assignments[idx] as string;
    if (picked !== item.answer) {
      wrongIndices.push(idx);
      const trapTag = item.traps?.[picked];
      if (trapTag && !seenTraps.has(trapTag)) {
        seenTraps.add(trapTag);
        traps.push(trapTag);
      }
    }
  }

  return {
    complete: true,
    status: wrongIndices.length === 0 ? "correct" : "wrong",
    wrongIndices,
    traps,
  };
}

/**
 * Evaluates a `classify@1` submission in item order (0..N-1), preserving traps cleanly.
 */
export function evaluateClassify(
  config: CompiledClassifyConfig,
  assignments: Readonly<Record<number, string>>,
  workedIndices: readonly number[] = []
): ClassifyEvalResult {
  const validBins = new Set(config.bins.map((b) => b.id));
  return evaluateMappedItems(config.items, assignments, validBins, "unsorted", workedIndices);
}

/**
 * Evaluates a `venn@1` submission against canonical circle overlap region IDs (`getVennRegionIds`).
 */
export function evaluateVenn(
  config: CompiledVennConfig,
  assignments: Readonly<Record<number, string>>,
  workedIndices: readonly number[] = []
): ClassifyEvalResult {
  const validRegions = new Set(getVennRegionIds(config.circles.map((c) => c.id)));
  return evaluateMappedItems(config.items, assignments, validRegions, null, workedIndices);
}

/**
 * Evaluates a `segment@1` submission checking chosen split boundary index (`0..tokens.length-2`).
 */
export function evaluateSegment(
  config: CompiledSegmentConfig,
  splits: Readonly<Record<number, number>>,
  workedIndices: readonly number[] = []
): ClassifyEvalResult {
  const workedSet = new Set(workedIndices);
  const unplacedIndices: number[] = [];

  for (let idx = 0; idx < config.items.length; idx++) {
    const item = config.items[idx];
    if (!item || item.locked || workedSet.has(idx)) continue;
    const picked = splits[idx];
    if (picked === undefined || !Number.isInteger(picked) || picked < 0 || picked >= item.tokenKeys.length - 1) {
      unplacedIndices.push(idx);
    }
  }

  if (unplacedIndices.length > 0) {
    return { complete: false, unplacedCount: unplacedIndices.length, unplacedIndices };
  }

  const wrongIndices: number[] = [];
  const traps: string[] = [];
  const seenTraps = new Set<string>();

  for (let idx = 0; idx < config.items.length; idx++) {
    const item = config.items[idx];
    if (!item || item.locked || workedSet.has(idx)) continue;
    const picked = splits[idx] as number;
    if (picked !== item.splitAfter) {
      wrongIndices.push(idx);
      const trapTag = item.traps?.[String(picked)];
      if (trapTag && !seenTraps.has(trapTag)) {
        seenTraps.add(trapTag);
        traps.push(trapTag);
      }
    }
  }

  return {
    complete: true,
    status: wrongIndices.length === 0 ? "correct" : "wrong",
    wrongIndices,
    traps,
  };
}

/**
 * Evaluates a `timeline@1` submission mapping each event ID to its 0-based chronological slot.
 */
export function evaluateTimeline(
  config: CompiledTimelineConfig,
  placements: Readonly<Record<string, number>>,
  workedIndices: readonly number[] = []
): ClassifyEvalResult {
  const workedSet = new Set(workedIndices);
  const len = config.events.length;
  const unplacedIndices: number[] = [];

  for (let idx = 0; idx < len; idx++) {
    const ev = config.events[idx];
    if (!ev || ev.locked || workedSet.has(idx)) continue;
    const pos = placements[ev.id];
    if (pos === undefined || !Number.isInteger(pos) || pos < 0 || pos >= len) {
      unplacedIndices.push(idx);
    }
  }

  if (unplacedIndices.length > 0) {
    return { complete: false, unplacedCount: unplacedIndices.length, unplacedIndices };
  }

  const wrongIndices: number[] = [];
  const traps: string[] = [];
  const seenTraps = new Set<string>();

  for (let idx = 0; idx < len; idx++) {
    const ev = config.events[idx];
    if (!ev || ev.locked || workedSet.has(idx)) continue;
    const pos = placements[ev.id] as number;
    if (pos !== ev.position) {
      wrongIndices.push(idx);
      const trapTag = ev.traps?.[String(pos)];
      if (trapTag && !seenTraps.has(trapTag)) {
        seenTraps.add(trapTag);
        traps.push(trapTag);
      }
    }
  }

  return {
    complete: true,
    status: wrongIndices.length === 0 ? "correct" : "wrong",
    wrongIndices,
    traps,
  };
}

export type GridMark = "tick" | "cross" | "empty";

/**
 * Evaluates a `grid@1` logic matrix submission; every unworked row must tick one column with no wrong ticks.
 */
export function evaluateGrid(
  config: CompiledGridConfig,
  marks: Readonly<Record<string, GridMark>>,
  workedIndices: readonly number[] = []
): ClassifyEvalResult {
  const workedSet = new Set(workedIndices);
  const unplacedIndices: number[] = [];

  for (let rIdx = 0; rIdx < config.rows.length; rIdx++) {
    const row = config.rows[rIdx];
    if (!row || workedSet.has(rIdx)) continue;
    const tickedCols = config.cols.filter((col) => marks[`${row.id}:${col.id}`] === "tick");
    if (tickedCols.length === 0) {
      unplacedIndices.push(rIdx);
    }
  }

  if (unplacedIndices.length > 0) {
    return { complete: false, unplacedCount: unplacedIndices.length, unplacedIndices };
  }

  const wrongIndices: number[] = [];
  const traps: string[] = [];
  const seenTraps = new Set<string>();

  for (let rIdx = 0; rIdx < config.rows.length; rIdx++) {
    const row = config.rows[rIdx];
    if (!row || workedSet.has(rIdx)) continue;
    const expectedCol = config.solution[row.id];
    const tickedCols = config.cols.filter((col) => marks[`${row.id}:${col.id}`] === "tick");
    const wrongTicked = tickedCols.filter((c) => c.id !== expectedCol);
    const hasExtraCross = expectedCol !== undefined && marks[`${row.id}:${expectedCol}`] === "cross";

    if (tickedCols.length !== 1 || wrongTicked.length > 0 || hasExtraCross) {
      wrongIndices.push(rIdx);
      for (const wrongCol of wrongTicked) {
        const trapTag = config.traps?.[`${row.id}:${wrongCol.id}`];
        if (trapTag && !seenTraps.has(trapTag)) {
          seenTraps.add(trapTag);
          traps.push(trapTag);
        }
      }
    }
  }

  return {
    complete: true,
    status: wrongIndices.length === 0 ? "correct" : "wrong",
    wrongIndices,
    traps,
  };
}

/**
 * Evaluates a `suppose@1` contradiction choice against the expected consistent statement ID.
 */
export function evaluateSuppose(
  config: CompiledSupposeConfig,
  selectedId: string | null | undefined,
  _workedIndices: readonly number[] = []
): ClassifyEvalResult {
  if (!selectedId) {
    return { complete: false, unplacedCount: 1, unplacedIndices: [0] };
  }
  if (selectedId === config.answer) {
    return { complete: true, status: "correct", wrongIndices: [], traps: [] };
  }
  const pickedIdx = config.statements.findIndex((s) => s.id === selectedId);
  if (pickedIdx < 0) {
    return { complete: false, unplacedCount: 1, unplacedIndices: [0] };
  }
  const trapTag = config.traps?.[selectedId];
  return {
    complete: true,
    status: "wrong",
    wrongIndices: [pickedIdx],
    traps: trapTag ? [trapTag] : [],
  };
}

export function resolveExpectedSurvivors(
  config: CompiledEliminateConfig,
  world: CompiledWorld
): string[] {
  if (config.expectedSurvivors && config.expectedSurvivors.length > 0) {
    return [...config.expectedSurvivors];
  }
  const inferred: string[] = [];
  for (const [unknownId, spec] of Object.entries(world.unknowns)) {
    if (spec.one_of === config.cards) {
      const truthVal = world.truth[unknownId];
      if (truthVal) inferred.push(truthVal);
    }
  }
  return inferred;
}

/**
 * Evaluates an `eliminate@1` submission against expected survivors.
 */
export function evaluateEliminate(
  config: CompiledEliminateConfig,
  world: CompiledWorld,
  eliminatedIds: readonly string[]
): EliminateEvalResult {
  const collection = world.collections[config.cards] ?? {};
  const entityIds = Object.keys(collection);
  const eliminatedSet = new Set(eliminatedIds);
  const expectedSet = new Set(resolveExpectedSurvivors(config, world));

  const survivors: string[] = [];
  const wrongIds: string[] = [];

  for (const entityId of entityIds) {
    const isEliminated = eliminatedSet.has(entityId);
    if (!isEliminated) {
      survivors.push(entityId);
    }
    const shouldSurvive = expectedSet.has(entityId);
    if ((shouldSurvive && isEliminated) || (!shouldSurvive && !isEliminated)) {
      wrongIds.push(entityId);
    }
  }

  return {
    status: wrongIds.length === 0 ? "correct" : "wrong",
    survivors,
    wrongIds,
  };
}

/**
 * Returns the exact attribute references revealed by `world.shown` and unlocked clues.
 */
export function getRevealedAttributeRefs(
  world: CompiledWorld,
  revealedClueIds: readonly string[]
): Set<string> {
  const refs = new Set<string>(world.shown);
  for (const clueId of revealedClueIds) {
    const clue = world.clues[clueId];
    if (!clue?.reveals) continue;
    for (const ref of clue.reveals) {
      refs.add(ref);
    }
  }
  return refs;
}

/**
 * Projects only the attributes a player is epistemically allowed to see so unrevealed
 * truth cannot leak into `eliminate@1` suspect cards.
 */
export function getVisibleEntityAttributes(
  world: CompiledWorld,
  collectionName: string,
  entityId: string,
  revealedClueIds: readonly string[]
): Record<string, string | number | boolean> {
  const entity = world.collections[collectionName]?.[entityId];
  if (!entity) return {};
  const refs = getRevealedAttributeRefs(world, revealedClueIds);
  const visible: Record<string, string | number | boolean> = {};
  for (const [attr, value] of Object.entries(entity)) {
    if (refs.has(`${collectionName}.${attr}`) || refs.has(`${entityId}.${attr}`)) {
      visible[attr] = value;
    }
  }
  return visible;
}

