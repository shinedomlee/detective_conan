import type { Rank } from "../schemas/registry.js";

export interface MasteryCriteria {
  minSolves: number;
  minSettings: number;
  requireProved: boolean;
  maxHints: number;
  maxRetries: number;
  minSpacingDays: number;
}

export interface TeachingPolicy {
  rank: Rank;
  showWrongItems: boolean;
  hintOfferAfterWrongs: number | null;
  watsonProofCheckBeforeAccuse: boolean;
  wrongAccuseStarCost: number;
  startingStars: number;
  masteryCriteria: MasteryCriteria;
}

const DEFAULT_MASTERY: MasteryCriteria = {
  minSolves: 3,
  minSettings: 2,
  requireProved: true,
  maxHints: 0,
  maxRetries: 1,
  minSpacingDays: 7,
};

export const TEACHING_POLICIES: Record<Rank, TeachingPolicy> = {
  R1: {
    rank: "R1",
    showWrongItems: true,
    hintOfferAfterWrongs: 1,
    watsonProofCheckBeforeAccuse: true,
    wrongAccuseStarCost: 1,
    startingStars: 3,
    masteryCriteria: DEFAULT_MASTERY,
  },
  R2: {
    rank: "R2",
    showWrongItems: false,
    hintOfferAfterWrongs: null,
    watsonProofCheckBeforeAccuse: false,
    wrongAccuseStarCost: 2,
    startingStars: 3,
    masteryCriteria: DEFAULT_MASTERY,
  },
  R3: {
    rank: "R3",
    showWrongItems: false,
    hintOfferAfterWrongs: null,
    watsonProofCheckBeforeAccuse: false,
    wrongAccuseStarCost: 2,
    startingStars: 3,
    masteryCriteria: DEFAULT_MASTERY,
  },
  R4: {
    rank: "R4",
    showWrongItems: false,
    hintOfferAfterWrongs: null,
    watsonProofCheckBeforeAccuse: false,
    wrongAccuseStarCost: 2,
    startingStars: 3,
    masteryCriteria: DEFAULT_MASTERY,
  },
};

export function getTeachingPolicy(rank: Rank): TeachingPolicy {
  return TEACHING_POLICIES[rank];
}
