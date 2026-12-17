import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import {
  CastRegistrySchema,
  CurriculumRegistrySchema,
  SettingsRegistrySchema,
} from "@dc/core";
import { compileCasefile } from "./compile.js";
import type { Registries } from "./passes/linker.js";

const REPO_ROOT = path.resolve(__dirname, "../../..");

describe("Concurrent casec compilation isolation", () => {
  it("produces identical outputs when compiling 20 cases concurrently without shared-state races", async () => {
    const regDir = path.join(REPO_ROOT, "content/registries");
    const registries: Registries = {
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
    const caseSource = fs.readFileSync(
      path.join(REPO_ROOT, "content/casebooks/cb1-airport/cb1-01-lost-boarding-pass.case.md"),
      "utf8"
    );

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        Promise.resolve().then(() =>
          compileCasefile({
            source: caseSource,
            file: "cb1-01-lost-boarding-pass.case.md",
            registries,
          })
        ).then((res) => ({ idx: i, res }))
      )
    );

    const baseline = results[0]?.res.json;
    expect(baseline).toBeTruthy();
    for (const { res } of results) {
      expect(res.ok).toBe(true);
      expect(res.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
      expect(res.json).toBe(baseline);
    }
  });
});
