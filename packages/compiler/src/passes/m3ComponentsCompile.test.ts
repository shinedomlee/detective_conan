import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import {
  CastRegistrySchema,
  CurriculumRegistrySchema,
  SettingsRegistrySchema,
  type CurriculumRegistry,
} from "@dc/core";
import { compileCasefile } from "../compile.js";
import type { Registries } from "./linker.js";

const REPO_ROOT = path.resolve(__dirname, "../../../..");

function loadTestRegistries(): Registries {
  const regDir = path.join(REPO_ROOT, "content/registries");
  const baseCurriculum = CurriculumRegistrySchema.parse(
    parseYaml(fs.readFileSync(path.join(regDir, "curriculum.yaml"), "utf8"))
  );
  const curriculum: CurriculumRegistry = {
    ...baseCurriculum,
    units: {
      ...baseCurriculum.units,
      E1: {
        pillar: "E",
        kidName: "Find the rule",
        formalName: "Inductive rule hypothesis & testing",
        opensAt: "R1",
        card: { rule: "Test guesses against every clue.", example: "Check exceptions." },
        objectives: { "E1.R1.a": { rank: "R1", text: "Pick the rule matching all clues" } },
        traps: {
          "E1-T1": { name: "Rule ignores exception", defaultFeedback: "Check every case!" },
          "E1-T2": { name: "Wrong support clue", defaultFeedback: "Pick a clue that backs the rule." },
        },
        patterns: { "E1-P1": { name: "Rule choice", component: "choose@1" } },
      },
      E2: {
        pillar: "E",
        kidName: "Counterexamples",
        formalName: "Falsification & causal links",
        opensAt: "R1",
        card: { rule: "One mismatch breaks always.", example: "Check every link." },
        objectives: { "E2.R1.a": { rank: "R1", text: "Connect causes and effects cleanly" } },
        traps: {
          "E2-T1": { name: "Decoy causal link", defaultFeedback: "Follow the evidence arrow." },
        },
        patterns: { "E2-P1": { name: "Causal link board", component: "link@1" } },
      },
      C2: {
        pillar: "C",
        kidName: "Fair tests",
        formalName: "Control of variables strategy",
        opensAt: "R1",
        card: { rule: "Change one thing at a time.", example: "Keep everything else equal." },
        objectives: { "C2.R1.a": { rank: "R1", text: "Run a fair single-variable test" } },
        traps: {
          "C2-T1": { name: "Changed two things at once", defaultFeedback: "Only change one factor!" },
          "C2-T2": { name: "Unproved conclusion", defaultFeedback: "Match the outcome." },
        },
        patterns: { "C2-P1": { name: "Fair test bench", component: "probe@1" } },
      },
      C3: {
        pillar: "C",
        kidName: "Likely or sure?",
        formalName: "Qualitative probability & calibration",
        opensAt: "R1",
        card: { rule: "Place claims from impossible to certain.", example: "9 of 10 is likely, not certain." },
        objectives: { "C3.R1.a": { rank: "R1", text: "Rate likelihood on the scale" } },
        traps: {
          "C3-T1": { name: "Treated likely as certain", defaultFeedback: "Could the rare item happen?" },
        },
        patterns: { "C3-P1": { name: "Likelihood meter", component: "meter@1" } },
      },
    },
  };

  return {
    curriculum,
    cast: CastRegistrySchema.parse(
      parseYaml(fs.readFileSync(path.join(regDir, "cast.yaml"), "utf8"))
    ),
    settings: SettingsRegistrySchema.parse(
      parseYaml(fs.readFileSync(path.join(regDir, "settings.yaml"), "utf8"))
    ),
  };
}

