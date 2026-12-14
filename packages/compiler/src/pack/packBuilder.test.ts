import { describe, expect, it } from "vitest";
import type { CasebookManifest } from "@dc/core";
import { buildPackManifest, computeSha256Hex } from "./packBuilder.js";

describe("Pack manifest & SHA-256 integrity (NF-09)", () => {
  it("computes deterministic SHA-256 digests and orders cases by manifest order", async () => {
    const manifest: CasebookManifest = {
      schemaVersion: 1,
      id: "CB1",
      title: "Casebook 1",
      rank: "R1",
      setting: "airport",
      cases: [],
    };
    const jsonA = '{"a":1}\n';
    const jsonB = '{"b":2}\n';

    const pack = await buildPackManifest(manifest, [
      { id: "CB1-02", order: 2, fileName: "cb1-02.case.json", jsonText: jsonB },
      { id: "CB1-01", order: 1, fileName: "cb1-01.case.json", jsonText: jsonA },
    ]);

    expect(pack.cases.map((c) => c.id)).toEqual(["CB1-01", "CB1-02"]);
    expect(pack.cases[0]?.sha256).toMatch(/^[0-9a-f]{64}$/);
    const expectedA = await computeSha256Hex(new TextEncoder().encode(jsonA));
    expect(pack.cases[0]?.sha256).toBe(expectedA);
  });

  it("rejects duplicate case IDs or duplicate orders in a pack", async () => {
    const manifest: CasebookManifest = {
      schemaVersion: 1,
      id: "CB1",
      title: "Casebook 1",
      rank: "R1",
      setting: "airport",
      cases: [],
    };
    await expect(
      buildPackManifest(manifest, [
        { id: "CB1-01", order: 1, fileName: "a.case.json", jsonText: "{}\n" },
        { id: "CB1-01", order: 2, fileName: "b.case.json", jsonText: "{}\n" },
      ])
    ).rejects.toThrow(/Duplicate case ID/);

    await expect(
      buildPackManifest(manifest, [
        { id: "CB1-01", order: 1, fileName: "a.case.json", jsonText: "{}\n" },
        { id: "CB1-02", order: 1, fileName: "b.case.json", jsonText: "{}\n" },
      ])
    ).rejects.toThrow(/Duplicate case order/);
  });

  it("preserves case metadata, sorts upcoming entries, and rejects upcoming ID/order collisions", async () => {
    const manifest: CasebookManifest = {
      schemaVersion: 1,
      id: "CB1",
      title: "Casebook 1",
      description: "Airport mysteries",
      rank: "R1",
      setting: "airport",
      cases: [],
      upcoming: [
        { id: "CB1-03", order: 3, title: "Badges Only", summary: "Summary 3", units: ["F3", "D2"], minutes: 12 },
        { id: "CB1-02", order: 2, title: "The Wrong Suitcase", summary: "Summary 2", units: ["F2", "D1"], minutes: 12 },
      ],
    };

    const pack = await buildPackManifest(manifest, [
      {
        id: "CB1-01",
        order: 1,
        fileName: "cb1-01.case.json",
        jsonText: '{"a":1}\n',
        title: "The Lost Boarding Pass",
        summary: "Summary 1",
        units: ["F1", "D1"],
        assesses: ["F1.R1.a", "D1.R1.a"],
        minutes: 12,
      },
    ]);

    expect(pack.description).toBe("Airport mysteries");
    expect(pack.cases[0]?.title).toBe("The Lost Boarding Pass");
    expect(pack.cases[0]?.units).toEqual(["F1", "D1"]);
    expect(pack.upcoming?.map((u) => u.id)).toEqual(["CB1-02", "CB1-03"]);

    await expect(
      buildPackManifest(
        {
          ...manifest,
          upcoming: [{ id: "CB1-01", order: 2, title: "Dup ID", summary: "S", units: ["F1"] }],
        },
        [{ id: "CB1-01", order: 1, fileName: "a.case.json", jsonText: "{}\n" }]
      )
    ).rejects.toThrow(/Duplicate case ID/);

    await expect(
      buildPackManifest(
        {
          ...manifest,
          upcoming: [{ id: "CB1-02", order: 1, title: "Dup Order", summary: "S", units: ["F1"] }],
        },
        [{ id: "CB1-01", order: 1, fileName: "a.case.json", jsonText: "{}\n" }]
      )
    ).rejects.toThrow(/Duplicate case order/);
  });
});
