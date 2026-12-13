import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import { CurriculumRegistrySchema } from "@dc/core";

const REPO_ROOT = path.resolve(__dirname, "../../..");

describe("Pillar1_Foundation.md <-> curriculum.yaml ID sync", () => {
  it("matches every F1-F4 objective, trap, and pattern ID exactly", () => {
    const guideText = fs.readFileSync(
      path.join(REPO_ROOT, "content/guides/Pillar1_Foundation.md"),
      "utf8"
    );
    const registryRaw = parseYaml(
      fs.readFileSync(path.join(REPO_ROOT, "content/registries/curriculum.yaml"), "utf8")
    );
    const registry = CurriculumRegistrySchema.parse(registryRaw);

    const guideObjectives = new Set<string>();
    const guideTraps = new Set<string>();
    const guidePatterns = new Set<string>();

    for (const line of guideText.split(/\r?\n/)) {
      if (!line.trim().startsWith("|")) continue;
      for (const m of line.matchAll(/\b(F[1-4]\.R[1-4]\.[a-z])\b/g)) {
        if (m[1]) guideObjectives.add(m[1]);
      }
      for (const m of line.matchAll(/\b(F[1-4]-T\d+)\b/g)) {
        if (m[1]) guideTraps.add(m[1]);
      }
      for (const m of line.matchAll(/\b(F[1-4]-P\d+)\b/g)) {
        if (m[1]) guidePatterns.add(m[1]);
      }
    }

    const regObjectives = new Set<string>();
    const regTraps = new Set<string>();
    const regPatterns = new Set<string>();

    for (const unitId of ["F1", "F2", "F3", "F4"]) {
      const unit = registry.units[unitId];
      expect(unit).toBeDefined();
      for (const k of Object.keys(unit!.objectives)) regObjectives.add(k);
      for (const k of Object.keys(unit!.traps)) regTraps.add(k);
      for (const k of Object.keys(unit!.patterns)) regPatterns.add(k);
    }

    expect([...regObjectives].sort()).toEqual([...guideObjectives].sort());
    expect([...regTraps].sort()).toEqual([...guideTraps].sort());
    expect([...regPatterns].sort()).toEqual([...guidePatterns].sort());
  });
});
