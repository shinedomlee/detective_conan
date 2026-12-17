import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CaseProgramV1Schema, type CaseProgramV1 } from "@dc/core";
import { runBotPlaythrough, type BotScenario } from "./botRunner.js";

function loadCase1Program(): CaseProgramV1 {
  const filePath = path.resolve(
    __dirname,
    "../../../../dist/packs/cb1-airport/cb1-01-lost-boarding-pass.case.json"
  );
  return CaseProgramV1Schema.parse(JSON.parse(fs.readFileSync(filePath, "utf8")));
}

describe("BotRunner & VM Snapshot Equivalence (EN-04, NF-11)", () => {
  const scenarios: BotScenario[] = [
    { type: "happy_path" },
    { type: "trigger_trap", trapId: "F1-T1" },
    { type: "trigger_trap", trapId: "F1-T3" },
    { type: "unproved_accuse_then_prove" },
    { type: "wrong_accuse_then_prove" },
    { type: "use_all_hints" },
  ];

  it("matches continuous execution and step-by-step JSON snapshot round-trips across all Case 1 scenarios", () => {
    const program = loadCase1Program();

    for (const scenario of scenarios) {
      const direct = runBotPlaythrough(program, scenario, { snapshotRoundTripEveryStep: false });
      const rehydrated = runBotPlaythrough(program, scenario, { snapshotRoundTripEveryStep: true });

      expect(rehydrated.finalState).toEqual(direct.finalState);
      expect(rehydrated.events).toEqual(direct.events);
      expect(direct.finalState.completed).toBe(true);
      expect(direct.finalState.earnedCards).toContain("F1");
      expect(direct.finalState.carryPrompts).toEqual(["s.cb1-01.carry.001"]);
      expect(direct.finalState.tools.clues).toEqual(["K1", "K2"]);
    }
  });

  it("verifies unproved accusation gate does not deduct stars while wrong accusation deducts 1 star at R1", () => {
    const program = loadCase1Program();

    const unproved = runBotPlaythrough(program, { type: "unproved_accuse_then_prove" });
    expect(unproved.finalState.reputationStars).toBe(3);
    expect(unproved.events.some((e) => e.proofStatus === "right_unproved" && e.status === "partial")).toBe(true);
    expect(unproved.events.some((e) => e.proofStatus === "proved" && e.status === "correct")).toBe(true);

    const wrongAccuse = runBotPlaythrough(program, { type: "wrong_accuse_then_prove" });
    expect(wrongAccuse.finalState.reputationStars).toBe(2);
    expect(wrongAccuse.events.some((e) => e.proofStatus === "wrong" && e.status === "wrong")).toBe(true);
  });

  it("completes all 8 Casebook 1 cases deterministically with continuous vs per-step snapshot parity", () => {
    const packDir = path.resolve(__dirname, "../../../../dist/packs/cb1-airport");
    const caseFiles = fs
      .readdirSync(packDir)
      .filter((f) => f.startsWith("cb1-") && f.endsWith(".case.json"))
      .sort();
    expect(caseFiles).toHaveLength(8);

    for (const file of caseFiles) {
      const prog = CaseProgramV1Schema.parse(JSON.parse(fs.readFileSync(path.join(packDir, file), "utf8")));
      const direct = runBotPlaythrough(prog, { type: "happy_path" }, { snapshotRoundTripEveryStep: false });
      const rehydrated = runBotPlaythrough(prog, { type: "happy_path" }, { snapshotRoundTripEveryStep: true });

      expect(direct.finalState.completed).toBe(true);
      expect(direct.finalState.reputationStars).toBe(3);
      expect(rehydrated.finalState).toEqual(direct.finalState);
      expect(rehydrated.events).toEqual(direct.events);

      // Exercise Level-3 @worked-item hint path and accusation recovery paths on every Casebook 1 case
      const hinted = runBotPlaythrough(prog, { type: "use_all_hints" });
      expect(hinted.finalState.completed).toBe(true);
      const wrongRecover = runBotPlaythrough(prog, { type: "wrong_accuse_then_prove" });
      expect(wrongRecover.finalState.completed).toBe(true);
      expect(wrongRecover.finalState.reputationStars).toBe(2);
    }

    // Verify trap triggering across M2 components directly on CB1-02 (venn), CB1-05 (timeline), CB1-07 (suppose)
    const load = (name: string) => CaseProgramV1Schema.parse(JSON.parse(fs.readFileSync(path.join(packDir, name), "utf8")));
    expect(runBotPlaythrough(load("cb1-02-wrong-suitcase.case.json"), { type: "trigger_trap", trapId: "F2-T1" }).events.some((e) => e.traps.includes("F2-T1"))).toBe(true);
    expect(runBotPlaythrough(load("cb1-05-late-snack-trolley.case.json"), { type: "trigger_trap", trapId: "D3-T1" }).events.some((e) => e.traps.includes("D3-T1"))).toBe(true);
    expect(runBotPlaythrough(load("cb1-07-three-witnesses.case.json"), { type: "trigger_trap", trapId: "D5-T1" }).events.some((e) => e.traps.includes("D5-T1"))).toBe(true);
  });

  it("solves and triggers traps across M3 components (choose@1, link@1, probe@1, meter@1)", () => {
    const base = loadCase1Program();
    const m3Program: CaseProgramV1 = {
      ...base,
      header: { ...base.header, id: "SYNTH-M3" },
      requires: { ...base.requires, components: { choose: 1, link: 1, probe: 1, meter: 1 } },
      program: [
        {
          op: "interact",
          id: "c1",
          component: "choose@1",
          assesses: ["E1.R1.a"],
          mode: "play",
          config: {
            options: [{ id: "o1", textKey: "s.o1" }, { id: "o2", textKey: "s.o2" }],
            answer: "o1",
            evidence: [{ id: "e1", textKey: "s.e1" }, { id: "e2", textKey: "s.e2" }],
            validSupportClues: ["e1"],
            traps: { o2: "E1-T1" },
            wrongClueTrap: "E1-T2",
          },
          hints: ["s.h1", "s.h2", "@worked-item"],
          outcomes: { correct: "L_link", else: "L_c1_retry" },
        },
        { op: "goto", to: "L_link" },
        {
          op: "interact",
          id: "l1",
          component: "link@1",
          assesses: ["E2.R1.a"],
          mode: "play",
          config: {
            nodes: [
              { id: "a", labelKey: "s.a", group: "left" },
              { id: "b", labelKey: "s.b", group: "right" },
              { id: "c", labelKey: "s.c", group: "right" },
            ],
            solution: [{ from: "a", to: "b" }],
            traps: { "a->c": "E2-T1" },
          },
          hints: ["s.h1", "s.h2", "@worked-item"],
          outcomes: { correct: "L_probe", else: "L_l1_retry" },
        },
        {
          op: "interact",
          id: "p1",
          component: "probe@1",
          assesses: ["C2.R1.a"],
          mode: "play",
          config: {
            targetFactor: "wing",
            factors: [
              { id: "wing", labelKey: "s.w", options: [{ id: "wide", labelKey: "s.w1" }, { id: "narrow", labelKey: "s.w2" }] },
              { id: "weight", labelKey: "s.wt", options: [{ id: "light", labelKey: "s.wt1" }, { id: "heavy", labelKey: "s.wt2" }] },
            ],
            baseline: { wing: "wide", weight: "light" },
            baselineResultKey: "s.r0",
            outcomes: [{ when: { wing: "narrow", weight: "light" }, resultKey: "s.r1" }],
            defaultResultKey: "s.r0",
            conclusions: [{ id: "c1", textKey: "s.c1" }, { id: "c2", textKey: "s.c2" }],
            answer: "c1",
            requireFairTest: true,
            unfairTestTrap: "C2-T1",
            traps: { c2: "C2-T2" },
          },
          hints: ["s.h1", "s.h2", "@worked-item"],
          outcomes: { correct: "L_meter", else: "L_p1_retry" },
        },
        {
          op: "interact",
          id: "m1",
          component: "meter@1",
          assesses: ["C3.R1.a"],
          mode: "play",
          config: {
            stops: [
              { id: "impossible", labelKey: "s.st0", value: 0 },
              { id: "possible", labelKey: "s.st1", value: 50 },
              { id: "certain", labelKey: "s.st2", value: 100 },
            ],
            items: [{ textKey: "s.m1", answer: "possible", traps: { certain: "C3-T1" } }],
          },
          hints: ["s.h1", "s.h2", "@worked-item"],
          outcomes: { correct: "L_end", else: "L_m1_retry" },
        },
        { op: "end" },
      ],
      labels: {
        L_c1_retry: 0,
        L_link: 2,
        L_l1_retry: 2,
        L_probe: 3,
        L_p1_retry: 3,
        L_meter: 4,
        L_m1_retry: 4,
        L_end: 5,
      },
      entry: 0,
      sourceMap: {
        "0": { file: "m3.case.md", line: 10, beat: "try" },
        "2": { file: "m3.case.md", line: 20, beat: "try" },
        "3": { file: "m3.case.md", line: 30, beat: "try" },
        "4": { file: "m3.case.md", line: 40, beat: "try" },
        "5": { file: "m3.case.md", line: 50, beat: "carry" },
      },
    };

    const happy = runBotPlaythrough(m3Program, { type: "happy_path" }, { snapshotRoundTripEveryStep: true });
    expect(happy.finalState.completed).toBe(true);
    expect(happy.events.every((e) => e.status === "correct")).toBe(true);

    for (const trapId of ["E1-T2", "E2-T1", "C2-T1", "C3-T1"]) {
      const trapRun = runBotPlaythrough(m3Program, { type: "trigger_trap", trapId });
      expect(trapRun.finalState.completed).toBe(true);
      expect(trapRun.events.some((e) => e.traps.includes(trapId))).toBe(true);
    }

    const hintsRun = runBotPlaythrough(m3Program, { type: "use_all_hints" });
    expect(hintsRun.finalState.completed).toBe(true);
  });

  it("completes all CB2 (6 cases), CB3 (5 cases), and CHECK-R1 (2 check cases) deterministically with M3 traps", () => {
    const verifyStoryPack = (dirName: string, prefix: string, expectedCount: number) => {
      const packDir = path.resolve(__dirname, `../../../../dist/packs/${dirName}`);
      const caseFiles = fs
        .readdirSync(packDir)
        .filter((f) => f.startsWith(prefix) && f.endsWith(".case.json"))
        .sort();
      expect(caseFiles).toHaveLength(expectedCount);

      for (const file of caseFiles) {
        const prog = CaseProgramV1Schema.parse(JSON.parse(fs.readFileSync(path.join(packDir, file), "utf8")));
        const direct = runBotPlaythrough(prog, { type: "happy_path" }, { snapshotRoundTripEveryStep: false });
        const rehydrated = runBotPlaythrough(prog, { type: "happy_path" }, { snapshotRoundTripEveryStep: true });

        expect(direct.finalState.completed).toBe(true);
        expect(direct.finalState.reputationStars).toBe(3);
        expect(rehydrated.finalState).toEqual(direct.finalState);
        expect(rehydrated.events).toEqual(direct.events);

        const hinted = runBotPlaythrough(prog, { type: "use_all_hints" });
        expect(hinted.finalState.completed).toBe(true);
        const wrongRecover = runBotPlaythrough(prog, { type: "wrong_accuse_then_prove" });
        expect(wrongRecover.finalState.completed).toBe(true);
        expect(wrongRecover.finalState.reputationStars).toBe(2);
      }
      return packDir;
    };

    const cb2Dir = verifyStoryPack("cb2-school", "cb2-", 6);
    const cb3Dir = verifyStoryPack("cb3-kitchen", "cb3-", 5);

    const loadPackFile = (dir: string, file: string) =>
      CaseProgramV1Schema.parse(JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")));

    expect(runBotPlaythrough(loadPackFile(cb2Dir, "cb2-01-science-fair-volcano.case.json"), { type: "trigger_trap", trapId: "E1-T2" }).events.some((e) => e.traps.includes("E1-T2"))).toBe(true);
    expect(runBotPlaythrough(loadPackFile(cb2Dir, "cb2-01-science-fair-volcano.case.json"), { type: "trigger_trap", trapId: "E2-T1" }).events.some((e) => e.traps.includes("E2-T1"))).toBe(true);
    expect(runBotPlaythrough(loadPackFile(cb2Dir, "cb2-02-wilted-bean-plant.case.json"), { type: "trigger_trap", trapId: "I1-T1" }).events.some((e) => e.traps.includes("I1-T1"))).toBe(true);
    expect(runBotPlaythrough(loadPackFile(cb2Dir, "cb2-05-lucky-quiz-pencil.case.json"), { type: "trigger_trap", trapId: "I3-T1" }).events.some((e) => e.traps.includes("I3-T1"))).toBe(true);
    expect(runBotPlaythrough(loadPackFile(cb3Dir, "cb3-02-mystery-cookie-jar.case.json"), { type: "trigger_trap", trapId: "C3-T1" }).events.some((e) => e.traps.includes("C3-T1"))).toBe(true);
    expect(runBotPlaythrough(loadPackFile(cb3Dir, "cb3-03-shiny-ad-juice-box.case.json"), { type: "trigger_trap", trapId: "C4-T1" }).events.some((e) => e.traps.includes("C4-T1"))).toBe(true);

    const checkDir = path.resolve(__dirname, "../../../../dist/packs/check-r1");
    const checkFiles = fs
      .readdirSync(checkDir)
      .filter((f) => f.startsWith("check-r1-") && f.endsWith(".case.json"))
      .sort();
    expect(checkFiles).toHaveLength(2);
    for (const file of checkFiles) {
      const prog = CaseProgramV1Schema.parse(JSON.parse(fs.readFileSync(path.join(checkDir, file), "utf8")));
      const direct = runBotPlaythrough(prog, { type: "happy_path" }, { snapshotRoundTripEveryStep: false });
      const rehydrated = runBotPlaythrough(prog, { type: "happy_path" }, { snapshotRoundTripEveryStep: true });
      expect(direct.finalState.completed).toBe(true);
      expect(rehydrated.finalState).toEqual(direct.finalState);
      expect(direct.events.length).toBeGreaterThanOrEqual(5);
      expect(direct.events.every((e) => e.isCheckPack === true)).toBe(true);
    }
  });
});

