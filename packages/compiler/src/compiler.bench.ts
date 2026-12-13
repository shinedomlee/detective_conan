import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { bench, describe } from "vitest";
import {
  CastRegistrySchema,
  CurriculumRegistrySchema,
  SettingsRegistrySchema,
  type CompiledWorld,
} from "@dc/core";
import { compileCasefile } from "./compile.js";
import type { Registries } from "./passes/linker.js";
import { EpistemicBacktrackingSolver } from "./solver/epistemicSolver.js";

const REPO_ROOT = path.resolve(__dirname, "../../..");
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
const case1Source = fs.readFileSync(
  path.join(REPO_ROOT, "content/casebooks/cb1-airport/cb1-01-lost-boarding-pass.case.md"),
  "utf8"
);

const syntheticWorld: CompiledWorld = {
  collections: {
    people: {
      p1: { cap: "red", flight: "Osaka", bag: "duffel", gate: "G1" },
      p2: { cap: "blue", flight: "Tokyo", bag: "roller", gate: "G7" },
      p3: { cap: "none", flight: "Tokyo", bag: "backpack", gate: "G7" },
      p4: { cap: "green", flight: "Bangkok", bag: "roller", gate: "G3" },
      p5: { cap: "red", flight: "Seoul", bag: "tote", gate: "G2" },
      p6: { cap: "none", flight: "Paris", bag: "duffel", gate: "G9" },
    },
  },
  shown: ["people.cap"],
  unknowns: { owner: { one_of: "people" } },
  truth: { owner: "p3" },
  clues: {
    K1: { id: "K1", textKey: "s.1", source: "saw", logic: "owner.flight = 'Tokyo'", truthful: true },
    K2: { id: "K2", textKey: "s.2", source: "document", reveals: ["people.flight"], truthful: true },
    K3: { id: "K3", textKey: "s.3", source: "saw", logic: "owner.bag = 'backpack'", truthful: true },
    K4: { id: "K4", textKey: "s.4", source: "document", reveals: ["people.bag"], truthful: true },
    K5: { id: "K5", textKey: "s.5", source: "heard", logic: "owner.gate = 'G7'", truthful: true },
    K6: { id: "K6", textKey: "s.6", source: "document", reveals: ["people.gate"], truthful: true },
    K7: { id: "K7", textKey: "s.7", source: "saw", logic: "owner.cap != 'blue'", truthful: true },
    K8: { id: "K8", textKey: "s.8", source: "saw", logic: "owner.cap != 'red'", truthful: true },
    K9: { id: "K9", textKey: "s.9", source: "heard", logic: "owner.flight != 'Osaka'", truthful: true },
    K10: { id: "K10", textKey: "s.10", source: "object", logic: "owner.gate != 'G1'", truthful: true },
    K11: { id: "K11", textKey: "s.11", source: "object", logic: "owner.bag != 'duffel'", truthful: true },
    K12: { id: "K12", textKey: "s.12", source: "saw", logic: "owner.cap = 'none'", truthful: true },
  },
};

const solver = new EpistemicBacktrackingSolver();

describe("Compiler & Epistemic Solver Benchmarks", () => {
  bench("compile Case 1 end-to-end", () => {
    const res = compileCasefile({
      source: case1Source,
      file: "cb1-01-lost-boarding-pass.case.md",
      registries,
    });
    if (!res.ok) throw new Error("Case 1 compile failed");
  });

  bench("epistemic solve on 6-entity / 12-clue synthetic case", () => {
    const out = solver.solve({
      file: "synthetic.case.md",
      world: syntheticWorld,
      accusations: [
        {
          unknown: "owner",
          line: 1,
          revealedCluesBefore: ["K1", "K2", "K3", "K4", "K5", "K6", "K7", "K8", "K9", "K10", "K11", "K12"],
        },
      ],
    });
    if (out.diagnostics.length > 0) throw new Error("Synthetic solve failed");
  });
});
