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

const BASE_CASE_HEADER = `---
id: TEST-CFG
version: 0.1.0
title: CFG Fair Play Check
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
    text: "The pass is for Tokyo."
    source: saw
    by: watson
    logic: "owner.flight = 'Tokyo'"
  K2:
    text: "Flight list for Ali and Mei."
    source: document
    reveals: [people.flight]
---
`;

describe("CFG fair-play, can't-tell checkpoint & reachability checks (CC-08, CC-09, CC-11)", () => {
  const registries = loadRegistries();

  it("flags CC-08 when a branch skips a required proof clue before accuse", () => {
    const source = `${BASE_CASE_HEADER}
## Gate {beat: hook}
@scene gate7-morning
@clue K1
WATSON: Let's pick a path.
::: choice route
options:
  - text: "Direct"
    goto: skip
  - text: "Check list"
    goto: withK2
:::

{#withK2}
@clue K2
@goto go_try

{#skip}
@goto go_try

{#go_try}
## Model {beat: model}
WATSON: Watch closely.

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
  - "Check whether it was observed directly."
  - "Pick Saw it when someone saw the cap."
:::

## Prove {beat: prove}
::: accuse owner
question: Whose pass?
:::

## Name {beat: name}
@card F1

## Carry {beat: carry}
@carry "Check clues."
`;
    const res = compileCasefile({ source, file: "cc08.case.md", registries });
    expect(res.ok).toBe(false);
    expect(res.diagnostics.some((d) => d.code === "CC-08")).toBe(true);
  });

  it("accepts CC-09 checkpoint with >=2 candidates and rejects checkpoint after all proving clues", () => {
    const goodSource = `${BASE_CASE_HEADER}
## Gate {beat: hook}
@scene gate7-morning
@clue K1
@checkpoint cant_tell_yet owner
WATSON: Too soon to accuse — flight list is still missing!

## Model {beat: model}
WATSON: Watch closely.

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
  - "Check whether it was observed directly."
  - "Pick Saw it when someone saw the cap."
:::

## Prove {beat: prove}
@clue K2
::: accuse owner
question: Whose pass?
:::

## Name {beat: name}
@card F1

## Carry {beat: carry}
@carry "Check clues."
`;
    const goodRes = compileCasefile({ source: goodSource, file: "cc09-good.case.md", registries });
    expect(goodRes.ok).toBe(true);

    const lateSource = goodSource
      .replace("@checkpoint cant_tell_yet owner\n", "")
      .replace("@clue K2\n", "@clue K2\n@checkpoint cant_tell_yet owner\n");
    const lateRes = compileCasefile({ source: lateSource, file: "cc09-bad.case.md", registries });
    expect(lateRes.ok).toBe(false);
    expect(lateRes.diagnostics.some((d) => d.code === "CC-09")).toBe(true);
  });

  it("flags CC-11 for unreachable script after unconditional @goto and infinite loops", () => {
    const unreachableSource = `${BASE_CASE_HEADER}
## Gate {beat: hook}
@scene gate7-morning
@clue K1
@clue K2
@goto after_dead
WATSON: Nobody ever reaches this line!

{#after_dead}
## Model {beat: model}
WATSON: Model.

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
  - "Check whether it was observed directly."
  - "Pick Saw it when someone saw the cap."
:::

## Prove {beat: prove}
::: accuse owner
question: Whose pass?
:::

## Name {beat: name}
@card F1

## Carry {beat: carry}
@carry "Check clues."
`;
    const deadRes = compileCasefile({ source: unreachableSource, file: "cc11-dead.case.md", registries });
    expect(deadRes.ok).toBe(false);
    expect(deadRes.diagnostics.some((d) => d.code === "CC-11")).toBe(true);

    const loopSource = unreachableSource
      .replace("@goto after_dead\nWATSON: Nobody ever reaches this line!\n\n{#after_dead}\n", "")
      .replace('@carry "Check clues."', '{#forever}\nWATSON: Stuck!\n@goto forever\n@carry "Check clues."');
    const loopRes = compileCasefile({ source: loopSource, file: "cc11-loop.case.md", registries });
    expect(loopRes.ok).toBe(false);
    expect(loopRes.diagnostics.some((d) => d.code === "CC-11")).toBe(true);
  });

  it("handles nested @call subroutines, allowCantTell distractors, and invalid checkpoints cleanly", () => {
    const subSource = `${BASE_CASE_HEADER}
## Gate {beat: hook}
@scene gate7-morning
@call sub_outer
WATSON: Clues gathered.

## Model {beat: model}
WATSON: Model.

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
  - "Check whether it was observed directly."
  - "Pick Saw it when someone saw the cap."
:::

## Prove {beat: prove}
::: accuse owner
question: Whose pass?
allowCantTell: true
:::

## Name {beat: name}
@card F1

## Carry {beat: carry}
@carry "Check clues."
@end_case

{#sub_outer}
@clue K1
@call sub_inner
@return

{#sub_inner}
@clue K2
@return
`;
    const okRes = compileCasefile({ source: subSource, file: "nested-sub.case.md", registries });
    expect(okRes.ok).toBe(true);
    expect(okRes.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    expect(okRes.program?.proofs["owner"]?.sets).toEqual([["K1", "K2"]]);

    const badCp = subSource.replace("WATSON: Clues gathered.", "@checkpoint cant_tell_yet ghost");
    const badCpRes = compileCasefile({ source: badCp, file: "bad-cp.case.md", registries });
    expect(badCpRes.ok).toBe(false);
    expect(badCpRes.diagnostics.some((d) => d.code === "CC-03")).toBe(true);
  });
});
