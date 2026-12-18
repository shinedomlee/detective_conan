import {
  CaseProgramV1Schema,
  PackCatalogSchema,
  PackManifestSchema,
  RuntimeRegistriesSchema,
  type CaseProgramV1,
  type PackCatalog,
  type PackManifest,
  type RuntimeRegistries,
} from "@dc/core";
import { ENGINE_VERSION, isEngineVersionCompatible } from "@dc/engine";
import { sha256Hex, sha256HexFallback } from "../security/sha256.js";

export { sha256Hex, sha256HexFallback };

export type PackLoadErrorCode =
  | "NETWORK_ERROR"
  | "INVALID_MANIFEST"
  | "UNSUPPORTED_FORMAT"
  | "INTEGRITY_MISMATCH"
  | "INVALID_CASE_PROGRAM"
  | "INCOMPATIBLE_ENGINE"
  | "UNSUPPORTED_COMPONENT";

export class PackLoadError extends Error {
  constructor(
    public readonly code: PackLoadErrorCode,
    message: string
  ) {
    super(message);
    this.name = "PackLoadError";
  }
}

export interface PackFetchPort {
  fetchBytes(url: string): Promise<Uint8Array>;
}

export const browserPackFetcher: PackFetchPort = {
  async fetchBytes(url: string): Promise<Uint8Array> {
    const res = await fetch(url);
    if (!res.ok) {
      throw new PackLoadError("NETWORK_ERROR", `Failed to load '${url}' (HTTP ${res.status})`);
    }
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  },
};

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder("utf-8").decode(bytes);
}

/**
 * Loads and validates a pack manifest (`pack.json`), verifying SHA-256 when provided (`NF-09`).
 */
export async function loadPackManifest(
  manifestUrl: string,
  fetcher: PackFetchPort = browserPackFetcher,
  expectedSha256?: string
): Promise<PackManifest> {
  let bytes: Uint8Array;
  try {
    bytes = await fetcher.fetchBytes(manifestUrl);
  } catch (err) {
    if (err instanceof PackLoadError) throw err;
    throw new PackLoadError("NETWORK_ERROR", `Could not fetch pack manifest: ${String(err)}`);
  }

  if (expectedSha256) {
    const actualHash = await sha256Hex(bytes);
    if (actualHash !== expectedSha256) {
      throw new PackLoadError(
        "INTEGRITY_MISMATCH",
        `SHA-256 mismatch for manifest '${manifestUrl}': expected ${expectedSha256}, got ${actualHash}`
      );
    }
  }

  let json: unknown;
  try {
    json = JSON.parse(decodeUtf8(bytes));
  } catch {
    throw new PackLoadError("INVALID_MANIFEST", "Pack manifest is not valid JSON");
  }

  const parsed = PackManifestSchema.safeParse(json);
  if (!parsed.success) {
    const rawFormat =
      json && typeof json === "object" ? (json as Record<string, unknown>)["formatVersion"] : undefined;
    if (rawFormat !== undefined && rawFormat !== "0.1") {
      throw new PackLoadError(
        "UNSUPPORTED_FORMAT",
        `Unsupported pack formatVersion '${String(rawFormat)}'. Expected '0.1'.`
      );
    }
    throw new PackLoadError("INVALID_MANIFEST", "Pack manifest failed schema validation");
  }

  return parsed.data;
}

export interface LoadVerifiedCaseOptions {
  baseUrl: string;
  entry: PackManifest["cases"][number];
  availableComponents: ReadonlySet<string>;
  fetcher?: PackFetchPort;
  engineVersion?: string;
}

/**
 * Fetches `.case.json` raw bytes, verifies SHA-256 against `pack.json` BEFORE parsing,
 * and checks engine + component compatibility prior to Step 0 (`EN-01`, `NF-09`).
 */
