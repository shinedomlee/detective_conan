import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CaseProgramV1Schema, getTeachingPolicy, type CaseProgramV1 } from "@dc/core";
import {
  ENGINE_VERSION,
  initVM,
  isEngineVersionCompatible,
  reduceVM,
} from "./stepVm.js";

function loadCase1Program(): CaseProgramV1 {
  const filePath = path.resolve(
    __dirname,
    "../../../../dist/packs/cb1-airport/cb1-01-lost-boarding-pass.case.json"
  );
  return CaseProgramV1Schema.parse(JSON.parse(fs.readFileSync(filePath, "utf8")));
}

describe("Pure Step VM (stepVm)", () => {
  it("checks SemVer compatibility ranges cleanly", () => {
    expect(isEngineVersionCompatible("^0.1.0", ENGINE_VERSION)).toBe(true);
    expect(isEngineVersionCompatible("^0.2.0", ENGINE_VERSION)).toBe(false);
    expect(isEngineVersionCompatible("~0.1.0", "0.1.5")).toBe(true);
    expect(isEngineVersionCompatible(">=0.1.0", "0.2.0")).toBe(true);
    expect(isEngineVersionCompatible("0.1.0", "0.1.1")).toBe(false);
    expect(isEngineVersionCompatible(">=0.1.0 <0.2.0", "0.1.0")).toBe(false);
  });

  it("preserves draft, highlights wrong items, and routes trap feedback cleanly at R1", () => {
    const program = loadCase1Program();
    const policy = getTeachingPolicy("R1");
    let now = 10_000;
    const clock = {
      nowMs: () => (now += 100),
      nowIso: () => new Date(now).toISOString(),
    };

    let { state } = initVM({ profileId: "chris", program, policy, deps: { clock } });
    // Advance through 4 hook lines -> model demo -> 1 model line -> Try interact
    for (let i = 0; i < 4; i++) {
      state = reduceVM(state, { type: "ADVANCE" }, program, policy, { clock }).state;
    }
    expect(program.program[state.pc]?.op).toBe("interact");
    state = reduceVM(state, { type: "COMPLETE_DEMO" }, program, policy, { clock }).state;
    state = reduceVM(state, { type: "ADVANCE" }, program, policy, { clock }).state;

    expect(program.program[state.pc]?.op).toBe("interact");
    expect(state.interactionState?.stepId).toBe("bumble-statement");
    // Item 2 (index 1) is pre-filled from @demo lock
    expect((state.interactionState?.draft as { assignments: Record<number, string> }).assignments).toEqual({
      1: "thinks",
    });

    // Put sentence 6 (index 5) in "saw" -> triggers F1-T1
    const badAssignments = { 0: "saw", 1: "thinks", 2: "heard", 3: "saw", 4: "heard", 5: "saw" };
    state = reduceVM(
      state,
      { type: "UPDATE_DRAFT", draft: { assignments: badAssignments } },
      program,
      policy,
      { clock }
    ).state;

    const wrongRes = reduceVM(
      state,
      {
        type: "SUBMIT_INTERACTION",
        result: {
          status: "wrong",
          traps: ["F1-T1"],
          answer: { assignments: badAssignments },
          attempts: 1,
          hintsUsed: 0,
          durationMs: 500,
        },
      },
      program,
      policy,
      { clock }
    );
    state = wrongRes.state;
    expect(program.program[state.pc]?.op).toBe("feedback");
    expect(wrongRes.effects.some((e) => e.type === "EMIT_EVENT" && e.event.traps.includes("F1-T1"))).toBe(true);

    // Advancing from feedback loops back to retry, preserving draft & wrongIndices & activeFeedback
    state = reduceVM(state, { type: "ADVANCE" }, program, policy, { clock }).state;
    expect(program.program[state.pc]?.op).toBe("interact");
    expect(state.interactionState?.attempts).toBe(1);
    expect(state.interactionState?.wrongIndices).toEqual([5]);
    expect(state.activeFeedback?.trap).toBe("F1-T1");
    expect(
      (state.interactionState?.draft as { assignments: Record<number, string> }).assignments
    ).toEqual(badAssignments);

    // Requesting a hint clears activeFeedback so hint banner displays cleanly
    state = reduceVM(state, { type: "REQUEST_HINT" }, program, policy, { clock }).state;
    expect(state.activeFeedback).toBeNull();
    expect(state.interactionState?.hintsUsed).toBe(1);
  });

  it("supports 3-step hint ladder with worked item locking, replay, and safe PC recovery", () => {
    const program = loadCase1Program();
    const policy = getTeachingPolicy("R1");
    let { state } = initVM({ profileId: "chris", program, policy });

    while (state.interactionState?.stepId !== "bumble-statement") {
      const op = program.program[state.pc]?.op;
      state = reduceVM(
        state,
        op === "interact" ? { type: "COMPLETE_DEMO" } : { type: "ADVANCE" },
        program,
        policy
      ).state;
    }

    const h1 = reduceVM(state, { type: "REQUEST_HINT" }, program, policy);
    state = h1.state;
    expect(state.interactionState?.hintsUsed).toBe(1);
    expect(h1.effects[0]?.type).toBe("SPEAK");

    const h2 = reduceVM(state, { type: "REQUEST_HINT" }, program, policy);
    state = h2.state;
    expect(state.interactionState?.hintsUsed).toBe(2);

    const h3 = reduceVM(state, { type: "REQUEST_HINT" }, program, policy);
    state = h3.state;
    expect(state.interactionState?.hintsUsed).toBe(3);
    expect(state.interactionState?.workedIndices).toEqual([0]);
    expect(
      (state.interactionState?.draft as { assignments: Record<number, string> }).assignments[0]
    ).toBe("saw");

    // Safe recovery lands on start of current beat ("try")
    state = reduceVM(state, { type: "RECOVER_TO_SAFE_PC" }, program, policy).state;
    expect(program.sourceMap[String(state.pc)]?.beat).toBe("try");

    // Replay last interaction restarts cleanly on bumble-statement
    state = reduceVM(state, { type: "REPLAY_LAST_INTERACTION" }, program, policy).state;
    expect(state.interactionState?.stepId).toBe("bumble-statement");
    expect(state.interactionState?.hintsUsed).toBe(0);

    // JUMP_TO_LABEL across beats updates safeReturnPc properly (EN-20)
    const proveLabelPc = program.labels["__retry_passengers"]!;
    state = reduceVM(state, { type: "JUMP_TO_LABEL", label: "__retry_passengers" }, program, policy).state;
    expect(state.pc).toBe(proveLabelPc);
    expect(state.safeReturnPc).toBe(proveLabelPc);
  });
});
