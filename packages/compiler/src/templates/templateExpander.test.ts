import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import { CastRegistrySchema, CurriculumRegistrySchema, SettingsRegistrySchema } from "@dc/core";
import type { Registries } from "../passes/linker.js";
import { expandSideCaseTemplate } from "./templateExpander.js";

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

describe("Side-case template expander (CC-16, AU-06)", () => {
  const registries = loadRegistries();

  it("expands parameterized instances and compiles + verifies each variant", () => {
    const yaml = `
schemaVersion: 1
id: tpl-boarding-swap
template: |
  ---
  id: {{id}}
  version: 0.1.0
  title: "{{title}}"
  casebook: CB1
  order: {{order}}
  rank: R1
  setting: airport
  units: [F1]
  assesses: [F1.R1.a]
  minutes: 8
  cast: [watson, ali, mei]
  world:
    people:
      ali: { gate: B2 }
      mei: { gate: {{meiGate}} }
    shown: []
    unknown:
      culprit: { one_of: people }
    truth:
      culprit: {{culprit}}
  clues:
    K1:
      text: "Found at gate {{targetGate}}."
      source: saw
      by: watson
      logic: "culprit.gate = '{{targetGate}}'"
    K2:
      text: "Gate roster."
      source: document
      reveals: [people.gate]
  ---
  ## Gate {beat: hook}
  @scene gate7-morning
  @clue K1
  @clue K2
  WATSON: Let's check what we saw.

  ## Model {beat: model}
  WATSON: Follow the words.

  ## Try {beat: try}
  ::: interact classify c1
  assesses: [F1.R1.a]
  bins:
    - { id: saw, label: Saw it }
    - { id: thinks, label: Thinks it }
  items:
    - text: "Found at gate {{targetGate}}."
      answer: saw
      traps: { thinks: F1-T2 }
  hints:
    - "Ask whether someone saw it directly."
    - "Saw it fits direct gate sightings."
  :::

  ## Prove {beat: prove}
  ::: accuse culprit
  question: Who belongs at that gate?
  :::

  ## Name {beat: name}
  @card F1

  ## Carry {beat: carry}
  @carry "Check gate signs carefully."
instances:
  - id: SIDE-F1-TOKYO
    params:
      title: Side Case Gate A1
      order: 10
      meiGate: A1
      targetGate: A1
      culprit: mei
  - id: SIDE-F1-B2
    params:
      title: Side Case Gate B2
      order: 11
      meiGate: C3
      targetGate: B2
      culprit: ali
`;

    const res = expandSideCaseTemplate(yaml, registries);
    expect(res.ok).toBe(true);
    expect(res.instances).toHaveLength(2);
    expect(res.instances[0]?.result.program?.proofs["culprit"]?.answer).toBe("mei");
    expect(res.instances[1]?.result.program?.proofs["culprit"]?.answer).toBe("ali");
  });

  it("rejects unresolved template parameters with CC-16 errors", () => {
    const badYaml = `
schemaVersion: 1
id: tpl-bad
template: |
  id: {{id}}
  title: {{missingTitle}}
instances:
  - id: SIDE-BAD
    params: {}
`;
    const res = expandSideCaseTemplate(badYaml, registries);
    expect(res.ok).toBe(false);
    expect(res.diagnostics.some((d) => d.code === "CC-16" && d.message.includes("missingTitle"))).toBe(true);
  });

  it("rejects path-traversal ids and params overriding reserved instance id", () => {
    const evilIdYaml = `
schemaVersion: 1
id: tpl-sec
template: |
  id: {{id}}
instances:
  - id: ../../evil
    params: {}
`;
    const evilRes = expandSideCaseTemplate(evilIdYaml, registries);
    expect(evilRes.ok).toBe(false);
    expect(evilRes.diagnostics.some((d) => d.code === "CC-16")).toBe(true);

    const paramIdYaml = `
schemaVersion: 1
id: tpl-sec-2
template: |
  id: {{id}}
instances:
  - id: SIDE-OK
    params:
      id: OTHER
`;
    const paramRes = expandSideCaseTemplate(paramIdYaml, registries);
    expect(paramRes.ok).toBe(false);
    expect(paramRes.diagnostics.some((d) => d.code === "CC-16")).toBe(true);
  });

  it("expands and verifies every production side-case template under content/templates/", () => {
    const tplDir = path.join(REPO_ROOT, "content/templates");
    const files = fs.readdirSync(tplDir).filter((f) => f.endsWith(".template.yaml")).sort();
    expect(files.length).toBeGreaterThanOrEqual(2);
    for (const f of files) {
      const yaml = fs.readFileSync(path.join(tplDir, f), "utf8");
      const res = expandSideCaseTemplate(yaml, registries, f);
      expect(res.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
      expect(res.ok).toBe(true);
      expect(res.instances.length).toBeGreaterThanOrEqual(2);
    }
  });
});
