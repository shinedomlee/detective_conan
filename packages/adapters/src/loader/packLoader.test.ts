import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  loadPackCatalog,
  loadPackManifest,
  loadRuntimeRegistries,
  loadVerifiedCaseProgram,
  PackLoadError,
  sha256Hex,
  sha256HexFallback,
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

  it("loads and validates multi-pack index catalog (packs/index.json)", async () => {
    const indexBytes = new Uint8Array(
      fs.readFileSync(path.resolve(__dirname, "../../../../dist/packs/index.json"))
    );
    const fetcher = createMapFetcher({ "/packs/index.json": indexBytes });
    const catalog = await loadPackCatalog("/packs/index.json", fetcher);
    expect(catalog.formatVersion).toBe("0.1");
    expect(catalog.packs[0]?.packId).toBe("CB1");
    expect(catalog.packs[0]?.baseUrl).toBe("packs/cb1-airport");
    expect(catalog.packs[0]?.caseCount).toBeGreaterThanOrEqual(8);
    expect(catalog.registriesSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(catalog.packs.every((p) => /^[a-f0-9]{64}$/.test(p.sha256 ?? ""))).toBe(true);

    const badFetcher = createMapFetcher({
      "/packs/index.json": new TextEncoder().encode('{"formatVersion":"9.9"}'),
    });
    await expect(loadPackCatalog("/packs/index.json", badFetcher)).rejects.toMatchObject({
      code: "UNSUPPORTED_FORMAT",
    });
  });

  it("matches NIST FIPS 180-4 vectors & Web Crypto across block boundaries and subarray offsets", async () => {
    const enc = new TextEncoder();
    expect(sha256HexFallback(new Uint8Array(0))).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
    expect(sha256HexFallback(enc.encode("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    expect(sha256HexFallback(enc.encode("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"))).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
    );

    for (const len of [55, 56, 63, 64, 1000]) {
      const sample = new Uint8Array(len);
      for (let i = 0; i < len; i += 1) sample[i] = (i * 31 + 7) & 0xff;
      expect(sha256HexFallback(sample)).toBe(await sha256Hex(sample));
    }

    // Sliced subarray with non-zero byteOffset must hash only the slice, not backing buffer[0..]
    const backing = enc.encode("PREFIX_abc_SUFFIX");
    const slice = backing.subarray(7, 10);
    const expectedAbc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    expect(sha256HexFallback(slice)).toBe(expectedAbc);
    expect(await sha256Hex(slice)).toBe(expectedAbc);

    const manifest = await loadPackManifest(
      "/packs/cb1-airport/pack.json",
      createMapFetcher({ "/packs/cb1-airport/pack.json": packBytes })
    );
    expect(sha256HexFallback(case1Bytes)).toBe(manifest.cases[0]?.sha256);
  });

  it("verifies and rejects packs using pure-TS SHA-256 fallback when crypto.subtle is unavailable", async () => {
    const manifest = await loadPackManifest(
      "/packs/cb1-airport/pack.json",
      createMapFetcher({ "/packs/cb1-airport/pack.json": packBytes })
    );
    const entry = manifest.cases[0]!;

    const origDesc = Object.getOwnPropertyDescriptor(globalThis, "crypto");
    Object.defineProperty(globalThis, "crypto", {
      value: { subtle: undefined },
      configurable: true,
    });

    try {
      const goodFetcher = createMapFetcher({
        "/packs/cb1-airport/cb1-01-lost-boarding-pass.case.json": case1Bytes,
      });
      const program = await loadVerifiedCaseProgram({
        baseUrl: "/packs/cb1-airport",
        entry,
        availableComponents: new Set(["classify@1", "eliminate@1", "accuse@1"]),
        fetcher: goodFetcher,
      });
      expect(program.header.id).toBe("CB1-01");

      const tamperedBytes = new Uint8Array(case1Bytes);
      tamperedBytes[0] = 32;
      const badFetcher = createMapFetcher({
        "/packs/cb1-airport/cb1-01-lost-boarding-pass.case.json": tamperedBytes,
      });
      await expect(
        loadVerifiedCaseProgram({
          baseUrl: "/packs/cb1-airport",
          entry,
          availableComponents: new Set(["classify@1", "eliminate@1", "accuse@1"]),
          fetcher: badFetcher,
        })
      ).rejects.toMatchObject({ code: "INTEGRITY_MISMATCH" });

      // Also verify when globalThis.crypto is undefined or subtle.digest rejects
      const sampleAbc = new TextEncoder().encode("abc");
      const expectedAbc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
      Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
      expect(await sha256Hex(sampleAbc)).toBe(expectedAbc);

      Object.defineProperty(globalThis, "crypto", {
        value: {
          subtle: {
            digest: () => Promise.reject(new Error("SecurityError: Restricted context")),
          },
        },
        configurable: true,
      });
      expect(await sha256Hex(sampleAbc)).toBe(expectedAbc);
    } finally {
      if (origDesc) {
        Object.defineProperty(globalThis, "crypto", origDesc);
      } else {
        delete (globalThis as { crypto?: unknown }).crypto;
      }
    }
  });

  it("verifies expected SHA-256 hashes on loadPackManifest and loadRuntimeRegistries (NF-09)", async () => {
    const manifestBytes = new TextEncoder().encode(
      JSON.stringify({
        formatVersion: "0.1",
        packId: "CB1",
        title: "Casebook 1",
        rank: "R1",
        setting: "airport",
        cases: [],
      })
    );
    const validHash = await sha256Hex(manifestBytes);
    const badHash = "0".repeat(64);
    const fetcher = createMapFetcher({
      "/packs/cb1/pack.json": manifestBytes,
      "/registries/registries.json": new TextEncoder().encode('{"bad":true}'),
    });

    const okManifest = await loadPackManifest("/packs/cb1/pack.json", fetcher, validHash);
    expect(okManifest.packId).toBe("CB1");

    await expect(loadPackManifest("/packs/cb1/pack.json", fetcher, badHash)).rejects.toMatchObject({
      code: "INTEGRITY_MISMATCH",
    });
    await expect(
      loadRuntimeRegistries("/registries/registries.json", fetcher, badHash)
    ).rejects.toMatchObject({
      code: "INTEGRITY_MISMATCH",
    });
  });
});

