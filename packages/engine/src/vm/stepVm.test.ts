import { beforeAll, describe, expect, it } from "vitest";
import { getTeachingPolicy, type CaseProgramV1 } from "@dc/core";
import { loadCase1ProgramAsync } from "../testHelpers/loadPrograms.js";
import {
  ENGINE_VERSION,
  initVM,
  isEngineVersionCompatible,
  reduceVM,
} from "./stepVm.js";

let cachedCase1: CaseProgramV1;

function loadCase1Program(): CaseProgramV1 {
  return cachedCase1;
}

describe("Pure Step VM (stepVm)", () => {
  beforeAll(async () => {
    cachedCase1 = await loadCase1ProgramAsync();
  });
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
    expect(state.interactionState?.wrongIndices).toEqual([4]);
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

    // Replay last interaction restarts cleanly on bumble-statement
    state = reduceVM(state, { type: "REPLAY_LAST_INTERACTION" }, program, policy).state;
    expect(state.interactionState?.stepId).toBe("bumble-statement");
    expect(state.interactionState?.hintsUsed).toBe(0);

    // Forward safe recovery skips PAST the crashing interaction/beat and logs engine_error (EN-20)
    const recRes = reduceVM(state, { type: "RECOVER_TO_SAFE_PC" }, program, policy);
    state = recRes.state;
    expect(recRes.effects.some((e) => e.type === "EMIT_EVENT" && e.event.eventKind === "engine_error")).toBe(true);
    expect(state.interactionState?.stepId).not.toBe("bumble-statement");
    expect(program.sourceMap[String(state.pc)]?.beat).toBe("prove");

    // JUMP_TO_LABEL across beats updates safeReturnPc properly (EN-20)
    const proveLabelPc = program.labels["__retry_passengers"]!;
    state = reduceVM(state, { type: "JUMP_TO_LABEL", label: "__retry_passengers" }, program, policy).state;
    expect(state.pc).toBe(proveLabelPc);
    expect(state.safeReturnPc).toBe(proveLabelPc);
  });

  it("handles allowCantTell accusations honestly based on unlocked proof sets", () => {
    const program = loadCase1Program();
    const policy = getTeachingPolicy("R1");
    const accusePc = program.program.findIndex((i) => i.op === "accuse");
    expect(accusePc).toBeGreaterThan(-1);

    const cantTellProg: CaseProgramV1 = {
      ...program,
      program: program.program.map((ins, idx) =>
        idx === accusePc && ins.op === "accuse" ? { ...ins, allowCantTell: true } : ins
      ),
    };

    const base = initVM({ profileId: "chris", program: cantTellProg, policy }).state;
    const cantTellState = {
      ...base,
      pc: accusePc,
      tools: { ...base.tools, clues: ["K1"] },
      interactionState: {
        stepId: "accuse_owner",
        attempts: 0,
        hintsUsed: 0,
        draft: {},
        workedIndices: [],
        wrongIndices: [],
        activeHintKey: null,
        activeHintWorkedNote: null,
        watsonIntercepted: false,
      },
    };

    // Before K2, only K1 is unlocked -> "cant_tell" succeeds cleanly with 0 star cost
    const okRes = reduceVM(
      cantTellState,
      { type: "SUBMIT_ACCUSE", answer: "cant_tell", attachedClues: ["K1"] },
      cantTellProg,
      policy
    );
    expect(okRes.state.lastResult?.status).toBe("correct");
    expect(okRes.state.reputationStars).toBe(3);

    // Once both K1 and K2 are unlocked, "cant_tell" is wrong, logs trap D1-T1, and costs 1 star
    const wrongRes = reduceVM(
      { ...cantTellState, tools: { ...cantTellState.tools, clues: ["K1", "K2"] } },
      { type: "SUBMIT_ACCUSE", answer: "cant_tell", attachedClues: ["K1", "K2"] },
      cantTellProg,
      policy
    );
    expect(wrongRes.state.lastResult?.status).toBe("wrong");
    expect(wrongRes.state.lastResult?.traps).toEqual(["D1-T1"]);
    expect(wrongRes.state.reputationStars).toBe(2);

    // Wrong eliminate@1 submission emits resolved D1 traps (never empty [])
    const elimPc = program.program.findIndex((i) => i.op === "interact" && i.component === "eliminate@1");
    expect(elimPc).toBeGreaterThan(-1);
    const elimBase = initVM({ profileId: "chris", program, policy }).state;
    const elimRes = reduceVM(
      {
        ...elimBase,
        pc: elimPc,
        tools: { ...elimBase.tools, clues: ["K1", "K2"] },
        interactionState: {
          stepId: "passengers",
          attempts: 0,
          hintsUsed: 0,
          draft: { eliminated: ["mei"] },
          workedIndices: [],
          wrongIndices: [],
          activeHintKey: null,
          activeHintWorkedNote: null,
          watsonIntercepted: false,
        },
      },
      {
        type: "SUBMIT_INTERACTION",
        result: { status: "wrong", traps: [], answer: { eliminated: ["mei"] }, attempts: 1, hintsUsed: 0, durationMs: 200 },
      },
      program,
      policy
    );
    expect(elimRes.state.lastResult?.traps.length).toBeGreaterThan(0);
    expect(elimRes.state.lastResult?.traps).toContain("D1-T2");
    expect(elimRes.state.lastResult?.traps).toContain("D1-T1");
  });

  it("initializes drafts, applies Level-3 @worked-item hints, and evaluates all 5 M2 components", () => {
    const policy = getTeachingPolicy("R1");
    const baseProgram = loadCase1Program();

    function makeSingleComponentProgram(component: string, config: Record<string, unknown>): {
      prog: CaseProgramV1;
      pc: number;
    } {
      const idx = baseProgram.program.findIndex((i) => i.op === "interact" && i.mode === "play");
      const orig = baseProgram.program[idx] as Extract<CaseProgramV1["program"][number], { op: "interact" }>;
      const updated = {
        ...baseProgram,
        program: baseProgram.program.map((ins, i) =>
          i === idx
            ? {
                ...orig,
                component,
                config,
                hints: ["s.hint1", "s.hint2", "@worked-item"],
              }
            : ins
        ),
        strings: {
          ...baseProgram.strings,
          "s.hint1": "First hint.",
          "s.hint2": "Second hint.",
          "s.v1": "Venn item 1",
          "s.v2": "Venn item 2",
          "s.seg1a": "Wait,",
          "s.seg1b": "later.",
          "s.tl1": "First",
          "s.tl2": "Second",
          "s.r1": "Ali",
          "s.r2": "Mei",
          "s.st1": "Quote 1",
          "s.st2": "Quote 2",
        },
      };
      return { prog: updated, pc: idx };
    }

    function stateAtInteract(prog: CaseProgramV1, pc: number) {
      const { state } = initVM({ profileId: "chris", program: prog, policy });
      const instr = prog.program[pc] as Extract<CaseProgramV1["program"][number], { op: "interact" }>;
      return reduceVM(
        {
          ...state,
          pc,
          interactionState: null,
        },
        { type: "JUMP_TO_LABEL", label: `__retry_${instr.id}` },
        prog,
        policy
      ).state;
    }

    function submitAnswer(state: ReturnType<typeof stateAtInteract>, prog: CaseProgramV1, answer: unknown) {
      return reduceVM(
        state,
        {
          type: "SUBMIT_INTERACTION",
          result: { status: "correct", traps: [], answer, attempts: 1, hintsUsed: 0, durationMs: 500 },
        },
        prog,
        policy
      ).state;
    }

    // 1) grid@1: double-ticked row (correct + wrong col) gets cleaned up by @worked-item hint, then passes
    const gridCase = makeSingleComponentProgram("grid@1", {
      rows: [
        { id: "ali", labelKey: "s.r1" },
        { id: "mei", labelKey: "s.r2" },
      ],
      cols: [
        { id: "osaka", labelKey: "s.tl1" },
        { id: "tokyo", labelKey: "s.tl2" },
      ],
      solution: { ali: "osaka", mei: "tokyo" },
    });
    let gridState = stateAtInteract(gridCase.prog, gridCase.pc);
    expect(gridState.interactionState?.draft).toEqual({ marks: {} });
    // Hint 1 -> Hint 2 -> Hint 3 (@worked-item)
    gridState = reduceVM(
      {
        ...gridState,
        interactionState: {
          ...gridState.interactionState!,
          hintsUsed: 2,
          draft: { marks: { "ali:osaka": "tick", "ali:tokyo": "tick", "mei:osaka": "cross", "mei:tokyo": "tick" } },
        },
      },
      { type: "REQUEST_HINT" },
      gridCase.prog,
      policy
    ).state;
    expect(gridState.interactionState?.workedIndices).toEqual([0]);
    const gridMarks = (gridState.interactionState?.draft as { marks: Record<string, string> }).marks;
    expect(gridMarks["ali:osaka"]).toBe("tick");
    expect(gridMarks["ali:tokyo"]).toBe("cross");
    const gridAfter = submitAnswer(gridState, gridCase.prog, gridState.interactionState?.draft);
    expect(gridAfter.lastResult?.status).toBe("correct");

    // 2) venn@1, segment@1, timeline@1, suppose@1 createInitialDraft + SUBMIT_INTERACTION
    const vennCase = makeSingleComponentProgram("venn@1", {
      circles: [
        { id: "a", labelKey: "s.tl1" },
        { id: "b", labelKey: "s.tl2" },
      ],
      items: [
        { textKey: "s.v1", answer: "a", locked: true },
        { textKey: "s.v2", answer: "a+b", traps: { neither: "F2-T1" } },
      ],
    });
    let vennState = stateAtInteract(vennCase.prog, vennCase.pc);
    expect(vennState.interactionState?.draft).toEqual({ assignments: { 0: "a" } });
    vennState = submitAnswer(vennState, vennCase.prog, { assignments: { 0: "a", 1: "a+b" } });
    expect(vennState.lastResult?.status).toBe("correct");

    const segCase = makeSingleComponentProgram("segment@1", {
      items: [{ tokenKeys: ["s.seg1a", "s.seg1b"], splitAfter: 0 }],
    });
    let segState = stateAtInteract(segCase.prog, segCase.pc);
    segState = reduceVM(
      { ...segState, interactionState: { ...segState.interactionState!, hintsUsed: 2 } },
      { type: "REQUEST_HINT" },
      segCase.prog,
      policy
    ).state;
    expect(segState.interactionState?.activeHintWorkedNote).toBeNull();
    segState = submitAnswer(segState, segCase.prog, { splits: { 0: 0 } });
    expect(segState.lastResult?.status).toBe("correct");

    const tlCase = makeSingleComponentProgram("timeline@1", {
      events: [
        { id: "e1", textKey: "s.tl1", position: 0, locked: true },
        { id: "e2", textKey: "s.tl2", position: 1 },
      ],
    });
    let tlState = stateAtInteract(tlCase.prog, tlCase.pc);
    expect(tlState.interactionState?.draft).toEqual({ placements: { e1: 0 } });
    tlState = submitAnswer(tlState, tlCase.prog, { placements: { e1: 0, e2: 1 } });
    expect(tlState.lastResult?.status).toBe("correct");

    const supCase = makeSingleComponentProgram("suppose@1", {
      statements: [
        { id: "s1", speaker: "ali", textKey: "s.st1", clashesWith: ["s2"] },
        { id: "s2", speaker: "mei", textKey: "s.st2", clashesWith: ["s1"] },
      ],
      answer: "s2",
      traps: { s1: "D3-T1" },
    });
    let supState = stateAtInteract(supCase.prog, supCase.pc);
    expect(supState.interactionState?.draft).toEqual({ selectedId: null });
    supState = submitAnswer(supState, supCase.prog, { selectedId: "s2" });
    expect(supState.lastResult?.status).toBe("correct");

    // 3) timeline@1 @worked-item hint evicts/swaps any colliding unlocked occupant cleanly
    const tlSwapCase = makeSingleComponentProgram("timeline@1", {
      events: [
        { id: "e1", textKey: "s.tl1", position: 0 },
        { id: "e2", textKey: "s.tl2", position: 1 },
      ],
    });
    let tlSwap = stateAtInteract(tlSwapCase.prog, tlSwapCase.pc);
    tlSwap = reduceVM(
      {
        ...tlSwap,
        interactionState: {
          ...tlSwap.interactionState!,
          hintsUsed: 2,
          draft: { placements: { e1: 1, e2: 0 } },
        },
      },
      { type: "REQUEST_HINT" },
      tlSwapCase.prog,
      policy
    ).state;
    expect(tlSwap.interactionState?.draft).toEqual({ placements: { e1: 0, e2: 1 } });

    // 4) cantTellExpected: true skips Watson gate on suspect guesses and runs @on wrong cleanly
    const accusePc = baseProgram.program.findIndex((i) => i.op === "accuse");
    const midCantTellProg: CaseProgramV1 = {
      ...baseProgram,
      program: baseProgram.program.map((ins, idx) =>
        idx === accusePc && ins.op === "accuse"
          ? { ...ins, allowCantTell: true, cantTellExpected: true }
          : ins
      ),
    };
    const midBase = initVM({ profileId: "chris", program: midCantTellProg, policy }).state;
    const midAtAccuse = {
      ...midBase,
      pc: accusePc,
      tools: { ...midBase.tools, clues: ["K1"] },
      interactionState: {
        stepId: "accuse_owner",
        attempts: 0,
        hintsUsed: 0,
        draft: {},
        workedIndices: [],
        wrongIndices: [],
        activeHintKey: null,
        activeHintWorkedNote: null,
        watsonIntercepted: false,
      },
    };
    const midWrong = reduceVM(
      midAtAccuse,
      { type: "SUBMIT_ACCUSE", answer: "mei", attachedClues: ["K1"] },
      midCantTellProg,
      policy
    );
    expect(midWrong.state.lastResult?.status).toBe("wrong");
    expect(midWrong.state.lastResult?.proofStatus).toBe("wrong");
    expect(midWrong.state.reputationStars).toBe(2);

    // 5) M3 LOG_WATSON_RATING & worked-item hints (choose@1, link@1, probe@1, meter@1)
    const ratingOut = reduceVM(
      midAtAccuse,
      { type: "LOG_WATSON_RATING", stepId: "accuse_owner", rating: "needs_work" },
      midCantTellProg,
      policy
    );
    expect(ratingOut.state.pc).toBe(midAtAccuse.pc);
    expect(ratingOut.effects[0]).toMatchObject({
      type: "EMIT_EVENT",
      event: { eventKind: "watson_coplay", watsonRating: "needs_work", status: "partial" },
    });

    const m3HintProg: CaseProgramV1 = {
      ...baseProgram,
      program: [
        {
          op: "interact",
          id: "probe-step",
          component: "probe@1",
          assesses: ["F1.R1.a"],
          mode: "play",
          config: {
            targetFactor: "wing",
            factors: [
              { id: "wing", labelKey: "w", options: [{ id: "wide", labelKey: "w1" }, { id: "narrow", labelKey: "w2" }] },
              { id: "paper", labelKey: "p", options: [{ id: "light", labelKey: "p1" }, { id: "heavy", labelKey: "p2" }] },
            ],
            baseline: { wing: "wide", paper: "light" },
            baselineResultKey: "r0",
            outcomes: [{ when: { wing: "narrow", paper: "light" }, resultKey: "r1" }],
            defaultResultKey: "r0",
            conclusions: [{ id: "c1", textKey: "c1" }, { id: "c2", textKey: "c2" }],
            answer: "c1",
            requireFairTest: true,
          },
          hints: ["h1", "h2", "@worked-item"],
          outcomes: { correct: "done" },
        },
        { op: "end" },
      ],
      labels: { done: 1 },
      sourceMap: { "0": { file: "m3.case.md", line: 1, beat: "try" } },
    };
    const m3Init = initVM({ profileId: "chris", program: m3HintProg, policy }).state;
    const probeWorked = reduceVM(
      {
        ...m3Init,
        interactionState: { ...m3Init.interactionState!, hintsUsed: 2 },
      },
      { type: "REQUEST_HINT" },
      m3HintProg,
      policy
    ).state;
    const probeDraft = probeWorked.interactionState?.draft as {
      trials: Array<{ changedFactors: string[]; resultKey: string }>;
    };
    expect(probeDraft.trials).toHaveLength(1);
    expect(probeDraft.trials[0]?.changedFactors).toEqual(["wing"]);
    expect(probeDraft.trials[0]?.resultKey).toBe("r1");

    // 6) link@1 @worked-item hint prunes extra decoy edges cleanly when all solution edges are present
    const linkHintProg: CaseProgramV1 = {
      ...baseProgram,
      program: [
        {
          op: "interact",
          id: "link-step",
          component: "link@1",
          assesses: ["F1.R1.a"],
          mode: "play",
          config: {
            nodes: [
              { id: "a", labelKey: "a", group: "left" },
              { id: "b", labelKey: "b", group: "right" },
              { id: "c", labelKey: "c", group: "right" },
            ],
            solution: [{ from: "a", to: "b", labelKey: "l.ab" }],
            traps: { "a->c": "F1-T1" },
          },
          hints: ["h1", "h2", "@worked-item"],
          outcomes: { correct: "done" },
        },
        { op: "end" },
      ],
      labels: { done: 1 },
      sourceMap: { "0": { file: "m3-link.case.md", line: 1, beat: "try" } },
    };
    const linkInit = initVM({ profileId: "chris", program: linkHintProg, policy }).state;
    const linkWorked = reduceVM(
      {
        ...linkInit,
        interactionState: {
          ...linkInit.interactionState!,
          hintsUsed: 2,
          draft: { edges: [{ from: "a", to: "b" }, { from: "a", to: "c" }] },
        },
      },
      { type: "REQUEST_HINT" },
      linkHintProg,
      policy
    ).state;
    expect(linkWorked.interactionState?.draft).toEqual({ edges: [{ from: "a", to: "b" }] });
  });

  it("advances check-pack questions without trap coaching or retry when wrong", () => {
    const templateProg = loadCase1Program();
    const checkProg: CaseProgramV1 = {
      ...templateProg,
      header: { ...templateProg.header, id: "CHECK-R1-PRE", kind: "check" },
      strings: {
        ...templateProg.strings,
        "b.saw": "Saw it",
        "b.thinks": "Thinks it",
        "i.1": "A red hat",
      },
      program: [
        {
          op: "interact",
          id: "chk-1",
          component: "classify@1",
          assesses: ["F1.R1.a"],
          mode: "play",
          config: {
            variant: "bins",
            bins: [
              { id: "saw", labelKey: "b.saw" },
              { id: "thinks", labelKey: "b.thinks" },
            ],
            items: [{ textKey: "i.1", answer: "saw", traps: { thinks: "F1-T2" } }],
          },
          hints: [],
          outcomes: { "trap:F1-T2": "after_1", wrong: "after_1", else: "after_1", correct: "after_1" },
        },
        { op: "end" },
      ],
      labels: { after_1: 1 },
      sourceMap: { "0": { file: "check.case.md", line: 1, beat: "try" } },
    };
    const policy = getTeachingPolicy("R1");
    const init = initVM({ profileId: "chris", program: checkProg, policy });
    const res = reduceVM(
      init.state,
      {
        type: "SUBMIT_INTERACTION",
        result: {
          status: "wrong",
          traps: ["F1-T2"],
          answer: { assignments: { 0: "thinks" } },
          attempts: 1,
          hintsUsed: 0,
          durationMs: 100,
        },
      },
      checkProg,
      policy
    );
    expect(res.state.completed).toBe(true);
    expect(res.state.interactionState).toBeNull();
    expect(res.state.activeFeedback).toBeNull();
    expect(
      res.effects.some(
        (e) => e.type === "EMIT_EVENT" && e.event.status === "wrong" && e.event.traps.includes("F1-T2")
      )
    ).toBe(true);
  });
});
