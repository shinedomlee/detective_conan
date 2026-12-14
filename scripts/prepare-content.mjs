import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requireFromCompiler = createRequire(path.join(rootDir, "packages/compiler/package.json"));
const { parse: parseYaml } = requireFromCompiler("yaml");

const coreModule = await import(path.join(rootDir, "packages/core/dist/index.js"));
const { RuntimeRegistriesSchema } = coreModule;

const cliPath = path.join(rootDir, "packages/compiler/dist/cli.js");
const registriesDir = path.join(rootDir, "content/registries");
const casebookDir = path.join(rootDir, "content/casebooks/cb1-airport");
const distPackOut = path.join(rootDir, "dist/packs/cb1-airport");

execFileSync(
  process.execPath,
  [cliPath, "pack", casebookDir, "--registries", registriesDir, "--out", distPackOut],
  { cwd: rootDir, stdio: "inherit" }
);

const curriculum = parseYaml(fs.readFileSync(path.join(registriesDir, "curriculum.yaml"), "utf8"));
const cast = parseYaml(fs.readFileSync(path.join(registriesDir, "cast.yaml"), "utf8"));
const settings = parseYaml(fs.readFileSync(path.join(registriesDir, "settings.yaml"), "utf8"));

const validatedRegistries = RuntimeRegistriesSchema.parse({ curriculum, cast, settings });
const distRegistriesDir = path.join(rootDir, "dist/registries");
fs.mkdirSync(distRegistriesDir, { recursive: true });
fs.writeFileSync(
  path.join(distRegistriesDir, "registries.json"),
  JSON.stringify(validatedRegistries, null, 2) + "\n",
  "utf8"
);

const appPublicDir = path.join(rootDir, "packages/app/public");
fs.rmSync(path.join(appPublicDir, "packs"), { recursive: true, force: true });
fs.rmSync(path.join(appPublicDir, "registries"), { recursive: true, force: true });
fs.cpSync(path.join(rootDir, "dist/packs"), path.join(appPublicDir, "packs"), { recursive: true });
fs.cpSync(distRegistriesDir, path.join(appPublicDir, "registries"), { recursive: true });

console.log("Prepared packs & runtime registries into dist/ and packages/app/public/");

