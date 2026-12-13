import { describe, expect, it } from "vitest";
import {
  ClueLogicError,
  UNREVEALED_SENTINEL,
  collectClueNumericLiterals,
  collectReferencedAttributes,
  evaluateClueLogic,
  parseClueLogic,
  validateClueLogicSymbols,
  type ClueEvaluationWorld,
} from "./clueLogic.js";

const sampleWorld: ClueEvaluationWorld = {
  collections: {
    people: {
      ali: { cap: "red", flight: "Osaka", time: "10:05" },
      mei: { cap: "none", flight: "Tokyo", time: "10:15" },
      raj: { cap: "blue", flight: "Bangkok", time: "10:40" },
    },
  },
  unknowns: { owner: { one_of: "people" } },
  assignment: { owner: "mei" },
  order: ["trolley", "boarding", "takeoff"],
};

describe("Clue Logic v0.1 parser & evaluator", () => {
  it("evaluates attribute equality and boolean connectives with proper precedence", () => {
    const ast = parseClueLogic("owner.flight = 'Tokyo' and not owner.cap = 'red'");
    expect(evaluateClueLogic(ast, sampleWorld)).toBe(true);

    const implied = parseClueLogic("owner.cap = 'red' implies owner.flight = 'Osaka'");
    expect(evaluateClueLogic(implied, sampleWorld)).toBe(true);
    expect(
      evaluateClueLogic(implied, { ...sampleWorld, assignment: { owner: "ali" } })
    ).toBe(true);
  });

  it("evaluates list membership, time ranges, order, and count predicates", () => {
    expect(evaluateClueLogic(parseClueLogic("owner in [ali, mei]"), sampleWorld)).toBe(true);
    expect(evaluateClueLogic(parseClueLogic("owner in [ali, raj]"), sampleWorld)).toBe(false);
    expect(evaluateClueLogic(parseClueLogic("owner.time in 10:00..10:20"), sampleWorld)).toBe(true);
    expect(evaluateClueLogic(parseClueLogic("trolley before boarding"), sampleWorld)).toBe(true);
    expect(evaluateClueLogic(parseClueLogic("takeoff after boarding"), sampleWorld)).toBe(true);
    expect(evaluateClueLogic(parseClueLogic("count(people where cap = 'red') = 1"), sampleWorld)).toBe(true);
  });

  it("collects referenced collection attributes for epistemic visibility analysis", () => {
    const ast = parseClueLogic("owner.flight = 'Tokyo' and count(people where cap = 'red') = 1");
    const refs = collectReferencedAttributes(ast, sampleWorld.unknowns, sampleWorld.collections);
    expect(refs).toEqual(new Set(["people.flight", "people.cap"]));
  });

  it("normalizes time literals in 'in [...]' and guards relational ops against UNREVEALED_SENTINEL", () => {
    expect(evaluateClueLogic(parseClueLogic("owner.time in [10:05, 10:15]"), sampleWorld)).toBe(true);
    const unrevealedWorld: ClueEvaluationWorld = {
      ...sampleWorld,
      collections: {
        people: {
          ...sampleWorld.collections.people,
          mei: { cap: "none", flight: "Tokyo", time: UNREVEALED_SENTINEL },
        },
      },
    };
    expect(evaluateClueLogic(parseClueLogic("owner.time < 10:00"), unrevealedWorld)).toBe(false);
    expect(evaluateClueLogic(parseClueLogic("owner.time > 09:00"), unrevealedWorld)).toBe(false);
  });

  it("validates clue logic symbols and extracts numeric literals (CC-03)", () => {
    const valid = parseClueLogic("owner.flight = 'Tokyo' and count(people where cap = 'red') = 1");
    expect(validateClueLogicSymbols(valid, sampleWorld.unknowns, sampleWorld.collections)).toEqual([]);

    const bad = parseClueLogic("ownr.fligt = 'Tokyo' and count(pepole where cap = 'red') = 0");
    const errs = validateClueLogicSymbols(bad, sampleWorld.unknowns, sampleWorld.collections);
    expect(errs.length).toBeGreaterThanOrEqual(2);

    expect(collectClueNumericLiterals(parseClueLogic("owner.time in 10:00..10:20 and count(people where cap = 'red') = 1"))).toEqual([
      600,
      620,
      1,
    ]);
  });

  it("rejects malformed syntax with offset", () => {
    expect(() => parseClueLogic("owner.flight =")).toThrow(ClueLogicError);
    expect(() => parseClueLogic("owner.time in 25:00..26:00")).toThrow(ClueLogicError);
  });
});