export async function loadVerifiedCaseProgram(
  options: LoadVerifiedCaseOptions
): Promise<CaseProgramV1> {
  const fetcher = options.fetcher ?? browserPackFetcher;
  const normalizedBase = options.baseUrl.endsWith("/") ? options.baseUrl : `${options.baseUrl}/`;
  const caseUrl = `${normalizedBase}${options.entry.file}`;

  let bytes: Uint8Array;
  try {
    bytes = await fetcher.fetchBytes(caseUrl);
  } catch (err) {
    if (err instanceof PackLoadError) throw err;
    throw new PackLoadError("NETWORK_ERROR", `Could not fetch case file '${caseUrl}': ${String(err)}`);
  }

  const actualHash = await sha256Hex(bytes);
  if (actualHash !== options.entry.sha256) {
    throw new PackLoadError(
      "INTEGRITY_MISMATCH",
      `SHA-256 mismatch for '${options.entry.file}': expected ${options.entry.sha256}, got ${actualHash}`
    );
  }

  let json: unknown;
  try {
    json = JSON.parse(decodeUtf8(bytes));
  } catch {
    throw new PackLoadError("INVALID_CASE_PROGRAM", "Case Program JSON is malformed");
  }

  const rawFormat =
    json && typeof json === "object" ? (json as Record<string, unknown>)["formatVersion"] : undefined;
  if (rawFormat !== undefined && rawFormat !== "0.1") {
    throw new PackLoadError(
      "UNSUPPORTED_FORMAT",
      `Case '${options.entry.id}' uses formatVersion '${String(rawFormat)}', which this engine cannot run.`
    );
  }

  const parsed = CaseProgramV1Schema.safeParse(json);
  if (!parsed.success) {
    throw new PackLoadError("INVALID_CASE_PROGRAM", "Case Program failed schema validation");
  }

  const program = parsed.data;
  const currentEngine = options.engineVersion ?? ENGINE_VERSION;
  if (!isEngineVersionCompatible(program.requires.engine, currentEngine)) {
    throw new PackLoadError(
      "INCOMPATIBLE_ENGINE",
      `Case '${program.header.id}' requires engine '${program.requires.engine}', current engine is '${currentEngine}'.`
    );
  }

  for (const [compName, compVer] of Object.entries(program.requires.components)) {
    const compKey = `${compName}@${compVer}`;
    if (!options.availableComponents.has(compKey)) {
      throw new PackLoadError(
        "UNSUPPORTED_COMPONENT",
        `Case '${program.header.id}' requires missing interaction component '${compKey}'.`
      );
    }
  }

  return program;
}

export async function loadPackCatalog(
  catalogUrl: string,
  fetcher: PackFetchPort = browserPackFetcher
): Promise<PackCatalog> {
  let bytes: Uint8Array;
  try {
    bytes = await fetcher.fetchBytes(catalogUrl);
  } catch (err) {
    if (err instanceof PackLoadError) throw err;
    throw new PackLoadError("NETWORK_ERROR", `Could not fetch pack catalog: ${String(err)}`);
  }

  let json: unknown;
  try {
    json = JSON.parse(decodeUtf8(bytes));
  } catch {
    throw new PackLoadError("INVALID_MANIFEST", "Pack catalog is not valid JSON");
  }

  const parsed = PackCatalogSchema.safeParse(json);
  if (!parsed.success) {
    const rawFormat =
      json && typeof json === "object" ? (json as Record<string, unknown>)["formatVersion"] : undefined;
    if (rawFormat !== undefined && rawFormat !== "0.1") {
      throw new PackLoadError(
        "UNSUPPORTED_FORMAT",
        `Unsupported pack catalog formatVersion '${String(rawFormat)}'. Expected '0.1'.`
      );
    }
    throw new PackLoadError("INVALID_MANIFEST", "Pack catalog failed schema validation");
  }
  return parsed.data;
}

export async function loadRuntimeRegistries(
  registriesUrl: string,
  fetcher: PackFetchPort = browserPackFetcher,
  expectedSha256?: string
): Promise<RuntimeRegistries> {
  let bytes: Uint8Array;
  try {
    bytes = await fetcher.fetchBytes(registriesUrl);
  } catch (err) {
    if (err instanceof PackLoadError) throw err;
    throw new PackLoadError("NETWORK_ERROR", `Could not fetch registries: ${String(err)}`);
  }
  if (expectedSha256) {
    const actualHash = await sha256Hex(bytes);
    if (actualHash !== expectedSha256) {
      throw new PackLoadError(
        "INTEGRITY_MISMATCH",
        `SHA-256 mismatch for registries '${registriesUrl}': expected ${expectedSha256}, got ${actualHash}`
      );
    }
  }
  let json: unknown;
  try {
    json = JSON.parse(decodeUtf8(bytes));
  } catch {
    throw new PackLoadError("INVALID_MANIFEST", "Runtime registries file is not valid JSON");
  }
  return RuntimeRegistriesSchema.parse(json);
}