describe("M3 interactive component compilation & check-pack support", () => {
  const registries = loadTestRegistries();

  it("compiles a story case exercising choose@1, link@1, probe@1, meter@1 and @demo locks", () => {
    const source = `---
id: TEST-M3-ALL
version: 0.1.0
title: M3 Components All
casebook: CB2
order: 1
rank: R1
setting: school
units: [E1, E2, C2, C3]
assesses: [E1.R1.a, E2.R1.a, C2.R1.a, C3.R1.a]
minutes: 14
cast: [watson, ali, mei]
world:
  people:
    ali: { badge: silver, flight: Osaka }
    mei: { badge: gold, flight: Tokyo }
  shown: [people.badge]
  unknown:
    culprit: { one_of: people }
  truth:
    culprit: mei
clues:
  K1:
    text: "The pass scanned at Gate 7 belongs to Tokyo."
    source: saw
    by: watson
    logic: "culprit.flight = 'Tokyo'"
  K2:
    text: "Departure list."
    source: document
    reveals: [people.flight]
---

## Hook {beat: hook}
@scene classroom
@enter WATSON left
WATSON: Let's test our four M3 gadgets!

## Model {beat: model}
@demo links-check item 1
@demo meter-check item 1
WATSON: Notice how one edge and one meter statement are locked as examples.

## Try {beat: try}
@clue K1
::: interact choose choose-rule
pattern: E1-P1
assesses: [E1.R1.a]
prompt: Pick the rule and supporting evidence.
options:
  - { id: opt1, text: "Only gold badges open the door." }
  - { id: opt2, text: "Silver badges open every door." }
answer: opt1
validSupportClues: [K1]
traps: { opt2: E1-T1 }
wrongClueTrap: E1-T2
hints:
  - "Check who got through."
  - "Attach clue K1."
:::
@on trap E1-T1
WATSON: Check opt2 carefully.
@on correct
@clue K2
@end

::: interact link links-check
pattern: E2-P1
assesses: [E2.R1.a]
nodes:
  - { id: c1, label: "Heavy rain", group: left }
  - { id: c2, label: "Tail wind", group: left }
  - { id: e1, label: "Slippery runway", group: right }
  - { id: e2, label: "Short landing", group: right }
solution:
  - { from: c1, to: e1 }
  - { from: c2, to: e2 }
traps:
  "c1->e2": E2-T1
wrongEdgeTrap: E2-T1
hints:
  - "Rain affects grip."
  - "Match tailwind."
:::
@on trap E2-T1
WATSON: Rain didn't shorten the landing roll.
@on correct
WATSON: Clean links!
@end

::: interact probe fair-test
pattern: C2-P1
assesses: [C2.R1.a]
targetFactor: wing
factors:
  - id: wing
    label: Wing Width
    options:
      - { id: wide, label: Wide }
      - { id: narrow, label: Narrow }
  - id: weight
    label: Paper Weight
    options:
      - { id: light, label: Light }
      - { id: heavy, label: Heavy }
baseline: { wing: wide, weight: light }
baselineResult: "Flew 4m"
outcomes:
  - when: { wing: narrow, weight: light }
    result: "Flew 7m"
defaultResult: "Flew 5m"
conclusions:
  - { id: conc_wing, text: "Narrow wing flies farther." }
  - { id: conc_weight, text: "Weight decided it." }
answer: conc_wing
requireFairTest: true
unfairTestTrap: C2-T1
traps: { conc_weight: C2-T2 }
hints:
  - "Hold weight constant."
  - "Change wing only."
:::
@on trap C2-T1
WATSON: Keep all other variables steady!
@on correct
WATSON: Great fair test!
@end

::: interact meter meter-check
pattern: C3-P1
assesses: [C3.R1.a]
stops:
  - { id: impossible, label: Impossible, value: 0 }
  - { id: possible, label: Possible, value: 50 }
  - { id: likely, label: Likely, value: 75 }
  - { id: certain, label: Certain, value: 100 }
items:
  - text: "Demo locked item: picking an even number from 1..4."
    answer: possible
  - text: "Drawing a red marble from 9 red and 1 blue."
    answer: likely
    acceptedStops: [possible]
    traps: { impossible: C3-T1, certain: C3-T1 }
hints:
  - "There is still one blue marble."
  - "9 out of 10 is likely."
:::
@on trap C3-T1
WATSON: Not 100% certain!
@on correct
WATSON: Well calibrated!
@end

## Prove {beat: prove}
::: accuse culprit
question: Who did it?
confidence: true
:::

## Name {beat: name}
@card C2

## Carry {beat: carry}
@carry "Next time a friend makes a claim, ask how you would test one thing at a time!"
`;

    const res = compileCasefile({ source, file: "test-m3-all.case.md", registries });
    expect(res.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    expect(res.ok).toBe(true);
    expect(res.program).not.toBeNull();
    expect(res.program?.requires.components).toEqual({
      "choose": 1,
      "link": 1,
      "probe": 1,
      "meter": 1,
      "accuse": 1,
    });

    const linkDemo = res.program?.program.find(
      (i) => i.op === "interact" && i.component === "link@1" && i.mode === "demo"
    );
    expect(linkDemo).toBeDefined();

    const meterPlay = res.program?.program.find(
      (i) => i.op === "interact" && i.component === "meter@1" && i.mode === "play"
    );
    if (meterPlay?.op === "interact") {
      const items = meterPlay.config["items"] as Array<{ locked?: boolean }>;
      expect(items[0]?.locked).toBe(true);
      expect(items[1]?.locked).toBeUndefined();
    }
  });

  it("rejects unknown world clue references in choose@1 validSupportClues and unreachable @on trap handlers", () => {
    const badClueSource = `---
id: TEST-M3-BADCLUE
version: 0.1.0
title: Bad Clue Ref
casebook: CB2
order: 2
rank: R1
setting: school
units: [E1]
assesses: [E1.R1.a]
minutes: 10
cast: [watson]
---

## Hook {beat: hook}
@scene classroom
WATSON: Hi!
## Model {beat: model}
WATSON: Model.
## Try {beat: try}
::: interact choose bad-choose
assesses: [E1.R1.a]
options:
  - { id: o1, text: "A" }
  - { id: o2, text: "B" }
answer: o1
validSupportClues: [K_MISSING]
:::
## Prove {beat: prove}
WATSON: Done.
## Name {beat: name}
@card E1
## Carry {beat: carry}
@carry "Bye."
`;
    const badClueRes = compileCasefile({ source: badClueSource, file: "bad-clue.case.md", registries });
    expect(badClueRes.ok).toBe(false);
    expect(badClueRes.diagnostics.some((d) => d.code === "CC-03" && d.message.includes("K_MISSING"))).toBe(true);

    const unreachableTrapSource = `---
id: TEST-M3-DEADTRAP
version: 0.1.0
title: Dead Trap
casebook: CB2
order: 3
rank: R1
setting: school
units: [C3]
assesses: [C3.R1.a]
minutes: 10
cast: [watson]
---

## Hook {beat: hook}
@scene classroom
WATSON: Hi!
## Model {beat: model}
@demo m1 item 1
## Try {beat: try}
::: interact meter m1
assesses: [C3.R1.a]
stops:
  - { id: low, label: Low, value: 0 }
  - { id: mid, label: Mid, value: 50 }
  - { id: high, label: High, value: 100 }
items:
  - text: "Demoed only"
    answer: mid
    traps: { high: C3-T1 }
  - text: "Real item"
    answer: low
:::
@on trap C3-T1
WATSON: Unreachable after demo!
@on correct
WATSON: Nice!
@end
## Prove {beat: prove}
WATSON: Done.
## Name {beat: name}
@card C3
## Carry {beat: carry}
@carry "Bye."
`;
    const deadRes = compileCasefile({
      source: unreachableTrapSource,
      file: "dead-trap.case.md",
      registries,
    });
    expect(deadRes.ok).toBe(false);
    expect(deadRes.diagnostics.some((d) => d.code === "CC-11" && d.message.includes("C3-T1"))).toBe(true);

    // CC-08 fair-play error when choose@1 requires world clue K1 before K1 is revealed
    const unrevealedSupportSource = `---
id: TEST-M3-UNREVEALED
version: 0.1.0
title: Unrevealed Choose Clue
casebook: CB2
order: 4
rank: R1
setting: school
units: [E1]
assesses: [E1.R1.a]
minutes: 10
cast: [watson]
world:
  people:
    ali: { badge: silver }
    mei: { badge: gold }
  shown: [people.badge]
  unknown:
    culprit: { one_of: people }
  truth:
    culprit: mei
clues:
  K1:
    text: "Gold badge needed."
    source: saw
    logic: "culprit.badge = 'gold'"
---

## Hook {beat: hook}
@scene classroom
WATSON: Hi!
## Model {beat: model}
WATSON: Model.
## Try {beat: try}
::: interact choose c_unfair
assesses: [E1.R1.a]
options:
  - { id: o1, text: "A" }
  - { id: o2, text: "B" }
answer: o1
validSupportClues: [K1]
traps: { o2: E1-T1 }
wrongClueTrap: E1-T2
hints:
  - "Hint 1."
  - "Hint 2."
:::
@on correct
@clue K1
@end
## Prove {beat: prove}
::: accuse culprit
question: Who did it?
:::
## Name {beat: name}
@card E1
## Carry {beat: carry}
@carry "Bye."
`;
    const unfairRes = compileCasefile({
      source: unrevealedSupportSource,
      file: "unfair-choose.case.md",
      registries,
    });
    expect(unfairRes.ok).toBe(false);
    expect(unfairRes.diagnostics.some((d) => d.code === "CC-08" && d.message.includes("c_unfair"))).toBe(true);

    // CC-11 rejects @on trap E1-T2 when choose@1 has no validSupportClues
    const deadWrongClueTrapSource = `---
id: TEST-M3-DEADCHOOSETRAP
version: 0.1.0
title: Dead WrongClue Trap
casebook: CB2
order: 5
rank: R1
setting: school
units: [E1]
assesses: [E1.R1.a]
minutes: 10
cast: [watson]
---

## Hook {beat: hook}
@scene classroom
WATSON: Hi!
## Model {beat: model}
WATSON: Model.
## Try {beat: try}
::: interact choose c_dead
assesses: [E1.R1.a]
options:
  - { id: o1, text: "A" }
  - { id: o2, text: "B" }
answer: o1
traps: { o2: E1-T1 }
wrongClueTrap: E1-T2
hints:
  - "Hint 1."
  - "Hint 2."
:::
@on trap E1-T2
WATSON: Cannot trigger without validSupportClues.
@on correct
WATSON: OK.
@end
## Prove {beat: prove}
WATSON: Done.
## Name {beat: name}
@card E1
## Carry {beat: carry}
@carry "Bye."
`;
    const deadChooseRes = compileCasefile({
      source: deadWrongClueTrapSource,
      file: "dead-choose-trap.case.md",
      registries,
    });
    expect(deadChooseRes.ok).toBe(false);
    expect(deadChooseRes.diagnostics.some((d) => d.code === "CC-11" && d.message.includes("E1-T2"))).toBe(true);
  });

  it("compiles non-story kind: check packs with only try scenes deterministically", () => {
    const checkSource = `---
id: CHK-01
version: 1.0.0
title: Before & After Check
casebook: check-r1
order: 1
rank: R1
setting: classroom
kind: check
units: [E1]
assesses: [E1.R1.a]
minutes: 5
cast: [watson]
---

## Quick Check {beat: try}
@scene classroom
::: interact choose q1
pattern: E1-P1
assesses: [E1.R1.a]
options:
  - { id: a, text: "First option" }
  - { id: b, text: "Second option" }
answer: a
traps: { b: E1-T1 }
:::
`;
    // Note: classroom is valid under setting: school, let's adjust setting: school below if needed; let's test CC-03 or fix setting to school:
    const validCheck = checkSource.replace("setting: classroom", "setting: school");
    const r1 = compileCasefile({ source: validCheck, file: "chk-01.case.md", registries });
    const r2 = compileCasefile({ source: validCheck, file: "chk-01.case.md", registries });
    expect(r1.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    expect(r1.ok).toBe(true);
    expect(r1.program?.header.kind).toBe("check");
    const checkInteract = r1.program?.program.find((i) => i.op === "interact");
    expect(checkInteract?.op === "interact" ? checkInteract.hints : null).toEqual([]);
    expect(r1.json).toBe(r2.json);
  });
});
