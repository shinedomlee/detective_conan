import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import {
  CastRegistrySchema,
  CurriculumRegistrySchema,
  SettingsRegistrySchema,
  type CaseProgramV1,
} from "@dc/core";
import { compileCasefile } from "./compile.js";
import type { Registries } from "./passes/linker.js";
import { expandSideCaseTemplate } from "./templates/templateExpander.js";

const REPO_ROOT = path.resolve(__dirname, "../../..");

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

describe("Curriculum mastery feasibility & Before/After check validity", () => {
  const registries = loadRegistries();

  it("ensures every opensAt: R1 unit has >= 3 distinct non-check cases across >= 2 settings with prove steps and zero CC-12 warnings", () => {
    const compiledNonCheck: CaseProgramV1[] = [];
    const warnings: string[] = [];

    for (const dirName of ["cb1-airport", "cb2-school", "cb3-kitchen"]) {
      const dirPath = path.join(REPO_ROOT, "content/casebooks", dirName);
      for (const file of fs.readdirSync(dirPath).filter((f) => f.endsWith(".case.md")).sort()) {
        const res = compileCasefile({
          source: fs.readFileSync(path.join(dirPath, file), "utf8"),
          file,
          registries,
        });
        expect(res.ok, `${file} should compile`).toBe(true);
        for (const d of res.diagnostics) {
          if (d.code === "CC-12") warnings.push(`${d.file}: ${d.message}`);
        }
        compiledNonCheck.push(res.program!);
      }
    }

    const templatesDir = path.join(REPO_ROOT, "content/templates");
    for (const file of fs.readdirSync(templatesDir).filter((f) => f.endsWith(".template.yaml")).sort()) {
      const exp = expandSideCaseTemplate(
        fs.readFileSync(path.join(templatesDir, file), "utf8"),
        registries,
        file
      );
      expect(exp.ok, `${file} should expand cleanly`).toBe(true);
      for (const d of exp.diagnostics) {
        if (d.code === "CC-12") warnings.push(`${d.file}: ${d.message}`);
      }
      for (const inst of exp.instances) {
        compiledNonCheck.push(inst.result.program!);
      }
    }

    expect(warnings).toEqual([]);

    const r1Units = Object.entries(registries.curriculum.units)
      .filter(([, unit]) => unit.opensAt === "R1")
      .map(([unitId]) => unitId);
    expect(r1Units).toHaveLength(25);

    for (const unitId of r1Units) {
      const coveringCases = compiledNonCheck.filter((prog) => {
        const hasPracticeStep = prog.program.some(
          (ins) =>
            ins.op === "interact" &&
            ins.assesses.some((objId) => objId.startsWith(`${unitId}.`))
        );
        const hasAccuse = prog.program.some((ins) => ins.op === "accuse");
        return hasPracticeStep && hasAccuse;
      });
      const distinctIds = new Set(coveringCases.map((p) => p.header.id));
      const distinctSettings = new Set(coveringCases.map((p) => p.header.setting));
      expect(
        distinctIds.size,
        `Unit ${unitId} should appear in >= 3 distinct cases with accuse`
      ).toBeGreaterThanOrEqual(3);
      expect(
        distinctSettings.size,
        `Unit ${unitId} should span >= 2 distinct settings`
      ).toBeGreaterThanOrEqual(2);
    }
  });

  it("ensures CHECK-R1-PRE and CHECK-R1-POST test >= 2 items per unit including R2 untaught controls with zero CC-12 warnings", () => {
    const pre = compileCasefile({
      source: fs.readFileSync(path.join(REPO_ROOT, "content/casebooks/check-r1/check-r1-pre.case.md"), "utf8"),
      file: "check-r1-pre.case.md",
      registries,
    });
    const post = compileCasefile({
      source: fs.readFileSync(path.join(REPO_ROOT, "content/casebooks/check-r1/check-r1-post.case.md"), "utf8"),
      file: "check-r1-post.case.md",
      registries,
    });
    expect(pre.ok).toBe(true);
    expect(post.ok).toBe(true);
    expect(pre.diagnostics.filter((d) => d.code === "CC-12")).toEqual([]);
    expect(post.diagnostics.filter((d) => d.code === "CC-12")).toEqual([]);

    for (const [label, prog] of [
      ["PRE", pre.program!],
      ["POST", post.program!],
    ] as const) {
      const counts = new Map<string, number>();
      for (const ins of prog.program) {
        if (ins.op !== "interact") continue;
        for (const objId of ins.assesses) {
          const u = objId.split(".")[0];
          if (u) counts.set(u, (counts.get(u) ?? 0) + 1);
        }
      }
      const untaughtR2 = [...counts.keys()].filter(
        (u) => registries.curriculum.units[u]?.opensAt !== "R1"
      );
      expect(untaughtR2.length, `${label} should include >= 2 untaught R2 control units`).toBeGreaterThanOrEqual(2);
      for (const [u, cnt] of counts) {
        expect(cnt, `${label} unit ${u} should have >= 2 questions`).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
