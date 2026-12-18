import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import { CastRegistrySchema, CurriculumRegistrySchema, SettingsRegistrySchema } from "@dc/core";
import { compileCasefile } from "../compile.js";
import type { Registries } from "./linker.js";

const REPO_ROOT = path.resolve(__dirname, "../../../..");

function loadRegistries(): Registries {
  const regDir = path.join(REPO_ROOT, "content/registries");
  return {
    curriculum: CurriculumRegistrySchema.parse(
      parseYaml(fs.readFileSync(path.join(regDir, "curriculum.yaml"), "utf8"))
    ),
    cast: CastRegistrySchema.parse(
      parseYaml(fs.readFileSync(path.join(regDir, "cast.yaml"), "utf8"))
    ),
    settings: SettingsRegistrySchema.parse(
      parseYaml(fs.readFileSync(path.join(regDir, "settings.yaml"), "utf8"))
    ),
  };
}

describe("English clue-language & R1 readability linter (CC-12)", () => {
  const registries = loadRegistries();

  it("emits non-blocking CC-12 warnings for all-not, vague logic words, and >16-word R1 sentences", () => {
    const source = `---
id: TEST-LINT
version: 0.1.0
title: Linter Warnings
casebook: CB1
order: 1
rank: R1
setting: airport
units: [F1]
assesses: [F1.R1.a]
minutes: 10
cast: [watson, ali, mei]
world:
  people:
    ali: { cap: red, flight: Osaka }
    mei: { cap: blue, flight: Tokyo }
  shown: [people.cap]
  unknown:
    owner: { one_of: people }
  truth:
    owner: mei
clues:
  K1:
    text: "The pass is near the Tokyo gate."
    source: saw
    by: watson
    logic: "owner.flight = 'Tokyo'"
  K2:
    text: "Flight list for Ali and Mei."
    source: document
    reveals: [people.flight]
---
## Gate {beat: hook}
@scene gate7-morning
@clue K1
@clue K2
WATSON: All passengers did not board that plane today.
WATSON: One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen words here!

## Model {beat: model}
WATSON: Short line.

## Try {beat: try}
::: interact classify s1
assesses: [F1.R1.a]
bins:
  - { id: saw, label: Saw }
  - { id: thinks, label: Thinks }
items:
  - text: "I saw a blue cap."
    answer: saw
    traps: { thinks: F1-T2 }
hints:
  - "Hint one."
  - "Hint two."
:::

## Prove {beat: prove}
::: accuse owner
question: Whose pass?
:::

## Name {beat: name}
@card F1

## Carry {beat: carry}
@carry "Check words."
`;

    const res = compileCasefile({ source, file: "lint.case.md", registries });
    expect(res.ok).toBe(true);
    const warnings = res.diagnostics.filter((d) => d.code === "CC-12");
    expect(warnings.every((w) => w.severity === "warning")).toBe(true);
    expect(warnings.some((w) => w.message.includes("vague word 'near'"))).toBe(true);
    expect(warnings.some((w) => w.message.includes("all ... not"))).toBe(true);
    expect(warnings.some((w) => w.message.includes("19 words"))).toBe(true);

    // Also verifies contraction phrasing ("didn't") and accurate line reporting (> 1) on prompts
    const contractionSource = source
      .replace("All passengers did not board that plane today.", "All the passengers didn't board.")
      .replace("question: Whose pass?", "question: Was it about all those gates?");
    const res2 = compileCasefile({ source: contractionSource, file: "lint2.case.md", registries });
    expect(res2.ok).toBe(true);
    const warnings2 = res2.diagnostics.filter((d) => d.code === "CC-12");
    const quantifierWarn = warnings2.find((w) => w.message.includes("didn't board"));
    expect(quantifierWarn).toBeDefined();
    expect(quantifierWarn!.line).toBeGreaterThan(1);
    const accuseQuestionWarn = res2.diagnostics.find(
      (d) => d.code === "CC-12" && d.message.includes("19 words")
    );
    expect(accuseQuestionWarn?.line).toBeGreaterThan(1);

    const uiLeakSource = source.replace(
      "Short line.",
      "Tap \"Can't tell yet\" right now!"
    );
    const res3 = compileCasefile({ source: uiLeakSource, file: "lint3.case.md", registries });
    expect(res3.ok).toBe(true);
    expect(
      res3.diagnostics.some(
        (d) => d.code === "CC-12" && d.message.includes("which UI control to tap")
      )
    ).toBe(true);
  });
});
