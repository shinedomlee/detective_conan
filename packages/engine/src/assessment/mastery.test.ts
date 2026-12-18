import { describe, expect, it } from "vitest";
import { CurriculumRegistrySchema, getTeachingPolicy, type CurriculumRegistry, type PlayEvent } from "@dc/core";
import { computeTopTraps, computeUnitMastery, recommendSideCases } from "./mastery.js";

function loadCurriculum(): CurriculumRegistry {
  return CurriculumRegistrySchema.parse({
    schemaVersion: 1,
    pillars: [
      { id: "F", name: "Foundations of Evidence", guide: "Separate fact, witness, and guess." },
      { id: "D", name: "Deductive Elimination", guide: "Rule out impossibilities cleanly." },
    ],
    units: {
      F1: {
        pillar: "F",
        kidName: "Spot the Facts",
        formalName: "Observation vs Inference",
        opensAt: "R1",
        card: { rule: "Tell what was seen from what was guessed.", example: "Wet coat vs walked in rain." },
        objectives: { "F1.1": { rank: "R1", text: "Separate direct sightings from guesses." } },
        traps: {
          "F1-T1": { name: "Inference dressed as sighting", defaultFeedback: "Check if they really saw it." },
          "F1-T3": { name: "Hearsay counted as seen", defaultFeedback: "Heard from someone else is hearsay." },
        },
        patterns: {},
      },
      F2: {
        pillar: "F",
        kidName: "Two Clues Together",
        formalName: "Venn Sets & Overlap",
        opensAt: "R1",
        card: { rule: "Check both clues before picking the overlap.", example: "Red hat AND blue bag." },
        objectives: { "F2.1": { rank: "R1", text: "Place items into Venn overlaps." } },
        traps: {},
        patterns: {},
      },
      D1: {
        pillar: "D",
        kidName: "Cross Out the Impossible",
        formalName: "Process of Elimination",
        opensAt: "R1",
        card: { rule: "Cross out anyone who fails a true clue.", example: "Must wear boots -> cross out sneakers." },
        objectives: { "D1.1": { rank: "R1", text: "Eliminate candidates that violate clues." } },
        traps: {
          "D1-T1": { name: "Kept ruled-out suspect", defaultFeedback: "Re-check which clue ruled them out." },
        },
        patterns: {},
      },
    },
  });
}

function makeEvent(overrides: Partial<PlayEvent> & { timestamp: string }): PlayEvent {
  return {
    eventId: `evt_${overrides.timestamp}`,
    profileId: "chris",
    caseId: "CB1-01",
    caseVersion: "1.0.0",
    setting: "airport",
    stepId: "try_1",
    pc: 10,
    assesses: ["F1.R1.a"],
    traps: [],
    status: "correct",
    hintsUsed: 0,
    attempts: 1,
    durationMs: 1200,
    ...overrides,
  };
}

