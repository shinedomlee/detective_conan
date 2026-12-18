import { describe, expect, it } from "vitest";
import type { PlayEvent } from "@dc/core";
import { computeCalibration } from "./calibration.js";

function evWithConfidence(
  id: string,
  confidence: "guess" | "think" | "sure" | undefined,
  ok: boolean,
  profileId = "chris",
  overrides: Partial<PlayEvent> = {}
): PlayEvent {
  return {
    eventId: id,
    profileId,
    caseId: "CB1-01",
    caseVersion: "1.0.0",
    setting: "airport",
    stepId: "accuse_owner",
    pc: 10,
    assesses: ["D1.R1.a"],
    traps: [],
    status: ok ? "correct" : "wrong",
    proofStatus: ok ? "proved" : "wrong",
    ...(confidence !== undefined ? { confidence } : {}),
    hintsUsed: 0,
    attempts: 1,
    durationMs: 500,
    timestamp: "2026-12-17T10:00:00.000Z",
    ...overrides,
  };
}

describe("Confidence calibration scoring (TA-12)", () => {
  it("handles empty confidence events gracefully", () => {
    const empty = computeCalibration([evWithConfidence("1", undefined, true)]);
    expect(empty.totalRated).toBe(0);
    expect(empty.score).toBeNull();
    expect(empty.overallAccuracy).toBeNull();
  });

  it("flags overconfidence when 'sure' predictions frequently miss and scores well-calibrated runs high", () => {
    const overconfident = computeCalibration([
      evWithConfidence("1", "sure", false, "chris", { caseId: "CB1-01" }),
      evWithConfidence("2", "sure", false, "chris", { caseId: "CB1-02" }),
      evWithConfidence("3", "sure", true, "chris", { caseId: "CB1-03" }),
    ]);
    expect(overconfident.score).toBeLessThan(50);
    expect(overconfident.insight).toContain("Overconfident");

    const calibrated = computeCalibration([
      evWithConfidence("1", "guess", false, "chris", { caseId: "CB1-01" }),
      evWithConfidence("2", "guess", true, "chris", { caseId: "CB1-02" }),
      evWithConfidence("3", "guess", false, "chris", { caseId: "CB1-03" }),
      evWithConfidence("4", "think", true, "chris", { caseId: "CB1-04" }),
      evWithConfidence("5", "think", true, "chris", { caseId: "CB1-05" }),
      evWithConfidence("6", "think", false, "chris", { caseId: "CB1-06" }),
      evWithConfidence("7", "sure", true, "chris", { caseId: "CB1-07" }),
      evWithConfidence("8", "sure", true, "chris", { caseId: "CB1-08" }),
      evWithConfidence("9", "sure", true, "chris", { caseId: "CB2-01" }),
    ]);
    expect(calibrated.score).toBeGreaterThanOrEqual(85);
    expect(calibrated.insight).toContain("Well calibrated");
  });

  it("deduplicates retries within the same run/step to prevent double counting (TA-12)", () => {
    const retriesInSameRun = computeCalibration([
      evWithConfidence("r1", "sure", false, "chris", { caseId: "CB1-01", attempts: 1, proofStatus: "right_unproved", status: "partial", timestamp: "2026-12-17T10:00:00.000Z" }),
      evWithConfidence("r2", "sure", true, "chris", { caseId: "CB1-01", attempts: 2, proofStatus: "proved", status: "correct", timestamp: "2026-12-17T10:01:00.000Z" }),
    ]);
    expect(retriesInSameRun.totalRated).toBe(1);
    expect(retriesInSameRun.overallAccuracy).toBe(0);
  });
});
