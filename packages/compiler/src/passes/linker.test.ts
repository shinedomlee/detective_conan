import { describe, expect, it } from "vitest";
import type { CastRegistry, CurriculumRegistry, SettingsRegistry } from "@dc/core";
import { compileCasefile } from "../compile.js";
import { parseCasefile } from "../parser/casefileParser.js";
import { linkCasefile, type Registries } from "./linker.js";

const mockRegistries: Registries = {
  curriculum: {
    schemaVersion: 1,
    pillars: [
      { id: "F", name: "Foundation", guide: "content/guides/Pillar1_Foundation.md" },
      { id: "D", name: "Deduction", guide: "content/guides/Pillar2_Deduction.md" },
    ],
    units: {
      F1: {
        pillar: "F",
        kidName: "See vs think",
        formalName: "Observation vs inference",
        opensAt: "R1",
        card: { rule: "Rule", example: "Example" },
        objectives: { "F1.R1.a": { rank: "R1", text: "Tag sentences" } },
        traps: {
          "F1-T1": { name: "Inference as sighting", defaultFeedback: "Did she see it?" },
          "F1-T2": { name: "Distrusting inference", defaultFeedback: "Sighting is fact!" },
          "F1-T3": { name: "Hearsay as seen", defaultFeedback: "Someone told her!" },
        },
        patterns: {
          "F1-P1": {
            name: "Statement tagging",
            component: "classify@1",
            defaults: {
              variant: "bins",
              bins: [
                { id: "saw", label: "Saw it", icon: "eye" },
                { id: "heard", label: "Heard it", icon: "ear" },
                { id: "thinks", label: "Thinks it", icon: "thought" },
              ],
            },
            defaultTraps: {
              saw: { heard: "F1-T3", thinks: "F1-T2" },
              heard: { saw: "F1-T3", thinks: "F1-T2" },
              thinks: { saw: "F1-T1", heard: "F1-T1" },
            },
          },
        },
      },
      D1: {
        pillar: "D",
        kidName: "Rule out",
        formalName: "Elimination",
        opensAt: "R1",
        card: { rule: "Cross out", example: "Example" },
        objectives: { "D1.R1.a": { rank: "R1", text: "Eliminate" } },
        traps: {},
        patterns: { "D1-P1": { name: "Elimination", component: "eliminate@1" } },
      },
    },
  } satisfies CurriculumRegistry,
  cast: {
    schemaVersion: 1,
    actors: {
      watson: { id: "watson", name: "Watson", role: "Mentor", poses: ["neutral", "pointing"] },
    },
  } satisfies CastRegistry,
  settings: {
    schemaVersion: 1,
    settings: {
      airport: { id: "airport", name: "Airport", scenes: ["gate7-morning"] },
    },
  } satisfies SettingsRegistry,
};

function makeCase(body: string): string {
  return [
    "---",
    "id: T-01",
    "title: Test",
    "casebook: CB1",
    "order: 1",
    "rank: R1",
    "setting: airport",
    "units: [F1]",
    "assesses: [F1.R1.a]",
    "minutes: 10",
    "cast: [watson]",
    "world:",
    "  people:",
    "    ali: { cap: red }",
    "    mei: { cap: none }",
    "  shown: [people.cap]",
    "  unknown:",
    "    owner: { one_of: people }",
    "  truth:",
    "    owner: mei",
    "clues:",
    "  K1: { text: 'No cap', source: saw, logic: \"owner.cap = 'none'\" }",
    "---",
    body,
  ].join("\n");
}