describe("Mastery engine, top traps & side-case recommender (TA-09, TA-10, PV-03)", () => {
  const curriculum = loadCurriculum();

  it("enforces 3 hint-free solves, 2 settings, proved chain, and 7-day gap boundaries", () => {
    const nowIso = "2026-12-20T12:00:00Z";

    // Only 2 solves -> practising
    const twoSolves = [
      makeEvent({ caseId: "CB1-01", setting: "airport", timestamp: "2026-12-01T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-01", setting: "train", timestamp: "2026-12-10T10:00:00Z", proofStatus: "proved" }),
    ];
    expect(computeUnitMastery(twoSolves, curriculum, nowIso)["F1"]?.status).toBe("practising");

    // 3 solves, 2 settings, proved, 6.9 days apart -> still practising (< 7 days)
    const sixPointNineDays = [
      makeEvent({ caseId: "CB1-01", setting: "airport", timestamp: "2026-12-10T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-01", setting: "train", timestamp: "2026-12-13T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-02", setting: "train", timestamp: "2026-12-17T07:00:00Z", proofStatus: "proved" }),
    ];
    expect(computeUnitMastery(sixPointNineDays, curriculum, nowIso)["F1"]?.status).toBe("practising");

    // Hinted solve excluded even if timestamps span >= 7 days
    const hintedThird = [
      makeEvent({ caseId: "CB1-01", setting: "airport", timestamp: "2026-12-01T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-01", setting: "train", timestamp: "2026-12-05T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-02", setting: "train", hintsUsed: 1, timestamp: "2026-12-12T10:00:00Z", proofStatus: "proved" }),
    ];
    expect(computeUnitMastery(hintedThird, curriculum, nowIso)["F1"]?.cleanSolveCount).toBe(2);
    expect(computeUnitMastery(hintedThird, curriculum, nowIso)["F1"]?.status).toBe("practising");

    // All 5 criteria met (3 hint-free, 2 settings, proved chain on every solve, >= 7 days) -> mastered
    const masteredEvents = [
      makeEvent({ caseId: "CB1-01", setting: "airport", timestamp: "2026-12-01T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-01", setting: "train", timestamp: "2026-12-06T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-02", setting: "train", timestamp: "2026-12-12T10:00:00Z", proofStatus: "proved" }),
    ];
    const masteredRes = computeUnitMastery(masteredEvents, curriculum, nowIso, {
      policy: getTeachingPolicy("R1"),
    });
    expect(masteredRes["F1"]?.status).toBe("mastered");
    expect(masteredRes["F1"]?.missingCriteria).toEqual([]);
    expect(masteredRes["F2"]?.status).toBe("not_started");

    // Unproved clean run is rejected when requireProved is true (each qualifying solve needs proof)
    const unprovedThird = [
      makeEvent({ caseId: "CB1-01", setting: "airport", timestamp: "2026-12-01T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-01", setting: "train", timestamp: "2026-12-06T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-02", setting: "train", timestamp: "2026-12-12T10:00:00Z" }),
    ];
    const unprovedRes = computeUnitMastery(unprovedThird, curriculum, nowIso);
    expect(unprovedRes["F1"]?.cleanSolveCount).toBe(2);
    expect(unprovedRes["F1"]?.hasProvedChain).toBe(false);
    expect(unprovedRes["F1"]?.status).toBe("practising");

    // A1: Hinted run followed later by a clean 0-hint proved replay qualifies the case!
    const hintedThenCleanReplay = [
      makeEvent({ caseId: "CB1-01", setting: "airport", hintsUsed: 2, attempts: 1, timestamp: "2026-12-01T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB1-01", setting: "airport", hintsUsed: 0, attempts: 1, timestamp: "2026-12-02T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-01", setting: "train", timestamp: "2026-12-06T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-02", setting: "train", timestamp: "2026-12-12T10:00:00Z", proofStatus: "proved" }),
    ];
    const replayRes = computeUnitMastery(hintedThenCleanReplay, curriculum, nowIso);
    expect(replayRes["F1"]?.cleanSolveCount).toBe(3);
    expect(replayRes["F1"]?.status).toBe("mastered");

    // Auxiliary telemetry events (hint/demo/checkpoint/choice/engine_error) never inflate or corrupt mastery
    const telemetryNoise: PlayEvent[] = [
      ...masteredEvents,
      makeEvent({ caseId: "CB3-01", setting: "kitchen", assesses: ["F2.R1.a"], eventKind: "hint", status: "partial", timestamp: "2026-12-15T10:00:00Z" }),
      makeEvent({ caseId: "CB3-01", setting: "kitchen", assesses: ["F2.R1.a"], eventKind: "demo", status: "correct", timestamp: "2026-12-15T10:01:00Z" }),
    ];
    expect(computeUnitMastery(telemetryNoise, curriculum, nowIso)["F2"]?.status).toBe("not_started");

    // > 21 days since latest solve -> due_for_review
    const reviewRes = computeUnitMastery(masteredEvents, curriculum, "2027-01-10T12:00:00Z");
    expect(reviewRes["F1"]?.status).toBe("due_for_review");
  });

  it("computes rolling 14-day top traps and recommends side cases deterministically", () => {
    const nowIso = "2026-12-20T12:00:00Z";
    const events: PlayEvent[] = [
      // Outside 14-day window (ignored)
      makeEvent({ status: "wrong", traps: ["F1-T3"], timestamp: "2026-11-30T10:00:00Z" }),
      // Inside 14-day window
      makeEvent({ status: "wrong", traps: ["F1-T1"], timestamp: "2026-12-14T10:00:00Z" }),
      makeEvent({ status: "wrong", traps: ["F1-T1"], timestamp: "2026-12-15T10:00:00Z" }),
      makeEvent({
        assesses: ["D1.R1.a"],
        status: "wrong",
        traps: ["D1-T1"],
        timestamp: "2026-12-16T10:00:00Z",
      }),
    ];

    const top = computeTopTraps(events, curriculum, nowIso, 14, 3);
    expect(top.map((t) => `${t.trapId}:${t.count}`)).toEqual(["F1-T1:2", "D1-T1:1"]);
    expect(top[0]?.name).toBe("Inference dressed as sighting");

    const mastery = computeUnitMastery(events, curriculum, nowIso);
    const recs = recommendSideCases(mastery, top, curriculum);
    expect(recs[0]?.unitId).toBe("F1");
    expect(recs[0]?.reason).toContain("Recurring trap");
  });

  it("deduplicates single-case events, disqualifies hinted runs across steps, checks maxRetries, and isolates profiles", () => {
    const nowIso = "2026-12-20T12:00:00Z";

    // Single case playthrough emitting both interact + accuse for F1 only counts as 1 clean solve!
    const singleCaseEvents = [
      makeEvent({ caseId: "CB1-01", stepId: "classify_1", setting: "airport", timestamp: "2026-12-01T10:00:00Z" }),
      makeEvent({
        caseId: "CB1-01",
        stepId: "accuse_owner",
        setting: "airport",
        proofStatus: "proved",
        timestamp: "2026-12-12T10:05:00Z",
      }),
    ];
    expect(computeUnitMastery(singleCaseEvents, curriculum, nowIso)["F1"]?.cleanSolveCount).toBe(1);

    // Using hints on interact disqualifies the accuse event in the same case run!
    const hintedEarlierEvents = [
      makeEvent({ caseId: "CB1-01", stepId: "classify_1", hintsUsed: 1, timestamp: "2026-12-01T10:00:00Z" }),
      makeEvent({ caseId: "CB1-01", stepId: "accuse_owner", hintsUsed: 0, proofStatus: "proved", timestamp: "2026-12-01T10:05:00Z" }),
    ];
    expect(computeUnitMastery(hintedEarlierEvents, curriculum, nowIso)["F1"]?.cleanSolveCount).toBe(0);

    // Exceeding maxRetries (attempts: 3 > 1 + 1) disqualifies the run
    const bruteForcedEvents = [
      makeEvent({ caseId: "CB1-01", stepId: "classify_1", attempts: 3, proofStatus: "proved", timestamp: "2026-12-01T10:00:00Z" }),
    ];
    expect(computeUnitMastery(bruteForcedEvents, curriculum, nowIso)["F1"]?.cleanSolveCount).toBe(0);

    // Profiles do not mix when profileId is specified
    const multiProfile = [
      makeEvent({ profileId: "chris", caseId: "CB1-01", setting: "airport", proofStatus: "proved", timestamp: "2026-12-01T10:00:00Z" }),
      makeEvent({ profileId: "other", caseId: "CB2-01", setting: "train", timestamp: "2026-12-05T10:00:00Z" }),
      makeEvent({ profileId: "other", caseId: "CB2-02", setting: "train", timestamp: "2026-12-12T10:00:00Z" }),
    ];
    expect(computeUnitMastery(multiProfile, curriculum, nowIso, { profileId: "chris" })["F1"]?.cleanSolveCount).toBe(1);

    // Invalid nowIso throws rather than falling back to Date.now()
    expect(() => computeUnitMastery([], curriculum, "not-a-date")).toThrow(/Invalid ISO timestamp/);

    // Check-pack runs and watson_coplay events never inflate story unit mastery
    const checkAndCoplayEvents = [
      makeEvent({
        eventId: "chk1",
        caseId: "CHK-01",
        setting: "school",
        assesses: ["F2.R1.a"],
        status: "correct",
        isCheckPack: true,
        timestamp: "2026-12-01T10:00:00Z",
      }),
      makeEvent({
        eventId: "chk2",
        caseId: "CHK-02",
        setting: "kitchen",
        assesses: ["F2.R1.a"],
        status: "correct",
        isCheckPack: true,
        timestamp: "2026-12-10T10:00:00Z",
      }),
      makeEvent({
        eventId: "cop1",
        caseId: "CB1-02",
        setting: "airport",
        assesses: ["F2.R1.a"],
        eventKind: "watson_coplay",
        watsonRating: "clear",
        timestamp: "2026-12-11T10:00:00Z",
      }),
    ];
    expect(computeUnitMastery(checkAndCoplayEvents, curriculum, nowIso)["F2"]?.status).toBe(
      "not_started"
    );

    const checkTrapEvents = [
      makeEvent({
        eventId: "chk-trap-1",
        caseId: "CHK-01",
        setting: "school",
        assesses: ["F1.R1.a"],
        status: "wrong",
        traps: ["F1-T1"],
        isCheckPack: true,
        timestamp: "2026-12-16T10:00:00Z",
      }),
    ];
    expect(computeTopTraps(checkTrapEvents, curriculum, nowIso, 14, 3, "chris")).toEqual([]);

    // P1-4a: fallback accuse trap D1-T1 on a non-D1 case must not mark D1 practising
    const nonD1TrapEvent = [
      makeEvent({
        eventId: "cb2-trap",
        caseId: "CB2-01",
        setting: "school",
        assesses: ["E1.R1.a"],
        status: "wrong",
        traps: ["D1-T1"],
        timestamp: "2026-12-16T10:00:00Z",
      }),
    ];
    expect(computeUnitMastery(nonD1TrapEvent, curriculum, nowIso)["D1"]?.status).toBe("not_started");

    // P1-4b: caseVersion bump of the same caseId counts as 1 distinct case (not 2)
    const versionBumpedSameCase = [
      makeEvent({ caseId: "CB1-01", caseVersion: "1.0.0", setting: "airport", proofStatus: "proved", timestamp: "2026-12-01T10:00:00Z" }),
      makeEvent({ caseId: "CB1-01", caseVersion: "1.1.0", setting: "airport", proofStatus: "proved", timestamp: "2026-12-12T10:00:00Z" }),
    ];
    expect(computeUnitMastery(versionBumpedSameCase, curriculum, nowIso)["F1"]?.cleanSolveCount).toBe(1);

    // P1-4c: extra 4th unproved clean case never revokes already-satisfied 3 proved solves
    const threeProvedPlusExtraUnproved = [
      makeEvent({ caseId: "CB1-01", setting: "airport", timestamp: "2026-12-01T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-01", setting: "train", timestamp: "2026-12-06T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB2-02", setting: "train", timestamp: "2026-12-12T10:00:00Z", proofStatus: "proved" }),
      makeEvent({ caseId: "CB3-02", setting: "kitchen", timestamp: "2026-12-14T10:00:00Z" }),
    ];
    expect(computeUnitMastery(threeProvedPlusExtraUnproved, curriculum, nowIso)["F1"]?.status).toBe("mastered");
  });
});
