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
});