describe("Linker & Semantic Validator (CC-02..CC-05, CC-11)", () => {
  it("resolves @demo forward links and locks the demoed item in Try", () => {
    const src = makeCase(`
## Hook {beat: hook}
@scene gate7-morning
WATSON: Watch closely.
## Model {beat: model}
@demo stmt item 1
## Try {beat: try}
::: interact classify stmt
pattern: F1-P1
assesses: [F1.R1.a]
items:
  - text: "He must have dropped it."
    answer: thinks
  - text: "So it is his."
    answer: thinks
    traps: { saw: F1-T1 }
hints:
  - "Did they see it directly?"
  - "'So it is' signals an inference."
:::
@on trap F1-T1
WATSON: Check item 2!
@on correct
@clue K1
@end
## Prove {beat: prove}
::: accuse owner
question: Who?
:::
## Name {beat: name}
@card F1
## Carry {beat: carry}
@carry "Check at home"
`);
    const parsed = parseCasefile(src, "demo.case.md");
    expect(parsed.diagnostics).toEqual([]);
    const res = linkCasefile(parsed.ast, mockRegistries);
    expect(res.diagnostics).toEqual([]);
    const stmt = res.linked?.interactions.get("stmt");
    const items = stmt?.config["items"] as Array<{ locked?: boolean; traps?: Record<string, string> }>;
    expect(items[0]?.locked).toBe(true);
    expect(items[1]?.locked).toBeUndefined();
    expect(items[1]?.traps?.["heard"]).toBe("F1-T1"); // filled from F1-P1 defaultTraps
  });

  it("catches unreachable @on trap when @demo locks the only item carrying that trap (CC-11)", () => {
    const src = makeCase(`
## Hook {beat: hook}
WATSON: Hi.
## Model {beat: model}
@demo stmt item 1
## Try {beat: try}
::: interact classify stmt
pattern: F1-P1
assesses: [F1.R1.a]
items:
  - text: "He must have dropped it."
    answer: thinks
    traps: { saw: F1-T1 }
  - text: "I saw a red cap."
    answer: saw
:::
@on trap F1-T1
WATSON: Dead branch because item 1 was demoed!
@on correct
@clue K1
@end
## Prove {beat: prove}
::: accuse owner
question: Who?
:::
## Name {beat: name}
@card F1
## Carry {beat: carry}
@carry "Check"
`);
    const parsed = parseCasefile(src, "dead-trap.case.md");
    const res = linkCasefile(parsed.ast, mockRegistries);
    expect(res.diagnostics.some((d) => d.code === "CC-11")).toBe(true);
  });

  it("enforces 6-beat arc ordering and presence (CC-04)", () => {
    const src = makeCase(`
## Try {beat: try}
::: interact classify stmt
pattern: F1-P1
assesses: [F1.R1.a]
items:
  - text: "I saw a cap."
    answer: saw
:::
## Hook {beat: hook}
WATSON: Out of order!
`);
    const parsed = parseCasefile(src, "beats.case.md");
    const res = linkCasefile(parsed.ast, mockRegistries);
    expect(res.diagnostics.some((d) => d.code === "CC-04")).toBe(true);
  });

  it("prevents clues revealed only in @on trap/@on wrong from satisfying CC-06", () => {
    const src = [
      "---",
      "id: T-TRAP-CLUE",
      "title: Trap Clue Leak",
      "casebook: CB1",
      "order: 1",
      "rank: R1",
      "setting: airport",
      "units: [F1]",
      "assesses: [F1.R1.a]",
      "minutes: 10",
      "cast: [watson]",
      "world:",
      "  people:",
      "    ali: { cap: red, flight: Osaka }",
      "    mei: { cap: none, flight: Tokyo }",
      "  shown: [people.cap]",
      "  unknown:",
      "    owner: { one_of: people }",
      "  truth:",
      "    owner: mei",
      "clues:",
      "  K1: { text: 'Tokyo pass', source: saw, logic: \"owner.flight = 'Tokyo'\" }",
      "  K2: { text: 'Flight cards', source: document, reveals: [people.flight] }",
      "---",
      "## Hook {beat: hook}",
      "WATSON: Hi.",
      "## Model {beat: model}",
      "@demo stmt item 1",
      "## Try {beat: try}",
      "::: interact classify stmt",
      "pattern: F1-P1",
      "assesses: [F1.R1.a]",
      "items:",
      "  - text: \"Must have\"",
      "    answer: thinks",
      "  - text: \"So red cap\"",
      "    answer: thinks",
      "    traps: { saw: F1-T1 }",
      "hints:",
      "  - \"Hint 1\"",
      "  - \"Hint 2\"",
      ":::",
      "@on trap F1-T1",
      "@clue K2",
      "@on correct",
      "@clue K1",
      "@end",
      "## Prove {beat: prove}",
      "::: accuse owner",
      "question: Who?",
      ":::",
      "## Name {beat: name}",
      "@card F1",
      "## Carry {beat: carry}",
      "@carry \"Check\"",
    ].join("\n");

    const res = compileCasefile({ source: src, file: "trap-leak.case.md", registries: mockRegistries });
    expect(res.ok).toBe(false);
    expect(res.diagnostics.some((d) => d.code === "CC-06")).toBe(true);
  });

  it("rejects attribute/symbol typos in world.shown, clue.reveals, clue.logic, duplicate @on, invalid @set, and trap typos on accuse", () => {
    const src = [
      "---",
      "id: T-REFS",
      "title: Ref Checks",
      "casebook: CB1",
      "order: 1",
      "rank: R1",
      "setting: airport",
      "units: [F1]",
      "assesses: [F1.R1.a]",
      "minutes: 10",
      "cast: [watson]",
      "world:",
      "  people:",
      "    ali: { cap: red }",
      "    mei: { cap: none }",
      "  shown: [people.capp]",
      "  unknown:",
      "    owner: { one_of: people }",
      "  truth:",
      "    owner: mei",
      "clues:",
      "  K1: { text: 'Bad logic', source: saw, logic: \"ownr.cap = 'none'\", reveals: [people.fligt] }",
      "---",
      "## Hook {beat: hook}",
      "@set x = invalid()",
      "## Model {beat: model}",
      "@demo stmt item 1",
      "## Try {beat: try}",
      "::: interact classify stmt",
      "pattern: F1-P1",
      "assesses: [F1.R1.a]",
      "items:",
      "  - text: \"Must have\"",
      "    answer: thinks",
      "  - text: \"Saw red\"",
      "    answer: saw",
      ":::",
      "@on correct",
      "WATSON: First",
      "@on correct",
      "WATSON: Duplicate",
      "@end",
      "## Prove {beat: prove}",
      "::: accuse owner",
      "question: Who?",
      ":::",
      "@on trap FAKE-T99",
      "WATSON: Bad trap",
      "@end",
      "## Name {beat: name}",
      "@card F1",
      "## Carry {beat: carry}",
      "@carry \"Check\"",
    ].join("\n");

    const parsed = parseCasefile(src, "refs.case.md");
    const res = linkCasefile(parsed.ast, mockRegistries);
    expect(res.diagnostics.some((d) => d.message.includes("people.capp"))).toBe(true);
    expect(res.diagnostics.some((d) => d.message.includes("people.fligt"))).toBe(true);
    expect(res.diagnostics.some((d) => d.message.includes("logic reference error"))).toBe(true);
    expect(res.diagnostics.some((d) => d.message.includes("Invalid '@set'"))).toBe(true);
    expect(res.diagnostics.some((d) => d.message.includes("Duplicate '@on correct'"))).toBe(true);
    expect(res.diagnostics.some((d) => d.message.includes("FAKE-T99"))).toBe(true);
  });

  it("enforces CC-05 wrong-option trap tags across venn, grid, timeline, meter, choose, and probe, plus TA-02 hints", () => {
    const missingHints = makeCase(`
## Hook {beat: hook}
WATSON: Watch.
## Model {beat: model}
WATSON: Model.
## Try {beat: try}
::: interact classify stmt
pattern: F1-P1
assesses: [F1.R1.a]
items:
  - text: "I saw it."
    answer: saw
hints:
  - "Only one hint."
:::
@on correct
@clue K1
@end
## Prove {beat: prove}
::: accuse owner
question: Who?
:::
## Name {beat: name}
@card F1
## Carry {beat: carry}
@carry "Check"
`);
    const hintRes = compileCasefile({ source: missingHints, file: "one-hint.case.md", registries: mockRegistries });
    expect(hintRes.ok).toBe(false);
    expect(hintRes.diagnostics.some((d) => d.code === "CC-02" && d.message.includes("TA-02"))).toBe(true);

    const missingTrapSrc = makeCase(`
## Hook {beat: hook}
WATSON: Watch.
## Model {beat: model}
WATSON: Model.
## Try {beat: try}
::: interact venn v_bad
assesses: [F2.R1.a]
circles:
  - { id: a, label: Group A }
  - { id: b, label: Group B }
items:
  - text: "Only A"
    answer: a
    traps: { b: F2-T1 }
hints:
  - "Hint 1."
  - "Hint 2."
:::
::: interact grid g_bad
assesses: [D6.R1.a]
rows:
  - { id: ali, label: Ali }
  - { id: mei, label: Mei }
cols:
  - { id: x, label: X }
  - { id: y, label: Y }
solution:
  ali: x
  mei: y
traps:
  "ali:y": D6-T1
hints:
  - "Hint 1."
  - "Hint 2."
:::
::: interact timeline t_bad
assesses: [D3.R1.a]
slots: ["1", "2"]
events:
  - { id: e1, text: "First", position: 0 }
  - { id: e2, text: "Second", position: 1 }
hints:
  - "Hint 1."
  - "Hint 2."
:::
::: interact meter m_bad
assesses: [I3.R1.a]
stops:
  - { id: lo, label: Low, value: 0 }
  - { id: mid, label: Mid, value: 50 }
  - { id: hi, label: High, value: 100 }
items:
  - text: "Likely"
    answer: hi
hints:
  - "Hint 1."
  - "Hint 2."
:::
::: interact choose c_bad
assesses: [E1.R1.a]
options:
  - { id: o1, text: "A" }
  - { id: o2, text: "B" }
answer: o1
validSupportClues: [K1]
hints:
  - "Hint 1."
  - "Hint 2."
:::
::: interact probe p_bad
assesses: [I1.R1.a]
targetFactor: f
factors:
  - id: f
    label: F
    options: [{ id: a, label: A }, { id: b, label: B }]
  - id: g
    label: G
    options: [{ id: x, label: X }, { id: y, label: Y }]
baseline: { f: a, g: x }
baselineResult: "Base"
outcomes: [{ when: { f: b, g: x }, result: "Changed" }]
defaultResult: "Unclear"
conclusions: [{ id: c1, text: "C1" }, { id: c2, text: "C2" }]
answer: c1
unfairTestTrap: I1-T1
hints:
  - "Hint 1."
  - "Hint 2."
:::
@on correct
@clue K1
@end
## Prove {beat: prove}
::: accuse owner
question: Who?
:::
## Name {beat: name}
@card F1
## Carry {beat: carry}
@carry "Check"
`);
    const parsedTrap = parseCasefile(missingTrapSrc, "missing-traps.case.md");
    const trapRes = linkCasefile(parsedTrap.ast, mockRegistries);
    const cc05Msgs = trapRes.diagnostics.filter((d) => d.code === "CC-05").map((d) => d.message);
    expect(cc05Msgs.some((m) => m.includes("venn@1 'v_bad'"))).toBe(true);
    expect(cc05Msgs.some((m) => m.includes("grid@1 'g_bad'"))).toBe(true);
    expect(cc05Msgs.some((m) => m.includes("timeline@1 't_bad'"))).toBe(true);
    expect(cc05Msgs.some((m) => m.includes("meter@1 'm_bad'"))).toBe(true);
    expect(cc05Msgs.some((m) => m.includes("choose@1 'c_bad'"))).toBe(true);
    expect(cc05Msgs.some((m) => m.includes("probe@1 'p_bad'"))).toBe(true);

    // link@1 with partial traps but no wrongEdgeTrap must fail CC-05
    const badLinkSrc = makeCase(`
## Hook {beat: hook}
@scene gate7-morning
@enter WATSON left
WATSON: Link test.
## Model {beat: model}
@demo lk item 1
## Try {beat: try}
::: interact link lk
assesses: [F1.R1.a]
nodes:
  - { id: a1, label: "A1", group: left }
  - { id: a2, label: "A2", group: left }
  - { id: b1, label: "B1", group: right }
  - { id: b2, label: "B2", group: right }
solution:
  - { from: a1, to: b1 }
  - { from: a2, to: b2 }
traps:
  "a1->b2": F1-T1
hints:
  - "Hint 1."
  - "Hint 2."
:::
@on correct
@clue K1
@end
## Prove {beat: prove}
::: accuse owner
question: Who?
:::
## Name {beat: name}
@card F1
## Carry {beat: carry}
@carry "Check"
`);
    const parsedBadLink = parseCasefile(badLinkSrc, "bad-link.case.md");
    const badLinkRes = linkCasefile(parsedBadLink.ast, mockRegistries);
    expect(
      badLinkRes.diagnostics.some((d) => d.code === "CC-05" && d.message.includes("link@1 'lk'"))
    ).toBe(true);

    // @demo on choose@1 and suppose@1 works as non-locking walkthrough
    const nonLockingDemoSrc = makeCase(`
## Hook {beat: hook}
@scene gate7-morning
@enter WATSON left
WATSON: Test choose demo.
## Model {beat: model}
@demo ch item 2
## Try {beat: try}
@clue K1
::: interact choose ch
assesses: [F1.R1.a]
options:
  - { id: o1, text: "True rule" }
  - { id: o2, text: "False rule" }
answer: o1
validSupportClues: [K1]
traps: { o2: F1-T1 }
wrongClueTrap: F1-T2
hints:
  - "Hint 1."
  - "Hint 2."
:::
@on correct
WATSON: Good.
@end
## Prove {beat: prove}
::: accuse owner
question: Who?
:::
## Name {beat: name}
@card F1
## Carry {beat: carry}
@carry "Check"
`);
    const demoParsed = parseCasefile(nonLockingDemoSrc, "demo-choose.case.md");
    const demoLinked = linkCasefile(demoParsed.ast, mockRegistries);
    expect(demoLinked.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const chInt = demoLinked.linked?.interactions.get("ch");
    expect(chInt?.demoItemIndices).toEqual([]);
  });
});
