import { PackManifestSchema, type CasebookManifest, type PackManifest } from "@dc/core";

export interface CompiledCaseArtifact {
  id: string;
  order: number;
  fileName: string;
  version?: string;
  jsonText: string;
  title?: string;
  summary?: string;
  units?: string[];
  assesses?: string[];
  minutes?: number;
  setting?: string;
}

/**
 * Computes SHA-256 hex digest using standard Web Crypto (browser & Node 24 safe).
 */
export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function buildPackManifest(
  manifest: CasebookManifest,
  artifacts: CompiledCaseArtifact[]
): Promise<PackManifest> {
  const seenIds = new Set<string>();
  const seenOrders = new Set<number>();
  for (const art of artifacts) {
    if (seenIds.has(art.id)) {
      throw new Error(`Duplicate case ID '${art.id}' in pack '${manifest.id}'.`);
    }
    if (seenOrders.has(art.order)) {
      throw new Error(`Duplicate case order '${art.order}' in pack '${manifest.id}'.`);
    }
    seenIds.add(art.id);
    seenOrders.add(art.order);
  }

  for (const up of manifest.upcoming ?? []) {
    if (seenIds.has(up.id)) {
      throw new Error(`Duplicate case ID '${up.id}' in pack '${manifest.id}'.`);
    }
    if (seenOrders.has(up.order)) {
      throw new Error(`Duplicate case order '${up.order}' in pack '${manifest.id}'.`);
    }
    seenIds.add(up.id);
    seenOrders.add(up.order);
  }

  const encoder = new TextEncoder();
  const sorted = [...artifacts].sort((a, b) => a.order - b.order);
  const cases = await Promise.all(
    sorted.map(async (art) => ({
      id: art.id,
      order: art.order,
      file: art.fileName,
      ...(art.version !== undefined ? { version: art.version } : {}),
      sha256: await computeSha256Hex(encoder.encode(art.jsonText)),
      ...(art.title !== undefined ? { title: art.title } : {}),
      ...(art.summary !== undefined ? { summary: art.summary } : {}),
      ...(art.units !== undefined ? { units: art.units } : {}),
      ...(art.assesses !== undefined ? { assesses: art.assesses } : {}),
      ...(art.minutes !== undefined ? { minutes: art.minutes } : {}),
      ...(art.setting !== undefined ? { setting: art.setting } : {}),
    }))
  );

  const upcomingSorted = manifest.upcoming
    ? [...manifest.upcoming].sort((a, b) => a.order - b.order)
    : undefined;

  return PackManifestSchema.parse({
    formatVersion: "0.1",
    packId: manifest.id,
    title: manifest.title,
    ...(manifest.description !== undefined ? { description: manifest.description } : {}),
    rank: manifest.rank,
    setting: manifest.setting,
    ...(manifest.kind && manifest.kind !== "story" ? { kind: manifest.kind } : {}),
    cases,
    ...(upcomingSorted !== undefined && upcomingSorted.length > 0 ? { upcoming: upcomingSorted } : {}),
  });
}
