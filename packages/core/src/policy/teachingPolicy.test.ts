import { describe, expect, it } from "vitest";
import { getTeachingPolicy } from "./teachingPolicy.js";

describe("TeachingPolicy (TA-01)", () => {
  it("enforces Rank 1 scaffolding and Rank 2+ stricter policies", () => {
    const r1 = getTeachingPolicy("R1");
    expect(r1.showWrongItems).toBe(true);
    expect(r1.hintOfferAfterWrongs).toBe(1);
    expect(r1.watsonProofCheckBeforeAccuse).toBe(true);
    expect(r1.wrongAccuseStarCost).toBe(1);

    const r2 = getTeachingPolicy("R2");
    expect(r2.showWrongItems).toBe(false);
    expect(r2.hintOfferAfterWrongs).toBeNull();
    expect(r2.watsonProofCheckBeforeAccuse).toBe(false);
    expect(r2.wrongAccuseStarCost).toBe(2);
  });
});
