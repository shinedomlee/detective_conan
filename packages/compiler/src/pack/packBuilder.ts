import { PackManifestSchema, type CasebookManifest, type PackManifest } from "@dc/core";

export interface CompiledCaseArtifact {
  id: string;
  order: number;
  fileName: string;
  jsonText: string;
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

  const encoder = new TextEncoder();
  const sorted = [...artifacts].sort((a, b) => a.order - b.order);
  const cases = await Promise.all(
    sorted.map(async (art) => ({
      id: art.id,
      order: art.order,
      file: art.fileName,
      sha256: await computeSha256Hex(encoder.encode(art.jsonText)),
    }))
  );

  return PackManifestSchema.parse({
    formatVersion: "0.1",
    packId: manifest.id,
    title: manifest.title,
    rank: manifest.rank,
    setting: manifest.setting,
    cases,
  });
}
