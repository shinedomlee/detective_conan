import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import { CurriculumRegistrySchema } from "@dc/core";

const REPO_ROOT = path.resolve(__dirname, "../../..");

function assertPillarSync(
  guideFile: string,
  unitPrefix: "F" | "D" | "E" | "I" | "C",
  unitIds: string[],
  registry: ReturnType<typeof CurriculumRegistrySchema.parse>
): void {
  const guideText = fs.readFileSync(path.join(REPO_ROOT, "content/guides", guideFile), "utf8");
  const guideObjectives = new Set<string>();
  const guideTraps = new Set<string>();
  const guidePatterns = new Set<string>();

  const objRe = new RegExp(`\\b(${unitPrefix}\\d+\\.R[1-4]\\.[a-z])\\b`, "g");
  const trapRe = new RegExp(`\\b(${unitPrefix}\\d+-T\\d+)\\b`, "g");
  const patRe = new RegExp(`\\b(${unitPrefix}\\d+-P\\d+)\\b`, "g");

  for (const line of guideText.split(/\r?\n/)) {
    if (!line.trim().startsWith("|")) continue;
    for (const m of line.matchAll(objRe)) {
      if (m[1]) guideObjectives.add(m[1]);
    }
    for (const m of line.matchAll(trapRe)) {
      if (m[1]) guideTraps.add(m[1]);
    }
    for (const m of line.matchAll(patRe)) {
      if (m[1]) guidePatterns.add(m[1]);
    }
  }

  const regObjectives = new Set<string>();
  const regTraps = new Set<string>();
  const regPatterns = new Set<string>();

  for (const unitId of unitIds) {
    const unit = registry.units[unitId];
    expect(unit).toBeDefined();
    for (const k of Object.keys(unit!.objectives)) regObjectives.add(k);
    for (const k of Object.keys(unit!.traps)) regTraps.add(k);
    for (const k of Object.keys(unit!.patterns)) regPatterns.add(k);
  }

  expect([...regObjectives].sort()).toEqual([...guideObjectives].sort());
  expect([...regTraps].sort()).toEqual([...guideTraps].sort());
  expect([...regPatterns].sort()).toEqual([...guidePatterns].sort());
}

describe("Pillar guides <-> curriculum.yaml ID sync", () => {
  it("matches every F1-F4, D1-D6, E1-E5, I1-I5, and C1-C5 objective, trap, and pattern ID cleanly", () => {
    const registryRaw = parseYaml(
      fs.readFileSync(path.join(REPO_ROOT, "content/registries/curriculum.yaml"), "utf8")
    );
    const registry = CurriculumRegistrySchema.parse(registryRaw);

    assertPillarSync("Pillar1_Foundation.md", "F", ["F1", "F2", "F3", "F4"], registry);
    assertPillarSync("Pillar2_Deduction.md", "D", ["D1", "D2", "D3", "D4", "D5", "D6", "D7"], registry);
    assertPillarSync("Pillar3_Explanation.md", "E", ["E1", "E2", "E3", "E4", "E5"], registry);
    assertPillarSync("Pillar4_Induction.md", "I", ["I1", "I2", "I3", "I4", "I5", "I6"], registry);
    assertPillarSync("Pillar5_CriticalThinking.md", "C", ["C1", "C2", "C3", "C4", "C5"], registry);
  });
});
