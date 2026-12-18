import { describe, expect, it } from "vitest";
import { CurriculumRegistrySchema, type PlayEvent } from "@dc/core";
import {
  computeBeforeAfterComparison,
  escapeCsvCell,
  exportEventsToCsv,
} from "./csvExport.js";

function loadCurriculum() {
  return CurriculumRegistrySchema.parse({
    schemaVersion: 1,
    pillars: [
      { id: "F", name: "Foundation", guide: "F.md" },
      { id: "D", name: "Deduction", guide: "D.md" },
    ],
    units: {
      F1: {
        pillar: "F",
        kidName: "See vs think",
        formalName: "Observation vs inference",
        opensAt: "R1",
        card: { rule: "Rule F1", example: "Ex F1" },
        objectives: { "F1.R1.a": { rank: "R1", text: "Obj F1" } },
        traps: { "F1-T1": { name: "Inference as sighting", defaultFeedback: "Check!" } },
        patterns: {},
      },
      D1: {
        pillar: "D",
        kidName: "Rule out",
        formalName: "Elimination",
        opensAt: "R1",
        card: { rule: "Rule D1", example: "Ex D1" },
        objectives: { "D1.R1.a": { rank: "R1", text: "Obj D1" } },
        traps: { "D1-T1": { name: "Kept ruled-out suspect", defaultFeedback: "Cross it out!" } },
        patterns: {},
      },
    },
  });
}

function makeEv(overrides: Partial<PlayEvent> & Pick<PlayEvent, "eventId" | "timestamp">): PlayEvent {
  return {
    profileId: "chris",
    caseId: "CHK-PRE",
    caseVersion: "1.0.0",
    setting: "school",
    stepId: "q1",
    pc: 1,
    assesses: ["F1.R1.a"],
    traps: [],
    status: "correct",
    hintsUsed: 0,
    attempts: 1,
    durationMs: 500,
    ...overrides,
  };
}

