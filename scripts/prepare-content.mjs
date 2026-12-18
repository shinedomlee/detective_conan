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

const compilerModule = await import(path.join(rootDir, "packages/compiler/dist/index.js"));
const { buildPackManifest, computeSha256Hex, expandSideCaseTemplate } = compilerModule;

const cliPath = path.join(rootDir, "packages/compiler/dist/cli.js");
const registriesDir = path.join(rootDir, "content/registries");
const casebooksRoot = path.join(rootDir, "content/casebooks");
const templatesRoot = path.join(rootDir, "content/templates");
const distPacksRoot = path.join(rootDir, "dist/packs");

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

fs.rmSync(distPacksRoot, { recursive: true, force: true });
fs.mkdirSync(distPacksRoot, { recursive: true });

const curriculum = parseYaml(fs.readFileSync(path.join(registriesDir, "curriculum.yaml"), "utf8"));
const cast = parseYaml(fs.readFileSync(path.join(registriesDir, "cast.yaml"), "utf8"));
const settings = parseYaml(fs.readFileSync(path.join(registriesDir, "settings.yaml"), "utf8"));

const validatedRegistries = RuntimeRegistriesSchema.parse({ curriculum, cast, settings });
const distRegistriesDir = path.join(rootDir, "dist/registries");
fs.mkdirSync(distRegistriesDir, { recursive: true });
const registriesJsonText = JSON.stringify(validatedRegistries, null, 2) + "\n";
fs.writeFileSync(path.join(distRegistriesDir, "registries.json"), registriesJsonText, "utf8");
const encoder = new TextEncoder();
const registriesSha256 = await computeSha256Hex(encoder.encode(registriesJsonText));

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
  const packJsonPath = path.join(distPackOut, "pack.json");
  const packRawBytes = fs.readFileSync(packJsonPath);
  const packSha256 = await computeSha256Hex(packRawBytes);
  const manifest = PackManifestSchema.parse(JSON.parse(packRawBytes.toString("utf8")));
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
    sha256: packSha256,
  });
}

// Expand side-case templates into SIDE-R1 pack
const templateFiles = fs.existsSync(templatesRoot)
  ? fs
      .readdirSync(templatesRoot)
      .filter((f) => f.endsWith(".template.yaml"))
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  : [];

if (templateFiles.length > 0) {
  const sidePackDir = "side-r1";
  const sidePackOut = path.join(distPacksRoot, sidePackDir);
  fs.mkdirSync(sidePackOut, { recursive: true });
  const sideArtifacts = [];

  for (const tplFile of templateFiles) {
    const tplPath = path.join(templatesRoot, tplFile);
    const tplYaml = fs.readFileSync(tplPath, "utf8");
    const expanded = expandSideCaseTemplate(tplYaml, validatedRegistries, tplFile);
    for (const d of expanded.diagnostics) {
      if (d.severity === "error") {
        console.error(`[${d.code}] ERROR ${d.file}:${d.line}:${d.column} ${d.message}`);
      } else {
        console.warn(`[${d.code}] WARN ${d.file}:${d.line}:${d.column} ${d.message}`);
      }
    }
    if (!expanded.ok) {
      throw new Error(`Side template expansion failed for '${tplFile}'.`);
    }
    for (const inst of expanded.instances) {
      const prog = inst.result.program;
      const jsonText = inst.result.json;
      if (!prog || !jsonText) {
        throw new Error(`Missing compiled output for side instance '${inst.id}'.`);
      }
      const fileName = `${inst.id.toLowerCase()}.case.json`;
      fs.writeFileSync(path.join(sidePackOut, fileName), jsonText, "utf8");
      const titleText = prog.strings[prog.header.titleKey];
      sideArtifacts.push({
        id: prog.header.id,
        order: prog.header.order,
        fileName,
        version: prog.header.version,
        jsonText,
        ...(titleText !== undefined ? { title: titleText } : {}),
        units: prog.header.units,
        assesses: prog.header.assesses,
        minutes: prog.header.minutes,
        setting: prog.header.setting,
      });
    }
  }

  const sideManifest = await buildPackManifest(
    {
      schemaVersion: 1,
      id: "SIDE-R1",
      title: "Rank 1 Side Practice",
      description: "Short extra mysteries for spaced mastery and trap practice across all Rank 1 units.",
      rank: "R1",
      setting: "school",
      kind: "side",
    },
    sideArtifacts
  );
  const sidePackJsonText = JSON.stringify(sortKeysDeep(sideManifest), null, 2) + "\n";
  fs.writeFileSync(path.join(sidePackOut, "pack.json"), sidePackJsonText, "utf8");
  const sideSha256 = await computeSha256Hex(encoder.encode(sidePackJsonText));
  if (seenPackIds.has(sideManifest.packId)) {
    throw new Error(`Duplicate packId '${sideManifest.packId}'.`);
  }
  seenPackIds.add(sideManifest.packId);
  catalogEntries.push({
    packId: sideManifest.packId,
    title: sideManifest.title,
    ...(sideManifest.description !== undefined ? { description: sideManifest.description } : {}),
    rank: sideManifest.rank,
    setting: sideManifest.setting,
    kind: "side",
    manifestUrl: `packs/${sidePackDir}/pack.json`,
    baseUrl: `packs/${sidePackDir}`,
    caseCount: sideManifest.cases.length,
    sha256: sideSha256,
  });
}

const catalog = PackCatalogSchema.parse({
  formatVersion: "0.1",
  registriesSha256,
  packs: catalogEntries,
});
fs.writeFileSync(
  path.join(distPacksRoot, "index.json"),
  JSON.stringify(sortKeysDeep(catalog), null, 2) + "\n",
  "utf8"
);

const appPublicDir = path.join(rootDir, "packages/app/public");
fs.rmSync(path.join(appPublicDir, "packs"), { recursive: true, force: true });
fs.rmSync(path.join(appPublicDir, "registries"), { recursive: true, force: true });
fs.cpSync(path.join(rootDir, "dist/packs"), path.join(appPublicDir, "packs"), { recursive: true });
fs.cpSync(distRegistriesDir, path.join(appPublicDir, "registries"), { recursive: true });

console.log("Prepared packs & runtime registries into dist/ and packages/app/public/");
