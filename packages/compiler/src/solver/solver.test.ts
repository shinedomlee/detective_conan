import { describe, expect, it } from "vitest";
import type { CompiledWorld } from "@dc/core";
import { EpistemicBacktrackingSolver } from "./epistemicSolver.js";

function makeCase1World(): CompiledWorld {
  return {
    collections: {
      people: {
        ali: { cap: "red", flight: "Osaka" },
        mei: { cap: "none", flight: "Tokyo" },
        raj: { cap: "blue", flight: "Bangkok" },
      },
    },
    shown: ["people.cap"],
    unknowns: { owner: { one_of: "people" } },
    truth: { owner: "mei" },
    clues: {
      K1: {
        id: "K1",
        textKey: "s.k1",
        source: "saw",
        by: "bumble",
        logic: "owner.flight = 'Tokyo'",
        truthful: true,
      },
      K2: {
        id: "K2",
        textKey: "s.k2",
        source: "document",
        reveals: ["people.flight"],
        truthful: true,
      },
    },
  };
}

describe("EpistemicBacktrackingSolver (CC-06, CC-07, CC-10)", () => {
  const solver = new EpistemicBacktrackingSolver();

  it("requires {K1, K2} for Case 1 and blocks premature proof by {K1} alone", () => {
    const res = solver.solve({
      file: "cb1-01.case.md",
      world: makeCase1World(),
      accusations: [{ unknown: "owner", line: 80, revealedCluesBefore: ["K1", "K2"] }],
    });

    expect(res.diagnostics).toEqual([]);
    expect(res.proofs["owner"]).toEqual({
      answer: "mei",
      sets: [["K1", "K2"]],
    });

    // Without K2 revealing people.flight, K1 alone is epistemically ambiguous!
    const premature = solver.solve({
      file: "cb1-01.case.md",
      world: makeCase1World(),
      accusations: [{ unknown: "owner", line: 80, revealedCluesBefore: ["K1"] }],
    });
    expect(premature.diagnostics.some((d) => d.code === "CC-06")).toBe(true);
  });

  it("prevents closed-world leak via __UNREVEALED_OTHER__ sentinel", () => {
    const world: CompiledWorld = {
      collections: {
        people: {
          ali: { flight: "Osaka" },
          mei: { flight: "Tokyo" },
        },
      },
      shown: [],
      unknowns: { owner: { one_of: "people" } },
      truth: { owner: "mei" },
      clues: {
        K1: {
          id: "K1",
          textKey: "s.k1",
          source: "saw",
          logic: "owner.flight != 'Osaka'",
          truthful: true,
        },
      },
    };
    // Because people.flight is unrevealed, Ali's flight could be __UNREVEALED_OTHER__ != 'Osaka'
    const res = solver.solve({
      file: "leak.case.md",
      world,
      accusations: [{ unknown: "owner", line: 10, revealedCluesBefore: ["K1"] }],
    });
    expect(res.diagnostics.some((d) => d.code === "CC-06")).toBe(true);
  });

  it("rejects 0-solution and 2-solution cases (CC-06)", () => {
    const zeroSol = makeCase1World();
    zeroSol.clues["K3"] = {
      id: "K3",
      textKey: "s.k3",
      source: "saw",
      logic: "owner.cap = 'red'",
      truthful: true,
    };
    expect(
      solver.solve({
        file: "zero.case.md",
        world: zeroSol,
        accusations: [{ unknown: "owner", line: 1, revealedCluesBefore: ["K1", "K2", "K3"] }],
      }).diagnostics.some((d) => d.code === "CC-06")
    ).toBe(true);

    const twoSol = makeCase1World();
    twoSol.collections["people"]!["sara"] = { cap: "green", flight: "Tokyo" };
    expect(
      solver.solve({
        file: "two.case.md",
        world: twoSol,
        accusations: [{ unknown: "owner", line: 1, revealedCluesBefore: ["K1", "K2"] }],
      }).diagnostics.some((d) => d.code === "CC-06")
    ).toBe(true);
  });

  it("excludes supersets from minimal proof sets (CC-07)", () => {
    const world = makeCase1World();
    world.clues["K3"] = {
      id: "K3",
      textKey: "s.k3",
      source: "saw",
      logic: "owner.cap = 'none'",
      truthful: true,
    };
    const res = solver.solve({
      file: "minimal.case.md",
      world,
      accusations: [{ unknown: "owner", line: 1, revealedCluesBefore: ["K1", "K2", "K3"] }],
    });
    expect(res.diagnostics).toEqual([]);
    // Both {K3} alone (since people.cap is in shown!) and {K1, K2} are minimal; {K1, K3} or {K1, K2, K3} must NOT appear.
    expect(res.proofs["owner"]?.sets).toEqual([["K1", "K2"], ["K3"]]);
  });

  it("catches untruthful clues that evaluate true under world.truth (CC-10)", () => {
    const world = makeCase1World();
    world.clues["K_LIE"] = {
      id: "K_LIE",
      textKey: "s.lie",
      source: "heard",
      logic: "owner.flight = 'Tokyo'",
      truthful: false,
    };
    const res = solver.solve({
      file: "lie.case.md",
      world,
      accusations: [{ unknown: "owner", line: 1, revealedCluesBefore: ["K1", "K2"] }],
    });
    expect(res.diagnostics.some((d) => d.code === "CC-10")).toBe(true);
  });

  it("handles boolean domains cleanly without a fictitious 3rd state and numeric < on unrevealed attributes", () => {
    const boolWorld: CompiledWorld = {
      collections: {
        people: {
          ali: { hasKey: true },
          mei: { hasKey: false },
        },
      },
      shown: [],
      unknowns: { culprit: { one_of: "people" } },
      truth: { culprit: "mei" },
      clues: {
        K1: { id: "K1", textKey: "s.1", source: "saw", logic: "culprit.hasKey != true", truthful: true },
        K2: { id: "K2", textKey: "s.2", source: "saw", logic: "culprit.hasKey != false", truthful: true },
      },
    };
    // Both K1 and K2 together are contradictory even unrevealed because booleans only have {true, false}
    const boolRes = solver.solve({
      file: "bool.case.md",
      world: boolWorld,
      accusations: [{ unknown: "culprit", line: 1, revealedCluesBefore: ["K1", "K2"] }],
    });
    expect(boolRes.diagnostics.some((d) => d.code === "CC-06")).toBe(true);

    const numWorld: CompiledWorld = {
      collections: {
        people: {
          ali: { age: 12 },
          mei: { age: 15 },
        },
      },
      shown: [],
      unknowns: { owner: { one_of: "people" } },
      truth: { owner: "ali" },
      clues: {
        K1: { id: "K1", textKey: "s.1", source: "saw", logic: "owner.age < 13", truthful: true },
      },
    };
    // Because people.age is unrevealed, mei could have age < 13 (e.g. 11), so K1 alone is ambiguous
    const numRes = solver.solve({
      file: "num.case.md",
      world: numWorld,
      accusations: [{ unknown: "owner", line: 1, revealedCluesBefore: ["K1"] }],
    });
    expect(numRes.diagnostics.some((d) => d.code === "CC-06")).toBe(true);
  });

  it("supports cantTellExpected: true mid-case accusations while still rejecting contradicted truth", () => {
    const res = solver.solve({
      file: "cant-tell.case.md",
      world: makeCase1World(),
      accusations: [
        { unknown: "owner", line: 30, revealedCluesBefore: ["K1"], cantTellExpected: true },
        { unknown: "owner", line: 80, revealedCluesBefore: ["K1", "K2"], cantTellExpected: false },
      ],
    });
    expect(res.diagnostics).toEqual([]);
    expect(res.proofs["owner"]).toEqual({ answer: "mei", sets: [["K1", "K2"]] });
  });

  it("solves a 6-entity / 12-clue synthetic world well within budget and 50 ms", () => {
    const syntheticWorld: CompiledWorld = {
      collections: {
        people: {
          p1: { cap: "red", flight: "Osaka", bag: "duffel", gate: "G1" },
          p2: { cap: "blue", flight: "Tokyo", bag: "roller", gate: "G7" },
          p3: { cap: "none", flight: "Tokyo", bag: "backpack", gate: "G7" },
          p4: { cap: "green", flight: "Bangkok", bag: "roller", gate: "G3" },
          p5: { cap: "red", flight: "Seoul", bag: "tote", gate: "G2" },
          p6: { cap: "none", flight: "Paris", bag: "duffel", gate: "G9" },
        },
      },
      shown: ["people.cap"],
      unknowns: { owner: { one_of: "people" } },
      truth: { owner: "p3" },
      clues: {
        K1: { id: "K1", textKey: "s.1", source: "saw", logic: "owner.flight = 'Tokyo'", truthful: true },
        K2: { id: "K2", textKey: "s.2", source: "document", reveals: ["people.flight"], truthful: true },
        K3: { id: "K3", textKey: "s.3", source: "saw", logic: "owner.bag = 'backpack'", truthful: true },
        K4: { id: "K4", textKey: "s.4", source: "document", reveals: ["people.bag"], truthful: true },
        K5: { id: "K5", textKey: "s.5", source: "heard", logic: "owner.gate = 'G7'", truthful: true },
        K6: { id: "K6", textKey: "s.6", source: "document", reveals: ["people.gate"], truthful: true },
        K7: { id: "K7", textKey: "s.7", source: "saw", logic: "owner.cap != 'blue'", truthful: true },
        K8: { id: "K8", textKey: "s.8", source: "saw", logic: "owner.cap != 'red'", truthful: true },
        K9: { id: "K9", textKey: "s.9", source: "heard", logic: "owner.flight != 'Osaka'", truthful: true },
        K10: { id: "K10", textKey: "s.10", source: "object", logic: "owner.gate != 'G1'", truthful: true },
        K11: { id: "K11", textKey: "s.11", source: "object", logic: "owner.bag != 'duffel'", truthful: true },
        K12: { id: "K12", textKey: "s.12", source: "saw", logic: "owner.cap = 'none'", truthful: true },
      },
    };
    // Warm up JIT once before measuring; strict < 50ms regression lives in compiler.bench.ts
    solver.solve({
      file: "synthetic.case.md",
      world: syntheticWorld,
      accusations: [
        { unknown: "owner", line: 1, revealedCluesBefore: Object.keys(syntheticWorld.clues) },
      ],
    });
    const t0 = performance.now();
    const out = solver.solve({
      file: "synthetic.case.md",
      world: syntheticWorld,
      accusations: [
        { unknown: "owner", line: 1, revealedCluesBefore: Object.keys(syntheticWorld.clues) },
      ],
    });
    const ms = performance.now() - t0;
    expect(out.diagnostics).toEqual([]);
    expect(ms).toBeLessThan(250);
    expect(out.evaluationsUsed).toBeLessThan(20_000);
    expect(out.proofs["owner"]?.sets.some((s) => s.join(",") === "K3,K4")).toBe(true);
  });
});
