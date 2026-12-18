import { beforeAll, describe, expect, it } from "vitest";
import { type CaseProgramV1, type PlayEvent } from "@dc/core";
import { loadCase1ProgramAsync } from "../testHelpers/loadPrograms.js";
import { buildReasoningAutopsy, replayPlaythrough } from "./autopsy.js";

let cachedCase1: CaseProgramV1;

function loadCase1Program(): CaseProgramV1 {
  return cachedCase1;
}

function makeEvent(overrides: Partial<PlayEvent> & Pick<PlayEvent, "eventId" | "stepId" | "pc">): PlayEvent {
  return {
    profileId: "chris",
    caseId: "CB1-01",
    caseVersion: "1.0.0",
    setting: "airport",
    assesses: ["F1.R1.a"],
    traps: [],
    status: "correct",
    hintsUsed: 0,
    attempts: 1,
    durationMs: 1000,
    timestamp: "2026-12-17T10:00:00.000Z",
    ...overrides,
  };
}

describe("Reasoning Autopsy & Replay (EN-07, PC-06, TA-11)", () => {
  beforeAll(async () => {
    cachedCase1 = await loadCase1ProgramAsync();
  });
  it("segments the latest run and classifies clues as used_in_proof, over_relied, ignored, and not_needed", () => {
    const program = loadCase1Program();
    const tryPc = program.program.findIndex((i) => i.op === "interact" && i.id === "bumble-statement");
    const provePc = program.program.findIndex((i) => i.op === "accuse");
    expect(tryPc).toBeGreaterThanOrEqual(0);
    expect(provePc).toBeGreaterThanOrEqual(0);

    // Augment world with K_EXTRA so we can observe not_needed + over_relied + ignored simultaneously
    const augmentedProgram: CaseProgramV1 = {
      ...program,
      world: program.world
        ? {
            ...program.world,
            clues: {
              ...program.world.clues,
              K_EXTRA: { id: "K_EXTRA", textKey: "s.extra", source: "object", truthful: true },
            },
          }
        : undefined,
      program: [
        ...program.program,
        { op: "clue.add", clueId: "K_EXTRA" },
      ],
      strings: {
        ...program.strings,
        "s.extra": "Extra luggage sticker (not needed for proof).",
      },
    };

    const events: PlayEvent[] = [
      // Prior completed run that should be ignored in favor of latest run
      makeEvent({
        eventId: "old-1",
        stepId: "bumble-statement",
        pc: tryPc,
        attempts: 1,
        status: "correct",
        timestamp: "2026-12-10T10:00:00.000Z",
      }),
      // Latest run: trap -> correct, then unproved accuse relying on K_EXTRA -> proved accuse missing K2? No, prove with K1 + K_EXTRA while testing K1/K2/K_EXTRA!
      makeEvent({
        eventId: "new-1",
        stepId: "bumble-statement",
        pc: tryPc,
        attempts: 1,
        status: "wrong",
        traps: ["F1-T1"],
        timestamp: "2026-12-17T10:01:00.000Z",
      }),
      makeEvent({
        eventId: "new-2",
        stepId: "bumble-statement",
        pc: tryPc,
        attempts: 2,
        status: "correct",
        answer: { assignments: { 0: "saw", 1: "thinks" } },
        timestamp: "2026-12-17T10:02:00.000Z",
      }),
      makeEvent({
        eventId: "new-3",
        stepId: "accuse_owner",
        pc: provePc,
        eventKind: "accuse",
        attempts: 1,
        status: "partial",
        proofStatus: "right_unproved",
        confidence: "think",
        attachedClues: ["K_EXTRA"],
        answer: { selectedAnswer: "mei", attachedClues: ["K_EXTRA"], confidence: "think" },
        timestamp: "2026-12-17T10:03:00.000Z",
      }),
      makeEvent({
        eventId: "new-4",
        stepId: "accuse_owner",
        pc: provePc,
        eventKind: "accuse",
        attempts: 2,
        status: "correct",
        proofStatus: "proved",
        confidence: "sure",
        watsonRating: "clear",
        attachedClues: ["K1", "K_EXTRA"], // simulate missing K2 while K_EXTRA over-relied
        answer: { selectedAnswer: "mei", attachedClues: ["K1", "K_EXTRA"], confidence: "sure" },
        timestamp: "2026-12-17T10:04:00.000Z",
      }),
      makeEvent({
        eventId: "new-5",
        stepId: "coplay-hook",
        pc: 0,
        eventKind: "watson_coplay",
        watsonRating: "needs_work",
        timestamp: "2026-12-17T10:05:00.000Z",
      }),
    ];

    const replay = replayPlaythrough(augmentedProgram, events, { profileId: "chris" });
    expect(replay).toHaveLength(2);
    expect(replay[0]?.attempts).toBe(2);
    expect(replay[0]?.traps).toEqual(["F1-T1"]);
    expect(Array.isArray(replay[0]?.correctAnswer)).toBe(true);
    expect(replay[1]?.op).toBe("accuse");
    expect(replay[1]?.correctAnswer).toEqual({ answer: "mei", proofSets: [["K1", "K2"]] });

    const autopsy = buildReasoningAutopsy(augmentedProgram, events, { profileId: "chris" });
    expect(autopsy.watsonInterceptCount).toBe(1);
    expect(autopsy.watsonRatings).toHaveLength(2);
    expect(autopsy.totalDurationMs).toBe(4000);

    const byClue = new Map(autopsy.clueAudit.map((c) => [c.clueId, c.status]));
    expect(byClue.get("K1")).toBe("used_in_proof");
    expect(byClue.get("K2")).toBe("ignored");
    expect(byClue.get("K_EXTRA")).toBe("over_relied");
  });

  it("prefers final suspect accusation over earlier cantTellExpected check and flags unproved multi-set clues as ignored", () => {
    const program = loadCase1Program();
    const accusePc = program.program.findIndex((i) => i.op === "accuse");
    const multiAccuseProg: CaseProgramV1 = {
      ...program,
      proofs: {
        owner: {
          answer: "mei",
          sets: [["K1"], ["K2"]],
        },
      },
      program: [
        ...program.program.slice(0, accusePc),
        {
          op: "accuse",
          id: "accuse_mid",
          unknown: "owner",
          questionKey: program.program[accusePc]?.op === "accuse" ? program.program[accusePc]!.questionKey : "s.cb1-01.hook.001",
          confidence: true,
          allowCantTell: true,
          cantTellExpected: true,
          outcomes: { correct: "L_next" },
        },
        ...program.program.slice(accusePc),
      ],
    };

    const events: PlayEvent[] = [
      makeEvent({
        eventId: "mid-1",
        stepId: "accuse_mid",
        pc: accusePc,
        eventKind: "accuse",
        status: "correct",
        proofStatus: "proved",
        attachedClues: [],
        timestamp: "2026-12-17T11:00:00.000Z",
      }),
      makeEvent({
        eventId: "final-1",
        stepId: "accuse_owner",
        pc: accusePc + 1,
        eventKind: "accuse",
        status: "wrong",
        proofStatus: "wrong",
        attachedClues: [],
        timestamp: "2026-12-17T11:02:00.000Z",
      }),
    ];

    const autopsy = buildReasoningAutopsy(multiAccuseProg, events, { profileId: "chris" });
    expect(autopsy.steps[0]?.correctAnswer).toEqual({ answer: "cant_tell", proofSets: [] });
    const byClue = new Map(autopsy.clueAudit.map((c) => [c.clueId, c.status]));
    expect(byClue.get("K1")).toBe("ignored");
    expect(byClue.get("K2")).toBe("ignored");
  });

  it("deduplicates watsonRatings per stepId keeping the latest co-play rating", () => {
    const program = loadCase1Program();
    const accusePc = program.program.findIndex((i) => i.op === "accuse");
    const events: PlayEvent[] = [
      makeEvent({
        eventId: "w-1",
        stepId: "accuse_owner",
        pc: accusePc,
        eventKind: "watson_coplay",
        watsonRating: "needs_work",
        timestamp: "2026-12-17T11:00:00.000Z",
      }),
      makeEvent({
        eventId: "a-1",
        stepId: "accuse_owner",
        pc: accusePc,
        eventKind: "accuse",
        watsonRating: "clear",
        status: "correct",
        proofStatus: "proved",
        attachedClues: ["K1", "K2"],
        timestamp: "2026-12-17T11:01:00.000Z",
      }),
    ];
    const autopsy = buildReasoningAutopsy(program, events, { profileId: "chris" });
    expect(autopsy.watsonRatings).toHaveLength(1);
    expect(autopsy.watsonRatings[0]).toMatchObject({ stepId: "accuse_owner", rating: "clear" });
  });

  it("records checkpoints and engine_error counts without polluting replayed assessment steps (EN-07, EN-20)", () => {
    const program = loadCase1Program();
    const tryPc = program.program.findIndex((i) => i.op === "interact" && i.id === "bumble-statement");
    const events: PlayEvent[] = [
      makeEvent({ eventId: "d1", stepId: "bumble-statement", pc: 1, eventKind: "demo", durationMs: 0, timestamp: "2026-12-17T10:00:00Z" }),
      makeEvent({ eventId: "h1", stepId: "bumble-statement", pc: tryPc, eventKind: "hint", status: "partial", hintsUsed: 1, durationMs: 0, timestamp: "2026-12-17T10:00:05Z" }),
      makeEvent({ eventId: "i1", stepId: "bumble-statement", pc: tryPc, eventKind: "interaction", attempts: 1, status: "wrong", traps: ["F1-T1"], durationMs: 900, timestamp: "2026-12-17T10:00:10Z" }),
      makeEvent({ eventId: "i2", stepId: "bumble-statement", pc: tryPc, eventKind: "interaction", attempts: 2, status: "correct", durationMs: 700, timestamp: "2026-12-17T10:00:20Z" }),
      makeEvent({ eventId: "cp1", stepId: "cant_tell_yet:owner", pc: tryPc + 1, eventKind: "checkpoint", durationMs: 0, timestamp: "2026-12-17T10:00:25Z" }),
      makeEvent({ eventId: "err1", stepId: "passengers", pc: tryPc + 2, eventKind: "engine_error", status: "wrong", durationMs: 0, timestamp: "2026-12-17T10:00:30Z" }),
    ];

    const autopsy = buildReasoningAutopsy(program, events, { profileId: "chris" });
    expect(autopsy.steps).toHaveLength(1);
    expect(autopsy.steps[0]?.events).toHaveLength(2);
    expect(autopsy.checkpoints).toEqual(["cant_tell_yet:owner"]);
    expect(autopsy.engineErrorCount).toBe(1);
    expect(autopsy.totalDurationMs).toBe(1600);
  });

  it("splits pre-submit demo/hint/checkpoint replay events cleanly into Run 2 without leaking to Run 1", () => {
    const program = loadCase1Program();
    const tryPc = program.program.findIndex((i) => i.op === "interact" && i.id === "bumble-statement");
    const events: PlayEvent[] = [
      makeEvent({ eventId: "r1-d", stepId: "bumble-statement", pc: 1, eventKind: "demo", durationMs: 0, timestamp: "2026-12-17T10:00:00Z" }),
      makeEvent({ eventId: "r1-i", stepId: "bumble-statement", pc: tryPc, eventKind: "interaction", attempts: 1, status: "correct", durationMs: 800, timestamp: "2026-12-17T10:00:10Z" }),
      // Replay Run 2 starts with pre-submit demo, hint, and checkpoint before interaction submission
      makeEvent({ eventId: "r2-d", stepId: "bumble-statement", pc: 1, eventKind: "demo", durationMs: 0, timestamp: "2026-12-17T11:00:00Z" }),
      makeEvent({ eventId: "r2-h", stepId: "bumble-statement", pc: tryPc, eventKind: "hint", status: "partial", hintsUsed: 1, durationMs: 0, timestamp: "2026-12-17T11:00:04Z" }),
      makeEvent({ eventId: "r2-cp", stepId: "cant_tell_yet:owner", pc: tryPc + 1, eventKind: "checkpoint", durationMs: 0, timestamp: "2026-12-17T11:00:06Z" }),
      makeEvent({ eventId: "r2-i", stepId: "bumble-statement", pc: tryPc, eventKind: "interaction", attempts: 1, status: "correct", hintsUsed: 1, durationMs: 500, timestamp: "2026-12-17T11:00:10Z" }),
    ];

    const autopsy = buildReasoningAutopsy(program, events, { profileId: "chris" });
    expect(autopsy.steps).toHaveLength(1);
    expect(autopsy.steps[0]?.hintsUsed).toBe(1);
    expect(autopsy.checkpoints).toEqual(["cant_tell_yet:owner"]);
    expect(autopsy.totalDurationMs).toBe(500);
  });
});
