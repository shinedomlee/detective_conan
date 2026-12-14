#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import {
  CasebookManifestSchema,
  CastRegistrySchema,
  CurriculumRegistrySchema,
  RingBufferLogger,
  SettingsRegistrySchema,
} from "@dc/core";
import { compileCasefile } from "./compile.js";
import { formatDiagnostic } from "./diagnostics.js";
import { canonicalStringify } from "./emit/emitter.js";
import { buildPackManifest, type CompiledCaseArtifact } from "./pack/packBuilder.js";
import type { Registries } from "./passes/linker.js";

function loadRegistries(registriesDir: string): Registries {
  const curRaw = parseYaml(fs.readFileSync(path.join(registriesDir, "curriculum.yaml"), "utf8"));
  const castRaw = parseYaml(fs.readFileSync(path.join(registriesDir, "cast.yaml"), "utf8"));
  const setRaw = parseYaml(fs.readFileSync(path.join(registriesDir, "settings.yaml"), "utf8"));

  return {
    curriculum: CurriculumRegistrySchema.parse(curRaw),
    cast: CastRegistrySchema.parse(castRaw),
    settings: SettingsRegistrySchema.parse(setRaw),
  };
}

function getFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx !== -1 ? args[idx + 1] : undefined;
}

async function run(): Promise<void> {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const target = args[1];

  const logger = new RingBufferLogger({
    sink: (entry) => {
      if (entry.level === "warn" || entry.level === "error" || entry.level === "fatal") {
        console.error(`[${entry.level}] ${entry.scope}: ${entry.message}`);
      }
    },
  });

  if (!cmd || !target || (cmd !== "compile" && cmd !== "pack")) {
    console.error("Usage: casec <compile <file.case.md> | pack <casebook-dir>> --registries <dir> [--out <path>]");
    process.exit(1);
  }

  const registriesDir = getFlag(args, "--registries");
  if (!registriesDir) {
    console.error("Missing --registries <dir>");
    process.exit(1);
  }

  const registries = loadRegistries(path.resolve(registriesDir));

  if (cmd === "compile") {
    const absFile = path.resolve(target);
    const source = fs.readFileSync(absFile, "utf8");
    const result = compileCasefile({
      source,
      file: path.basename(absFile),
      registries,
      logger,
    });

    for (const d of result.diagnostics) {
      console.error(formatDiagnostic(d));
    }
    if (!result.ok || !result.json) {
      process.exit(1);
    }

    const outPath = getFlag(args, "--out");
    if (outPath) {
      fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
      fs.writeFileSync(path.resolve(outPath), result.json, "utf8");
      console.log(`Compiled ${path.basename(absFile)} -> ${outPath}`);
    } else {
      process.stdout.write(result.json);
    }
    return;
  }

  // cmd === "pack"
  const casebookDir = path.resolve(target);
  const outDir = path.resolve(getFlag(args, "--out") ?? path.join(casebookDir, "dist"));
  const manifestRaw = parseYaml(fs.readFileSync(path.join(casebookDir, "casebook.yaml"), "utf8"));
  const manifest = CasebookManifestSchema.parse(manifestRaw);

  const artifacts: CompiledCaseArtifact[] = [];
  let failed = false;

  fs.mkdirSync(outDir, { recursive: true });

  for (const entry of manifest.cases) {
    const casePath = path.join(casebookDir, entry.file);
    const source = fs.readFileSync(casePath, "utf8");
    const res = compileCasefile({
      source,
      file: entry.file,
      registries,
      logger,
    });

    for (const d of res.diagnostics) {
      console.error(formatDiagnostic(d));
    }
    if (!res.ok || !res.json || !res.program) {
      failed = true;
      continue;
    }

    const hdr = res.program.header;
    if (
      hdr.id !== entry.id ||
      hdr.order !== entry.order ||
      hdr.casebook !== manifest.id ||
      hdr.rank !== manifest.rank ||
      hdr.setting !== manifest.setting
    ) {
      console.error(
        `[ERROR CC-03] ${entry.file}: Case header (${hdr.id}, casebook=${hdr.casebook}, order=${hdr.order}, rank=${hdr.rank}, setting=${hdr.setting}) does not match casebook.yaml entry (${entry.id}, casebook=${manifest.id}, order=${entry.order}, rank=${manifest.rank}, setting=${manifest.setting}).`
      );
      failed = true;
      continue;
    }

    const outFileName = entry.file.replace(/\.case\.md$/, ".case.json");
    fs.writeFileSync(path.join(outDir, outFileName), res.json, "utf8");
    const caseTitle = res.program.strings[hdr.titleKey] ?? hdr.id;
    artifacts.push({
      id: entry.id,
      order: entry.order,
      fileName: outFileName,
      jsonText: res.json,
      title: caseTitle,
      ...(entry.summary !== undefined ? { summary: entry.summary } : {}),
      units: hdr.units,
      assesses: hdr.assesses,
      minutes: hdr.minutes,
    });
  }

  for (const up of manifest.upcoming ?? []) {
    for (const unitId of up.units) {
      if (!registries.curriculum.units[unitId]) {
        console.error(
          `[ERROR CC-03] casebook.yaml upcoming entry '${up.id}': Unknown curriculum unit '${unitId}'.`
        );
        failed = true;
      }
    }
  }

  if (failed) {
    process.exit(1);
  }

  const packManifest = await buildPackManifest(manifest, artifacts);
  fs.writeFileSync(path.join(outDir, "pack.json"), canonicalStringify(packManifest), "utf8");
  console.log(`Packed ${artifacts.length} case(s) into ${outDir}/pack.json`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
