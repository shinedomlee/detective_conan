import { describe, expect, it } from "vitest";
import {
  AccuseConfigSchema,
  ClassifyConfigSchema,
  CompiledAccuseConfigSchema,
  CompiledClassifyConfigSchema,
  CompiledEliminateConfigSchema,
  EliminateConfigSchema,
  GridConfigSchema,
  SegmentConfigSchema,
  SupposeConfigSchema,
  TimelineConfigSchema,
  VennConfigSchema,
  exportComponentJsonSchemas,
  getVennRegionIds,
} from "./components.js";
import {
  MasteryStatusSchema,
  ParentPinRecordSchema,
  PlayerSettingsSchema,
  StorageExportBundleSchema,
  VMSnapshotSchema,
} from "./caseProgram.js";

describe("Component Zod v4 schemas & JSON Schema export (PC-01)", () => {
  it("validates classify@1 config and rejects unknown bin references", () => {
    const valid = ClassifyConfigSchema.safeParse({
      variant: "bins",
      bins: [
        { id: "saw", label: "Saw it", icon: "eye" },
        { id: "thinks", label: "Thinks it", icon: "thought" },
      ],
      items: [
        { text: "I saw a red cap.", answer: "saw", traps: { thinks: "F1-T2" } },
      ],
    });
    expect(valid.success).toBe(true);

    const invalidAnswer = ClassifyConfigSchema.safeParse({
      variant: "bins",
      bins: [
        { id: "saw", label: "Saw it" },
        { id: "thinks", label: "Thinks it" },
      ],
      items: [{ text: "Bad item", answer: "heard" }],
    });
    expect(invalidAnswer.success).toBe(false);

    const trapOnCorrect = ClassifyConfigSchema.safeParse({
      variant: "bins",
      bins: [
        { id: "saw", label: "Saw it" },
        { id: "thinks", label: "Thinks it" },
      ],
      items: [{ text: "Bad trap", answer: "saw", traps: { saw: "F1-T1" } }],
    });
    expect(trapOnCorrect.success).toBe(false);
  });

  it("validates eliminate@1 and accuse@1 configs and rejects unknown keys via strictObject", () => {
    expect(EliminateConfigSchema.safeParse({ cards: "people" }).success).toBe(true);
    expect(EliminateConfigSchema.safeParse({ cards: "people", expectedSurvivor: ["mei"] }).success).toBe(false);
    expect(
      AccuseConfigSchema.safeParse({
        unknown: "owner",
        question: "Whose boarding pass is it?",
        confidence: true,
      }).success
    ).toBe(true);
    expect(
      AccuseConfigSchema.safeParse({
        unknown: "owner",
        question: "Whose boarding pass is it?",
        allowCanTell: true,
      }).success
    ).toBe(false);
    expect(
      AccuseConfigSchema.safeParse({
        unknown: "owner",
        question: "Who is it?",
        cantTellExpected: true,
      }).success
    ).toBe(false);
    expect(
      VennConfigSchema.safeParse({
        circles: [
          { id: "neither", label: "Neither" },
          { id: "a+b", label: "Plus" },
        ],
        items: [{ text: "Item", answer: "neither" }],
      }).success
    ).toBe(false);
  });

  it("exports Draft 2020-12 JSON Schemas via Zod v4 z.toJSONSchema", () => {
    const schemas = exportComponentJsonSchemas();
    expect(Object.keys(schemas)).toEqual([
      "classify@1",
      "eliminate@1",
      "accuse@1",
      "venn@1",
      "segment@1",
      "timeline@1",
      "grid@1",
      "suppose@1",
    ]);
    const classifyJson = schemas["classify@1"] as Record<string, unknown>;
    expect(classifyJson["$schema"]).toContain("2020-12");
    expect(classifyJson["properties"]).toBeDefined();
  });

  it("validates M2 component schemas (venn@1, segment@1, timeline@1, grid@1, suppose@1)", () => {
    expect(getVennRegionIds(["ribbon", "red"])).toEqual(["red", "ribbon", "red+ribbon", "neither"]);
    expect(getVennRegionIds(["a", "b", "c"])).toEqual([
      "a",
      "b",
      "c",
      "a+b",
      "a+c",
      "b+c",
      "a+b+c",
      "neither",
    ]);

    expect(
      VennConfigSchema.safeParse({
        circles: [
          { id: "red", label: "Red tag" },
          { id: "ribbon", label: "Blue ribbon" },
        ],
        items: [{ text: "Mei's bag", answer: "red+ribbon", traps: { red: "F2-T1" } }],
      }).success
    ).toBe(true);
    expect(
      VennConfigSchema.safeParse({
        circles: [
          { id: "red", label: "Red" },
          { id: "ribbon", label: "Ribbon" },
        ],
        items: [{ text: "Bad region", answer: "green" }],
      }).success
    ).toBe(false);

    expect(
      SegmentConfigSchema.safeParse({
        items: [
          {
            tokens: ["I", "saw", "him", "steal", "it."],
            splitAfter: 2,
            traps: { "0": "F1-T1" },
          },
        ],
      }).success
    ).toBe(true);
    expect(
      SegmentConfigSchema.safeParse({
        items: [{ tokens: ["Too", "far"], splitAfter: 1 }],
      }).success
    ).toBe(false);

    expect(
      TimelineConfigSchema.safeParse({
        window: { startIndex: 1, endIndex: 2, label: "Snack window" },
        events: [
          { id: "e1", text: "Flight landed", position: 0 },
          { id: "e2", text: "Trolley parked", position: 1, traps: { "0": "D3-T1" } },
          { id: "e3", text: "Snacks gone", position: 2 },
        ],
      }).success
    ).toBe(true);
    expect(
      TimelineConfigSchema.safeParse({
        events: [
          { id: "e1", text: "A", position: 0 },
          { id: "e2", text: "B", position: 0 },
        ],
      }).success
    ).toBe(false);

    expect(
      GridConfigSchema.safeParse({
        rows: [
          { id: "ali", label: "Ali" },
          { id: "mei", label: "Mei" },
        ],
        cols: [
          { id: "tokyo", label: "Tokyo" },
          { id: "osaka", label: "Osaka" },
        ],
        solution: { ali: "osaka", mei: "tokyo" },
        givens: [{ row: "ali", col: "tokyo", value: "cross" }],
        traps: { "ali:tokyo": "D6-T1" },
      }).success
    ).toBe(true);
    expect(
      GridConfigSchema.safeParse({
        rows: [
          { id: "ali", label: "Ali" },
          { id: "mei", label: "Mei" },
        ],
        cols: [
          { id: "tokyo", label: "Tokyo" },
          { id: "osaka", label: "Osaka" },
        ],
        solution: { ali: "osaka", mei: "tokyo" },
        givens: [{ row: "ali", col: "osaka", value: "cross" }],
      }).success
    ).toBe(false);

    expect(
      SupposeConfigSchema.safeParse({
        statements: [
          { id: "s1", speaker: "ali", text: "Gate was locked.", clashesWith: ["s2"] },
          { id: "s2", speaker: "mei", text: "I walked straight in.", clashesWith: ["s1"] },
        ],
        answer: "s1",
        traps: { s2: "D5-T1" },
      }).success
    ).toBe(true);
    expect(
      SupposeConfigSchema.safeParse({
        statements: [
          { id: "s1", speaker: "ali", text: "Test", clashesWith: ["s1"] },
          { id: "s2", speaker: "mei", text: "Test 2", clashesWith: [] },
        ],
        answer: "s1",
      }).success
    ).toBe(false);

    expect(PlayerSettingsSchema.parse({ sessionReminderMinutes: 20 }).sessionReminderMinutes).toBe(20);
    expect(MasteryStatusSchema.safeParse("due_for_review").success).toBe(true);
    expect(
      ParentPinRecordSchema.safeParse({
        saltHex: "0123456789abcdef",
        hashHex: "a".repeat(64),
        updatedAt: "2026-12-17T00:00:00Z",
      }).success
    ).toBe(true);
  });

  it("validates compiled runtime component configs and snapshot/export defaults", () => {
    expect(
      CompiledClassifyConfigSchema.safeParse({
        variant: "bins",
        bins: [
          { id: "saw", labelKey: "s.cb1-01.try.001", icon: "eye" },
          { id: "thinks", labelKey: "s.cb1-01.try.003", icon: "thought" },
        ],
        items: [{ textKey: "s.cb1-01.try.004", answer: "saw", locked: true }],
      }).success
    ).toBe(true);

    expect(
      CompiledEliminateConfigSchema.safeParse({
        cards: "people",
        promptKey: "s.cb1-01.prove.001",
        expectedSurvivors: ["mei"],
      }).success
    ).toBe(true);

    expect(
      CompiledAccuseConfigSchema.safeParse({
        unknown: "owner",
        questionKey: "s.cb1-01.prove.004",
        confidence: true,
      }).success
    ).toBe(true);

    const parsedSnapshot = VMSnapshotSchema.parse({
      schemaVersion: 1,
      profileId: "chris",
      caseId: "CB1-01",
      caseVersion: "1.0.0",
      pc: 15,
      callStack: [],
      vars: {},
      lastResult: null,
      stage: { sceneId: "gate7-morning", actors: {} },
      tools: { unlocked: ["clueBoard"], clues: [], notes: [] },
      interactionState: {
        stepId: "bumble-statement",
        attempts: 0,
        hintsUsed: 0,
        draft: { assignments: { 1: "thinks" } },
        workedIndices: [],
      },
      reputationStars: 3,
      completed: false,
      safeReturnPc: 15,
    });
    expect(parsedSnapshot.earnedCards).toEqual([]);
    expect(parsedSnapshot.carryPrompts).toEqual([]);
    expect(parsedSnapshot.lastInteractionPc).toBeNull();
    expect(parsedSnapshot.activeFeedback).toBeNull();
    expect(parsedSnapshot.interactionState?.wrongIndices).toEqual([]);
    expect(parsedSnapshot.interactionState?.watsonIntercepted).toBe(false);

    const parsedBundle = StorageExportBundleSchema.safeParse({
      schemaVersion: 1,
      exportedAt: "2026-12-14T00:00:00.000Z",
      profiles: [
        {
          id: "chris",
          name: "Chris",
          avatar: "watson",
          rank: "R1",
          createdAt: "2026-12-14T00:00:00.000Z",
          settings: { readAloud: true, textSize: "m" },
        },
      ],
      snapshots: [parsedSnapshot],
      events: [],
      cards: [],
      carryQueue: [],
      meta: [],
    });
    expect(parsedBundle.success).toBe(true);
  });
});
