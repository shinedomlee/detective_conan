import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  loadPackManifest,
  loadVerifiedCaseProgram,
  PackLoadError,
  type PackFetchPort,
} from "./packLoader.js";

function createMapFetcher(files: Record<string, Uint8Array>): PackFetchPort {
  return {
    async fetchBytes(url: string): Promise<Uint8Array> {
      const data = files[url];
      if (!data) {
        throw new PackLoadError("NETWORK_ERROR", `Missing mock resource ${url}`);
      }
      return data;
    },
  };
}

describe("PackLoader & SHA-256 verification (EN-01, NF-09)", () => {
  const packDir = path.resolve(__dirname, "../../../../dist/packs/cb1-airport");
  const packBytes = new Uint8Array(fs.readFileSync(path.join(packDir, "pack.json")));
  const case1Bytes = new Uint8Array(
    fs.readFileSync(path.join(packDir, "cb1-01-lost-boarding-pass.case.json"))
  );

  it("loads pack.json and verifies Case 1 SHA-256 before returning CaseProgramV1", async () => {
    const fetcher = createMapFetcher({
      "/packs/cb1-airport/pack.json": packBytes,
      "/packs/cb1-airport/cb1-01-lost-boarding-pass.case.json": case1Bytes,
    });

    const manifest = await loadPackManifest("/packs/cb1-airport/pack.json", fetcher);
    const entry = manifest.cases[0]!;
    const program = await loadVerifiedCaseProgram({
      baseUrl: "/packs/cb1-airport",
      entry,
      availableComponents: new Set(["classify@1", "eliminate@1", "accuse@1"]),
      fetcher,
    });

    expect(program.header.id).toBe("CB1-01");
    expect(program.proofs["owner"]?.sets).toEqual([["K1", "K2"]]);
  });

  it("refuses tampered case bytes and missing components prior to Step 0", async () => {
    const tamperedBytes = new Uint8Array(case1Bytes);
    tamperedBytes[0] = 32; // leading space alters SHA-256 while remaining valid JSON
    const fetcher = createMapFetcher({
      "/packs/cb1-airport/pack.json": packBytes,
      "/packs/cb1-airport/cb1-01-lost-boarding-pass.case.json": tamperedBytes,
    });

    const manifest = await loadPackManifest("/packs/cb1-airport/pack.json", fetcher);
    const entry = manifest.cases[0]!;

    await expect(
      loadVerifiedCaseProgram({
        baseUrl: "/packs/cb1-airport",
        entry,
        availableComponents: new Set(["classify@1", "eliminate@1", "accuse@1"]),
        fetcher,
      })
    ).rejects.toMatchObject({ code: "INTEGRITY_MISMATCH" });

    // Valid hash but missing component -> refusal
    const goodFetcher = createMapFetcher({
      "/packs/cb1-airport/pack.json": packBytes,
      "/packs/cb1-airport/cb1-01-lost-boarding-pass.case.json": case1Bytes,
    });
    await expect(
      loadVerifiedCaseProgram({
        baseUrl: "/packs/cb1-airport",
        entry,
        availableComponents: new Set(["classify@1"]),
        fetcher: goodFetcher,
      })
    ).rejects.toMatchObject({ code: "UNSUPPORTED_COMPONENT" });
  });
});

