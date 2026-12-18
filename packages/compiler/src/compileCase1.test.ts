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

function loadRepoRegistries(): Registries {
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

describe("Case 1 (cb1-01-lost-boarding-pass.case.md) end-to-end compilation", () => {
  const casePath = path.join(
    REPO_ROOT,
    "content/casebooks/cb1-airport/cb1-01-lost-boarding-pass.case.md"
  );
  const source = fs.readFileSync(casePath, "utf8");
  const registries = loadRepoRegistries();

  it("compiles Case 1 cleanly with proof set [[K1, K2]] and item 2 locked by @demo", () => {
    // Warm up JIT/Zod once before asserting steady-state < 50 ms budget
    compileCasefile({ source, file: "cb1-01-lost-boarding-pass.case.md", registries });
    const start = performance.now();
    const res = compileCasefile({
      source,
      file: "cb1-01-lost-boarding-pass.case.md",
      registries,
    });
    const elapsedMs = performance.now() - start;

    expect(res.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    expect(res.ok).toBe(true);
    expect(res.program).not.toBeNull();
    expect(elapsedMs).toBeLessThan(50);

    const prog = res.program!;
    expect(prog.header.id).toBe("CB1-01");
    expect(prog.proofs["owner"]).toEqual({
      answer: "mei",
      sets: [["K1", "K2"]],
    });

    const demoStep = prog.program.find(
      (ins) => ins.op === "interact" && ins.mode === "demo"
    );
    expect(demoStep).toBeDefined();
    if (demoStep?.op === "interact") {
      expect(demoStep.demoItemIndex).toBe(1);
    }

    const playClassify = prog.program.find(
      (ins) => ins.op === "interact" && ins.mode === "play" && ins.id === "bumble-statement"
    );
    expect(playClassify).toBeDefined();
    if (playClassify?.op === "interact") {
      const items = playClassify.config["items"] as Array<{
        textKey: string;
        answer: string;
        locked?: boolean;
        traps?: Record<string, string>;
      }>;
      expect(items).toHaveLength(6);
      expect(items[1]?.locked).toBe(true);
      // Item 6 ("So it belongs to the boy in the red cap.") tests F1-T1 cleanly
      expect(items[5]?.traps?.["saw"]).toBe("F1-T1");
      expect(items[5]?.traps?.["heard"]).toBe("F1-T1");
      // Item 3 & 5 test F1-T3 and F1-T2 fallback
      expect(items[2]?.traps?.["saw"]).toBe("F1-T3");
      expect(items[2]?.traps?.["thinks"]).toBe("F1-T2");

      // String table keys resolve cleanly (CC-13)
      for (const item of items) {
        expect(prog.strings[item.textKey]).toBeTruthy();
      }
      expect(playClassify.outcomes["trap:F1-T1"]).toBeDefined();
      expect(playClassify.outcomes["trap:F1-T2"]).toBeDefined();
      expect(playClassify.outcomes["trap:F1-T3"]).toBeDefined();
    }
  });

  it("produces byte-for-byte identical JSON across repeated compilations (CC-17)", () => {
    const r1 = compileCasefile({ source, file: "cb1-01.case.md", registries });
    const r2 = compileCasefile({ source, file: "cb1-01.case.md", registries });
    expect(r1.ok && r2.ok).toBe(true);
    expect(r1.json).toBe(r2.json);
  });

  it("emits unique non-colliding labels for multiple accuse blocks and branchless interactions", () => {
    const multiAccuseSrc = [
      "---",
      "id: MULTI-01",
      "title: Multi Accuse",
      "casebook: CB1",
      "order: 1",
      "rank: R1",
      "setting: airport",
      "units: [F1, D1]",
      "assesses: [F1.R1.a, D1.R1.a]",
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
      "  K1: { text: 'Tokyo', source: saw, logic: \"owner.flight = 'Tokyo'\" }",
      "  K2: { text: 'Cards', source: document, reveals: [people.flight] }",
      "---",
      "## Hook {beat: hook}",
      "WATSON: Hook",
      "## Model {beat: model}",
      "@demo stmt item 1",
      "## Try {beat: try}",
      "::: interact classify stmt",
      "pattern: F1-P1",
      "assesses: [F1.R1.a]",
      "items:",
      "  - text: \"Must have\"",
      "    answer: thinks",
      "  - text: \"Saw\"",
      "    answer: saw",
      "hints:",
      "  - \"Ask whether it was seen or guessed.\"",
      "  - \"'Must have' means thinks.\"",
      ":::",
      "## Prove {beat: prove}",
      "@clue K1",
      "::: accuse owner",
      "question: Mid-case check?",
      "allowCantTell: true",
      "cantTellExpected: true",
      ":::",
      "@clue K2",
      "::: interact eliminate passengers",
      "assesses: [D1.R1.a]",
      "cards: people",
      "hints:",
      "  - \"Check Clue K1 first.\"",
      "  - \"Eliminate anyone not flying to Tokyo.\"",
      ":::",
      "::: accuse owner",
      "question: Final answer?",
      ":::",
      "## Name {beat: name}",
      "@card F1",
      "## Carry {beat: carry}",
      "@carry \"Check\"",
    ].join("\n");

    const res = compileCasefile({ source: multiAccuseSrc, file: "multi.case.md", registries });
    expect(res.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    expect(res.ok).toBe(true);
    const prog = res.program!;
    expect(prog.labels["__retry_accuse_owner"]).toBeDefined();
    expect(prog.labels["__after_accuse_owner"]).toBeDefined();
    expect(prog.labels["__retry_accuse_owner_2"]).toBeDefined();
    expect(prog.labels["__after_accuse_owner_2"]).toBeDefined();

    const elim = prog.program.find((i) => i.op === "interact" && i.id === "passengers");
    expect(elim?.op).toBe("interact");
    if (elim?.op === "interact") {
      expect(elim.outcomes["correct"]).toBe("__after_passengers");
      expect(elim.outcomes["else"]).toBe("__retry_passengers");
      expect(prog.labels["__after_passengers"]).toBeDefined();
    }
  });
});
