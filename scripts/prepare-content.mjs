import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requireFromCompiler = createRequire(path.join(rootDir, "packages/compiler/package.json"));
const { parse: parseYaml } = requireFromCompiler("yaml");

const coreModule = await import(path.join(rootDir, "packages/core/dist/index.js"));
const { PackCatalogSchema, PackManifestSchema, RuntimeRegistriesSchema } = coreModule;

const cliPath = path.join(rootDir, "packages/compiler/dist/cli.js");
const registriesDir = path.join(rootDir, "content/registries");
const casebooksRoot = path.join(rootDir, "content/casebooks");
const distPacksRoot = path.join(rootDir, "dist/packs");

fs.rmSync(distPacksRoot, { recursive: true, force: true });
fs.mkdirSync(distPacksRoot, { recursive: true });

const packDirs = fs
  .readdirSync(casebooksRoot, { withFileTypes: true })
  .filter((ent) => ent.isDirectory() && fs.existsSync(path.join(casebooksRoot, ent.name, "casebook.yaml")))
  .map((ent) => ent.name)
  .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

const catalogEntries = [];
const seenPackIds = new Set();
for (const dirName of packDirs) {
  const casebookDir = path.join(casebooksRoot, dirName);
  const distPackOut = path.join(distPacksRoot, dirName);
  execFileSync(
    process.execPath,
    [cliPath, "pack", casebookDir, "--registries", registriesDir, "--out", distPackOut],
    { cwd: rootDir, stdio: "inherit" }
  );
  const manifestJson = JSON.parse(fs.readFileSync(path.join(distPackOut, "pack.json"), "utf8"));
  const manifest = PackManifestSchema.parse(manifestJson);
  if (seenPackIds.has(manifest.packId)) {
    throw new Error(`Duplicate packId '${manifest.packId}' across casebooks in ${dirName}.`);
  }
  seenPackIds.add(manifest.packId);
  catalogEntries.push({
    packId: manifest.packId,
    title: manifest.title,
    ...(manifest.description !== undefined ? { description: manifest.description } : {}),
    rank: manifest.rank,
    setting: manifest.setting,
    kind: manifest.kind ?? "story",
    manifestUrl: `packs/${dirName}/pack.json`,
    baseUrl: `packs/${dirName}`,
    caseCount: manifest.cases.length,
  });
}

function sortKeysDeep(value) {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === "object") {
    const sorted = {};
    for (const key of Object.keys(value).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
      sorted[key] = sortKeysDeep(value[key]);
    }
    return sorted;
  }
  return value;
}

const catalog = PackCatalogSchema.parse({
  formatVersion: "0.1",
  packs: catalogEntries,
});
fs.writeFileSync(
  path.join(distPacksRoot, "index.json"),
  JSON.stringify(sortKeysDeep(catalog), null, 2) + "\n",
  "utf8"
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