describe("CSV Export & Before/After Reasoning Check Comparison (PV-08, TA-13)", () => {
  const curriculum = loadCurriculum();

  it("neutralizes spreadsheet formula prefixes and escapes RFC 4180 quotes/commas", () => {
    expect(escapeCsvCell("=CMD()")).toBe("\"'=CMD()\"");
    expect(escapeCsvCell(" =CMD()")).toBe("\"' =CMD()\"");
    expect(escapeCsvCell("\n+1+2")).toBe("\"'\n+1+2\"");
    expect(escapeCsvCell("+1+2")).toBe("\"'+1+2\"");
    expect(escapeCsvCell("-42")).toBe("\"'-42\"");
    expect(escapeCsvCell("@SUM(A1)")).toBe("\"'@SUM(A1)\"");
    expect(escapeCsvCell("a, \"b\"")).toBe("\"a, \"\"b\"\"\"");

    const csv = exportEventsToCsv(
      [
        makeEv({
          eventId: "ev1",
          stepId: "=HYPERLINK(\"http://evil\")",
          traps: ["F1-T1"],
          timestamp: "2026-12-17T10:00:00Z",
        }),
      ],
      curriculum,
      { profileId: "chris" }
    );
    const lines = csv.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("\"'=HYPERLINK(\"\"http://evil\"\")\"");
  });

  it("compares baseline and post check packs cleanly separating taught vs. untaught units", () => {
    const events: PlayEvent[] = [
      // Pre-check: F1 wrong, D1 wrong
      makeEv({
        eventId: "pre-f1",
        caseId: "CHK-PRE",
        stepId: "q-f1",
        assesses: ["F1.R1.a"],
        status: "wrong",
        isCheckPack: true,
        timestamp: "2026-12-01T09:00:00Z",
      }),
      makeEv({
        eventId: "pre-d1",
        caseId: "CHK-PRE",
        stepId: "q-d1",
        assesses: ["D1.R1.a"],
        status: "wrong",
        isCheckPack: true,
        timestamp: "2026-12-01T09:05:00Z",
      }),
      // Story case teaches F1 (D1 left untaught in this synthetic scenario)
      makeEv({
        eventId: "story-f1",
        caseId: "CB1-01",
        stepId: "s1",
        assesses: ["F1.R1.a"],
        status: "correct",
        isCheckPack: false,
        timestamp: "2026-12-10T10:00:00Z",
      }),
      // Post-check: F1 improves (+100%), D1 stays 0%
      makeEv({
        eventId: "post-f1",
        caseId: "CHK-POST",
        stepId: "q-f1",
        assesses: ["F1.R1.a"],
        status: "correct",
        isCheckPack: true,
        timestamp: "2026-12-17T09:00:00Z",
      }),
      makeEv({
        eventId: "post-d1",
        caseId: "CHK-POST",
        stepId: "q-d1",
        assesses: ["D1.R1.a"],
        status: "wrong",
        isCheckPack: true,
        timestamp: "2026-12-17T09:05:00Z",
      }),
    ];

    const report = computeBeforeAfterComparison(events, curriculum, { profileId: "chris" });
    expect(report.hasPre).toBe(true);
    expect(report.hasPost).toBe(true);
    expect(report.taughtAvgDelta).toBe(1);
    expect(report.untaughtAvgDelta).toBe(0);

    const f1 = report.units.find((u) => u.unitId === "F1");
    const d1 = report.units.find((u) => u.unitId === "D1");
    expect(f1?.taught).toBe(true);
    expect(f1?.delta).toBe(1);
    expect(d1?.taught).toBe(false);
    expect(d1?.delta).toBe(0);
  });

  it("segments re-runs with unsolved baseline steps and multi-case Check Pack sessions accurately", () => {
    // 1) Re-running the same caseId when baseline ended wrong
    const sameCaseUnsolved = [
      makeEv({
        eventId: "s1",
        caseId: "CHK-01",
        stepId: "q1",
        assesses: ["F1.R1.a"],
        status: "wrong",
        isCheckPack: true,
        timestamp: "2026-12-01T09:00:00Z",
      }),
      makeEv({
        eventId: "story1",
        caseId: "CB1-01",
        stepId: "s1",
        assesses: ["F1.R1.a"],
        status: "correct",
        isCheckPack: false,
        timestamp: "2026-12-05T09:00:00Z",
      }),
      makeEv({
        eventId: "s2",
        caseId: "CHK-01",
        stepId: "q1",
        assesses: ["F1.R1.a"],
        status: "correct",
        isCheckPack: true,
        timestamp: "2026-12-12T09:00:00Z",
      }),
    ];
    const rerunReport = computeBeforeAfterComparison(sameCaseUnsolved, curriculum, { profileId: "chris" });
    expect(rerunReport.hasPre).toBe(true);
    expect(rerunReport.hasPost).toBe(true);
    expect(rerunReport.units.find((u) => u.unitId === "F1")?.delta).toBe(1);

    // 2) Multi-case Check Pack [CHK-01 (F1), CHK-02 (D1)] run together at Pre and Post
    const multiCasePack = [
      makeEv({
        eventId: "p1",
        caseId: "CHK-01",
        stepId: "q-f1",
        assesses: ["F1.R1.a"],
        status: "wrong",
        isCheckPack: true,
        timestamp: "2026-12-01T09:00:00Z",
      }),
      makeEv({
        eventId: "p2",
        caseId: "CHK-02",
        stepId: "q-d1",
        assesses: ["D1.R1.a"],
        status: "wrong",
        isCheckPack: true,
        timestamp: "2026-12-01T09:05:00Z",
      }),
      makeEv({
        eventId: "st-f1",
        caseId: "CB1-01",
        stepId: "s1",
        assesses: ["F1.R1.a"],
        status: "correct",
        isCheckPack: false,
        timestamp: "2026-12-08T10:00:00Z",
      }),
      makeEv({
        eventId: "q1",
        caseId: "CHK-01",
        stepId: "q-f1",
        assesses: ["F1.R1.a"],
        status: "correct",
        isCheckPack: true,
        timestamp: "2026-12-17T09:00:00Z",
      }),
      makeEv({
        eventId: "q2",
        caseId: "CHK-02",
        stepId: "q-d1",
        assesses: ["D1.R1.a"],
        status: "wrong",
        isCheckPack: true,
        timestamp: "2026-12-17T09:05:00Z",
      }),
    ];
    const multiReport = computeBeforeAfterComparison(multiCasePack, curriculum, { profileId: "chris" });
    expect(multiReport.valid).toBe(true);
    expect(multiReport.hasPre).toBe(true);
    expect(multiReport.hasPost).toBe(true);
    expect(multiReport.taughtAvgDelta).toBe(1);
    expect(multiReport.untaughtAvgDelta).toBe(0);
  });

  it("matches explicit -PRE/-POST IDs without faking POST on replayed PRE, and invalidates out-of-order runs", () => {
    // 1) Replaying CHECK-R1-PRE later does not fabricate a POST result
    const replayedPreOnly: PlayEvent[] = [
      makeEv({ eventId: "p1", caseId: "CHECK-R1-PRE", stepId: "q1", status: "wrong", isCheckPack: true, timestamp: "2026-12-01T09:00:00Z" }),
      makeEv({ eventId: "p2", caseId: "CHECK-R1-PRE", stepId: "q1", status: "correct", isCheckPack: true, timestamp: "2026-12-10T09:00:00Z" }),
    ];
    const preOnlyReport = computeBeforeAfterComparison(replayedPreOnly, curriculum, { profileId: "chris" });
    expect(preOnlyReport.valid).toBe(true);
    expect(preOnlyReport.hasPre).toBe(true);
    expect(preOnlyReport.hasPost).toBe(false);
    expect(preOnlyReport.taughtAvgDelta).toBeNull();

    // 2) Story played BEFORE CHECK-R1-PRE marks comparison invalid and nulls deltas
    const storyBeforePre: PlayEvent[] = [
      makeEv({ eventId: "st1", caseId: "CB1-01", stepId: "s1", status: "correct", isCheckPack: false, timestamp: "2026-12-01T08:00:00Z" }),
      makeEv({ eventId: "pre1", caseId: "CHECK-R1-PRE", stepId: "q1", status: "wrong", isCheckPack: true, timestamp: "2026-12-02T09:00:00Z" }),
      makeEv({ eventId: "post1", caseId: "CHECK-R1-POST", stepId: "q1", status: "correct", isCheckPack: true, timestamp: "2026-12-10T09:00:00Z" }),
    ];
    const invalidStoryFirst = computeBeforeAfterComparison(storyBeforePre, curriculum, { profileId: "chris" });
    expect(invalidStoryFirst.valid).toBe(false);
    expect(invalidStoryFirst.invalidReason).toContain("before completing the Before Check");
    expect(invalidStoryFirst.taughtAvgDelta).toBeNull();
    expect(invalidStoryFirst.units[0]?.delta).toBeNull();

    // 3) POST without PRE also marks comparison invalid
    const postWithoutPre: PlayEvent[] = [
      makeEv({ eventId: "post-only", caseId: "CHECK-R1-POST", stepId: "q1", status: "correct", isCheckPack: true, timestamp: "2026-12-10T09:00:00Z" }),
    ];
    const invalidPostOnly = computeBeforeAfterComparison(postWithoutPre, curriculum, { profileId: "chris" });
    expect(invalidPostOnly.valid).toBe(false);
    expect(invalidPostOnly.hasPre).toBe(false);
    expect(invalidPostOnly.hasPost).toBe(true);
    expect(invalidPostOnly.taughtAvgDelta).toBeNull();
  });
});
