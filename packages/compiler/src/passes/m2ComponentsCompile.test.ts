import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import { CastRegistrySchema, CurriculumRegistrySchema, SettingsRegistrySchema } from "@dc/core";
import { compileCasefile } from "../compile.js";
import type { Registries } from "./linker.js";
import { formatSolverReport } from "../report/solverReport.js";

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

describe("M2 interactive component compilation, fallback traps & solver report (CC-05, CC-14)", () => {
  const registries = loadRegistries();

  it("compiles a casefile exercising venn@1, segment@1, timeline@1, grid@1, suppose@1 and @demo locks", () => {
    const source = `---
id: TEST-M2-ALL
version: 0.1.0
title: M2 Components All
casebook: CB1
order: 2
rank: R1
setting: airport
units: [F2, F3, F4, D5, D6]
assesses: [F2.R1.a, F3.R1.a, F4.R1.a, D5.R1.a, D6.R1.a]
minutes: 15
cast: [watson, ali, mei]
world:
  people:
    ali: { cap: red, gate: B2 }
    mei: { cap: blue, gate: G7 }
  shown: [people.cap]
  unknown:
    owner: { one_of: people }
  truth:
    owner: mei
clues:
  K1:
    text: "Pass belongs to gate G7."
    source: saw
    by: watson
    logic: "owner.gate = 'G7'"
  K2:
    text: "Gate roster."
    source: document
    reveals: [people.gate]
---
## Hook {beat: hook}
@scene gate7-morning
@clue K1
@clue K2
WATSON: Let's test all tools!

## Model {beat: model}
@demo venn_step item 1
@demo seg_step item 1
@demo tl_step item 1
WATSON: Watch how each worked item is locked.

## Try {beat: try}
::: interact venn venn_step
assesses: [F2.R1.a]
circles:
  - { id: red, label: Red hat }
  - { id: gate, label: Gate G7 }
items:
  - text: "Demo card"
    answer: red
  - text: "Both clues"
    answer: gate+red
    traps:
      gate: F2-T1
      red: F2-T1
      neither: F2-T1
hints:
  - "Check both traits carefully."
  - "Put Both clues inside the overlap."
:::

::: interact segment seg_step
assesses: [F3.R1.a]
items:
  - tokens: ["Saw it,", "so wait."]
    splitAfter: 0
  - tokens: ["Left bag,", "she was", "late."]
    splitAfter: 0
    traps:
      "1": F3-T1
hints:
  - "Keep clause 1 intact."
  - "Split right after 'Left bag,'."
:::

::: interact timeline tl_step
assesses: [F4.R1.a]
slots: ["Earlier", "Later"]
events:
  - id: e1
    text: "First check"
    position: 0
  - id: e2
    text: "Second check"
    position: 1
    traps:
      "0": F4-T1
hints:
  - "Compare event timestamps."
  - "Place Second check after First check."
:::

::: interact grid grid_step
assesses: [D6.R1.a]
rows:
  - { id: ali, label: Ali }
  - { id: mei, label: Mei }
cols:
  - { id: b2, label: B2 }
  - { id: g7, label: G7 }
solution:
  ali: b2
  mei: g7
traps:
  "ali:g7": D1-T1
  "mei:b2": D1-T1
hints:
  - "Check the gate roster."
  - "Ali matches B2 and Mei matches G7."
:::

::: interact suppose sup_step
assesses: [D5.R1.a]
statements:
  - id: s1
    speaker: ali
    text: "I took Tokyo."
    clashesWith: [s2]
  - id: s2
    speaker: mei
    text: "Only Mei took G7."
    clashesWith: [s1]
answer: s2
traps:
  s1: D1-T2
hints:
  - "Suppose Ali true and check Clue K1."
  - "Only Mei fits G7 cleanly."
:::

## Prove {beat: prove}
::: accuse owner
question: Who owns the pass?
:::

## Name {beat: name}
@card F2

## Carry {beat: carry}
@carry "Check overlaps and timeline order."
`;

    const res = compileCasefile({ source, file: "m2-all.case.md", registries });
    expect(res.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    expect(res.ok).toBe(true);
    const prog = res.program!;
    expect(prog.requires.components["venn"]).toBe(1);
    expect(prog.requires.components["segment"]).toBe(1);
    expect(prog.requires.components["timeline"]).toBe(1);
    expect(prog.requires.components["grid"]).toBe(1);
    expect(prog.requires.components["suppose"]).toBe(1);

    // @demo locked item 1 traps are NOT emitted as unreachable fallback feedback
    const vennPlay = prog.program.find((ins) => ins.op === "interact" && ins.id === "venn_step" && ins.mode === "play");
    expect(vennPlay?.op === "interact" && vennPlay.outcomes["trap:F2-T1"]).toBeDefined();

    const report = formatSolverReport(prog, res.diagnostics);
    expect(report).toContain("**owner** -> Truth: `mei`");
    expect(report).toContain("Minimal Proof Sets: {K1 + K2}");
  });
});
