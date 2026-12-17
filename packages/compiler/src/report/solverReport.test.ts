import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import { CastRegistrySchema, CurriculumRegistrySchema, SettingsRegistrySchema } from "@dc/core";
import { compileCasefile } from "../compile.js";
import type { Registries } from "../passes/linker.js";
import { formatSolverReport } from "./solverReport.js";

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

describe("Plain-language solver report (CC-14)", () => {
  it("formats Case 1 truth, proof sets, components, and diagnostics cleanly", () => {
    const registries = loadRegistries();
    const casePath = path.join(REPO_ROOT, "content/casebooks/cb1-airport/cb1-01-lost-boarding-pass.case.md");
    const source = fs.readFileSync(casePath, "utf8");
    const res = compileCasefile({ source, file: "cb1-01-lost-boarding-pass.case.md", registries });
    expect(res.ok).toBe(true);

    const report = formatSolverReport(res.program!, res.diagnostics);
    expect(report).toContain("# Solver Report: The Lost Boarding Pass (CB1-01)");
    expect(report).toContain("**owner** -> Truth: `mei`");
    expect(report).toContain("{K1 + K2}");
    expect(report).toContain("classify@1");
  });
});
