import { describe, expect, it } from "vitest";
import {
  AccuseConfigSchema,
  ClassifyConfigSchema,
  EliminateConfigSchema,
  exportComponentJsonSchemas,
} from "./components.js";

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
});
