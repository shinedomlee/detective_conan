import { describe, expect, it } from "vitest";
import {
  AccuseConfigSchema,
  ClassifyConfigSchema,
  CompiledAccuseConfigSchema,
  CompiledClassifyConfigSchema,
  CompiledEliminateConfigSchema,
  EliminateConfigSchema,
  exportComponentJsonSchemas,
} from "./components.js";
import { StorageExportBundleSchema, VMSnapshotSchema } from "./caseProgram.js";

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
  });

  it("exports Draft 2020-12 JSON Schemas via Zod v4 z.toJSONSchema", () => {
    const schemas = exportComponentJsonSchemas();
    expect(Object.keys(schemas)).toEqual(["classify@1", "eliminate@1", "accuse@1"]);
    const classifyJson = schemas["classify@1"] as Record<string, unknown>;
    expect(classifyJson["$schema"]).toContain("2020-12");
    expect(classifyJson["properties"]).toBeDefined();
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
