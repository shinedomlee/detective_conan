import { describe, expect, it } from "vitest";
import { CurriculumRegistrySchema, CastRegistrySchema, SettingsRegistrySchema } from "./registry.js";

describe("Registry Zod v4 schemas", () => {
  it("validates a well-formed curriculum registry", () => {
    const parsed = CurriculumRegistrySchema.safeParse({
      schemaVersion: 1,
      pillars: [{ id: "F", name: "Foundation", guide: "content/guides/Pillar1_Foundation.md" }],
      units: {
        F1: {
          pillar: "F",
          kidName: "See vs think",
          formalName: "Observation vs inference",
          opensAt: "R1",
          card: { rule: "Write down what was seen.", example: "Mud on shoes" },
          objectives: { "F1.R1.a": { rank: "R1", text: "Tag sentences" } },
          traps: { "F1-T1": { name: "Inference as sighting", defaultFeedback: "Did they see it?" } },
          patterns: {
            "F1-P1": {
              name: "Statement tagging",
              component: "classify@1",
              defaultTraps: { thinks: { saw: "F1-T1" } },
            },
          },
        },
      },
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects pattern defaultTraps pointing to undeclared traps", () => {
    const parsed = CurriculumRegistrySchema.safeParse({
      schemaVersion: 1,
      pillars: [{ id: "F", name: "Foundation", guide: "content/guides/Pillar1_Foundation.md" }],
      units: {
        F1: {
          pillar: "F",
          kidName: "See vs think",
          formalName: "Observation vs inference",
          opensAt: "R1",
          card: { rule: "Rule", example: "Example" },
          objectives: { "F1.R1.a": { rank: "R1", text: "Tag sentences" } },
          traps: { "F1-T1": { name: "Trap 1", defaultFeedback: "Feedback" } },
          patterns: {
            "F1-P1": {
              name: "Statement tagging",
              component: "classify@1",
              defaultTraps: { thinks: { saw: "F1-T99" } },
            },
          },
        },
      },
    });
    expect(parsed.success).toBe(false);
  });

  it("validates cast and settings registries", () => {
    expect(
      CastRegistrySchema.safeParse({
        schemaVersion: 1,
        actors: {
          watson: { id: "watson", name: "Watson", role: "Mentor", poses: ["neutral", "thinking"] },
        },
      }).success
    ).toBe(true);

    expect(
      SettingsRegistrySchema.safeParse({
        schemaVersion: 1,
        settings: {
          airport: { id: "airport", name: "Skyport Airport", scenes: ["gate7-morning"] },
        },
      }).success
    ).toBe(true);
  });

  it("rejects objectives whose ID rank segment disagrees with rank field", () => {
    const parsed = CurriculumRegistrySchema.safeParse({
      schemaVersion: 1,
      pillars: [{ id: "D", name: "Deduction", guide: "D.md" }],
      units: {
        D5: {
          pillar: "D",
          kidName: "Truth and lies",
          formalName: "Contradiction",
          opensAt: "R1",
          card: { rule: "Test one true", example: "Clashing stories" },
          objectives: { "D5.R1.a": { rank: "R2", text: "Check consistency" } },
          traps: {},
          patterns: {},
        },
      },
    });
    expect(parsed.success).toBe(false);
  });
});
