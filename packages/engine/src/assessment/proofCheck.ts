import type {
  CompiledClassifyConfig,
  CompiledEliminateConfig,
  CompiledWorld,
  ProofSpec,
  ProofStatusSchema,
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
  if (selectedAnswer !== proofSpec.answer) {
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

/**
 * Evaluates a `classify@1` submission in item order (0..N-1), preserving traps cleanly.
 */
export function evaluateClassify(
  config: CompiledClassifyConfig,
  assignments: Readonly<Record<number, string>>,
  workedIndices: readonly number[] = []
): ClassifyEvalResult {
  const validBins = new Set(config.bins.map((b) => b.id));
  const workedSet = new Set(workedIndices);
  const unplacedIndices: number[] = [];

  for (let idx = 0; idx < config.items.length; idx++) {
    const item = config.items[idx];
    if (!item || item.locked || workedSet.has(idx)) continue;
    const picked = assignments[idx];
    if (!picked || picked === "unsorted" || !validBins.has(picked)) {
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

  for (let idx = 0; idx < config.items.length; idx++) {
    const item = config.items[idx];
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

