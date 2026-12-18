import fs from "node:fs";
import path from "node:path";
import { CaseProgramV1Schema, type CaseProgramV1 } from "@dc/core";

const REPO_ROOT = path.resolve(__dirname, "../../../..");
const cachedPackPrograms = new Map<string, Map<string, CaseProgramV1>>();

async function loadCompilerModule() {
  const compilerSrc = path.join(REPO_ROOT, "packages/compiler/src/index.ts");
  return (await import(compilerSrc)) as {
    compileCasefile: (input: {
      source: string;
      file: string;
      registries: unknown;
    }) => { ok: boolean; program: CaseProgramV1 | null };
    expandSideCaseTemplate: (
      yaml: string,
      registries: unknown,
      fileName?: string
    ) => { ok: boolean; instances: Array<{ id: string; result: { program: CaseProgramV1 | null } }> };
  };
}

/**
 * Loads compiled pack programs from `dist/packs/<dirName>` if built, or compiles them
 * directly from `content/` on a fresh clone so unit tests never require `dist/packs` upfront.
 */
export async function loadPackPrograms(dirName: string): Promise<Map<string, CaseProgramV1>> {
  const existing = cachedPackPrograms.get(dirName);
  if (existing) return existing;

  const packDir = path.join(REPO_ROOT, "dist/packs", dirName);
  const map = new Map<string, CaseProgramV1>();

  if (fs.existsSync(packDir)) {
    const files = fs.readdirSync(packDir).filter((f) => f.endsWith(".case.json")).sort();
    for (const file of files) {
      const prog = CaseProgramV1Schema.parse(JSON.parse(fs.readFileSync(path.join(packDir, file), "utf8")));
      map.set(file, prog);
    }
    if (map.size > 0) {
      cachedPackPrograms.set(dirName, map);
      return map;
    }
  }

  // Fresh-clone fallback: compile directly from content/ via @dc/compiler
  const yamlPath = path.join(REPO_ROOT, "packages/compiler/node_modules/yaml");
  const { parse: parseYaml } = (await import(yamlPath)) as { parse: (src: string) => unknown };
  const core = await import("@dc/core");
  const regDir = path.join(REPO_ROOT, "content/registries");
  const registries = {
    curriculum: core.CurriculumRegistrySchema.parse(
      parseYaml(fs.readFileSync(path.join(regDir, "curriculum.yaml"), "utf8"))
    ),
    cast: core.CastRegistrySchema.parse(
      parseYaml(fs.readFileSync(path.join(regDir, "cast.yaml"), "utf8"))
    ),
    settings: core.SettingsRegistrySchema.parse(
      parseYaml(fs.readFileSync(path.join(regDir, "settings.yaml"), "utf8"))
    ),
  };
  const compiler = await loadCompilerModule();

  if (dirName === "side-r1") {
    const tplDir = path.join(REPO_ROOT, "content/templates");
    for (const file of fs.readdirSync(tplDir).filter((f) => f.endsWith(".template.yaml")).sort()) {
      const exp = compiler.expandSideCaseTemplate(
        fs.readFileSync(path.join(tplDir, file), "utf8"),
        registries,
        file
      );
      if (!exp.ok) throw new Error(`Fresh-clone compile failed for ${file}`);
      for (const inst of exp.instances) {
        if (inst.result.program) {
          map.set(`${inst.id.toLowerCase()}.case.json`, inst.result.program);
        }
      }
    }
  } else {
    const cbDir = path.join(REPO_ROOT, "content/casebooks", dirName);
    for (const file of fs.readdirSync(cbDir).filter((f) => f.endsWith(".case.md")).sort()) {
      const res = compiler.compileCasefile({
        source: fs.readFileSync(path.join(cbDir, file), "utf8"),
        file,
        registries,
      });
      if (!res.ok || !res.program) throw new Error(`Fresh-clone compile failed for ${file}`);
      map.set(file.replace(/\.case\.md$/, ".case.json"), res.program);
    }
  }

  cachedPackPrograms.set(dirName, map);
  return map;
}

export async function loadCase1ProgramAsync(): Promise<CaseProgramV1> {
  const cb1 = await loadPackPrograms("cb1-airport");
  const prog = cb1.get("cb1-01-lost-boarding-pass.case.json");
  if (!prog) throw new Error("Missing cb1-01-lost-boarding-pass.case.json");
  return prog;
}
