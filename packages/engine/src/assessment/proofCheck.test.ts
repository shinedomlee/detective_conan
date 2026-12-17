import { describe, expect, it } from "vitest";
import type {
  CompiledClassifyConfig,
  CompiledEliminateConfig,
  CompiledGridConfig,
  CompiledSegmentConfig,
  CompiledSupposeConfig,
  CompiledTimelineConfig,
  CompiledVennConfig,
  CompiledWorld,
  ProofSpec,
} from "@dc/core";
import {
  evaluateClassify,
  evaluateEliminate,
  evaluateGrid,
  evaluateSegment,
  evaluateSuppose,
  evaluateTimeline,
  evaluateVenn,
  getRevealedAttributeRefs,
  getVisibleEntityAttributes,
  verifyProof,
} from "./proofCheck.js";

describe("proofCheck & epistemic attribute visibility", () => {
  const proofSpec: ProofSpec = {
    answer: "mei",
    sets: [["K1", "K2"]],
  };

  it("classifies proved, right_unproved, and wrong accusations", () => {
    expect(verifyProof(proofSpec, "mei", ["K1", "K2"])).toEqual({
      proofStatus: "proved",
      matchedSet: ["K1", "K2"],
      missingClues: [],
    });

    expect(verifyProof(proofSpec, "mei", ["K1"])).toEqual({
      proofStatus: "right_unproved",
      matchedSet: null,
      missingClues: ["K2"],
    });

    expect(verifyProof(proofSpec, "ali", ["K1", "K2"])).toEqual({
      proofStatus: "wrong",
      matchedSet: null,
      missingClues: [],
    });
  });

  it("evaluates classify@1 respecting locked demo items and worked items in item order", () => {
    const config: CompiledClassifyConfig = {
      variant: "bins",
      bins: [
        { id: "saw", labelKey: "s.saw" },
        { id: "heard", labelKey: "s.heard" },
        { id: "thinks", labelKey: "s.thinks" },
      ],
      items: [
        { textKey: "s.1", answer: "saw", traps: { heard: "F1-T3", thinks: "F1-T2" } },
        { textKey: "s.2", answer: "thinks", locked: true },
        { textKey: "s.3", answer: "heard", traps: { saw: "F1-T3", thinks: "F1-T2" } },
        { textKey: "s.6", answer: "thinks", traps: { saw: "F1-T1", heard: "F1-T1" } },
      ],
    };

    const incomplete = evaluateClassify(config, { 0: "saw" });
    expect(incomplete).toEqual({
      complete: false,
      unplacedCount: 2,
      unplacedIndices: [2, 3],
    });

    const wrong = evaluateClassify(config, { 0: "saw", 1: "saw", 2: "saw", 3: "saw" });
    expect(wrong).toEqual({
      complete: true,
      status: "wrong",
      wrongIndices: [2, 3],
      traps: ["F1-T3", "F1-T1"],
    });

    // When item 3 is worked by level-3 hint, submitting item 2 correctly succeeds
    const worked = evaluateClassify(config, { 0: "saw", 2: "heard" }, [3]);
    expect(worked).toEqual({
      complete: true,
      status: "correct",
      wrongIndices: [],
      traps: [],
    });
  });

  it("evaluates eliminate@1 and restricts visible attributes to shown + unlocked clues", () => {
    const world: CompiledWorld = {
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
        K1: { id: "K1", textKey: "k1", source: "saw", truthful: true },
        K2: { id: "K2", textKey: "k2", source: "document", reveals: ["people.flight"], truthful: true },
      },
    };

    // Before K2, flight is hidden
    expect([...getRevealedAttributeRefs(world, ["K1"])]).toEqual(["people.cap"]);
    expect(getVisibleEntityAttributes(world, "people", "mei", ["K1"])).toEqual({ cap: "none" });

    // After K2, flight is visible
    expect(getVisibleEntityAttributes(world, "people", "mei", ["K1", "K2"])).toEqual({
      cap: "none",
      flight: "Tokyo",
    });

    const elimConfig: CompiledEliminateConfig = {
      cards: "people",
      expectedSurvivors: ["mei"],
    };
    expect(evaluateEliminate(elimConfig, world, ["ali", "raj"])).toEqual({
      status: "correct",
      survivors: ["mei"],
      wrongIds: [],
    });
    expect(evaluateEliminate(elimConfig, world, ["ali"])).toEqual({
      status: "wrong",
      survivors: ["mei", "raj"],
      wrongIds: ["raj"],
    });
  });

  it("evaluates all 5 M2 component configs (venn, segment, timeline, grid, suppose)", () => {
    const vennCfg: CompiledVennConfig = {
      circles: [
        { id: "red", labelKey: "k.red" },
        { id: "ribbon", labelKey: "k.rib" },
      ],
      items: [
        { textKey: "k.i1", answer: "red+ribbon", traps: { red: "F2-T1" } },
        { textKey: "k.i2", answer: "neither", locked: true },
      ],
    };
    expect(evaluateVenn(vennCfg, { 0: "red" })).toEqual({
      complete: true,
      status: "wrong",
      wrongIndices: [0],
      traps: ["F2-T1"],
    });
    expect(evaluateVenn(vennCfg, { 0: "red+ribbon" })).toEqual({
      complete: true,
      status: "correct",
      wrongIndices: [],
      traps: [],
    });

    const segCfg: CompiledSegmentConfig = {
      items: [
        { tokenKeys: ["t0", "t1", "t2", "t3"], splitAfter: 1, traps: { "0": "F1-T1" } },
      ],
    };
    expect(evaluateSegment(segCfg, {})).toEqual({
      complete: false,
      unplacedCount: 1,
      unplacedIndices: [0],
    });
    expect(evaluateSegment(segCfg, { 0: 0 })).toEqual({
      complete: true,
      status: "wrong",
      wrongIndices: [0],
      traps: ["F1-T1"],
    });
    expect(evaluateSegment(segCfg, { 0: 1 })).toEqual({
      complete: true,
      status: "correct",
      wrongIndices: [],
      traps: [],
    });

    const timeCfg: CompiledTimelineConfig = {
      events: [
        { id: "e1", textKey: "k.e1", position: 0, locked: true },
        { id: "e2", textKey: "k.e2", position: 1, traps: { "2": "D3-T1" } },
        { id: "e3", textKey: "k.e3", position: 2 },
      ],
    };
    expect(evaluateTimeline(timeCfg, { e2: 2, e3: 1 })).toEqual({
      complete: true,
      status: "wrong",
      wrongIndices: [1, 2],
      traps: ["D3-T1"],
    });
    expect(evaluateTimeline(timeCfg, { e2: 1, e3: 2 })).toEqual({
      complete: true,
      status: "correct",
      wrongIndices: [],
      traps: [],
    });

    const gridCfg: CompiledGridConfig = {
      rows: [
        { id: "ali", labelKey: "k.a" },
        { id: "mei", labelKey: "k.m" },
      ],
      cols: [
        { id: "tokyo", labelKey: "k.t" },
        { id: "osaka", labelKey: "k.o" },
      ],
      solution: { ali: "osaka", mei: "tokyo" },
      traps: { "ali:tokyo": "D6-T1" },
    };
    expect(
      evaluateGrid(gridCfg, {
        "ali:tokyo": "tick",
        "mei:osaka": "tick",
      })
    ).toEqual({
      complete: true,
      status: "wrong",
      wrongIndices: [0, 1],
      traps: ["D6-T1"],
    });
    expect(
      evaluateGrid(gridCfg, {
        "ali:osaka": "tick",
        "mei:tokyo": "tick",
      })
    ).toEqual({
      complete: true,
      status: "correct",
      wrongIndices: [],
      traps: [],
    });

    const supCfg: CompiledSupposeConfig = {
      statements: [
        { id: "s1", speaker: "ali", textKey: "k.s1", clashesWith: ["s2"] },
        { id: "s2", speaker: "mei", textKey: "k.s2", clashesWith: ["s1"] },
      ],
      answer: "s1",
      traps: { s2: "D5-T1" },
    };
    expect(evaluateSuppose(supCfg, null)).toEqual({
      complete: false,
      unplacedCount: 1,
      unplacedIndices: [0],
    });
    expect(evaluateSuppose(supCfg, "s2")).toEqual({
      complete: true,
      status: "wrong",
      wrongIndices: [1],
      traps: ["D5-T1"],
    });
    expect(evaluateSuppose(supCfg, "s1")).toEqual({
      complete: true,
      status: "correct",
      wrongIndices: [],
      traps: [],
    });
  });
});

