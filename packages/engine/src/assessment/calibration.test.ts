import { describe, expect, it } from "vitest";
import type { PlayEvent } from "@dc/core";
import { computeCalibration } from "./calibration.js";

function evWithConfidence(
  id: string,
  confidence: "guess" | "think" | "sure" | undefined,
  ok: boolean,
  profileId = "chris"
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
      evWithConfidence("1", "sure", false),
      evWithConfidence("2", "sure", false),
      evWithConfidence("3", "sure", true),
    ]);
    expect(overconfident.score).toBeLessThan(50);
    expect(overconfident.insight).toContain("Overconfident");

    const calibrated = computeCalibration([
      evWithConfidence("1", "guess", false),
      evWithConfidence("2", "guess", true),
      evWithConfidence("3", "guess", false),
      evWithConfidence("4", "think", true),
      evWithConfidence("5", "think", true),
      evWithConfidence("6", "think", false),
      evWithConfidence("7", "sure", true),
      evWithConfidence("8", "sure", true),
      evWithConfidence("9", "sure", true),
    ]);
    expect(calibrated.score).toBeGreaterThanOrEqual(85);
    expect(calibrated.insight).toContain("Well calibrated");
  });
});
