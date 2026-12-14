import { describe, expect, it } from "vitest";
import type { PackManifest, RuntimeRegistries, VMSnapshot } from "@dc/core";
import { buildCasebookCatalog, filterCatalogCases } from "./caseCatalog.js";

const SAMPLE_REGISTRIES: RuntimeRegistries = {
  curriculum: {
    schemaVersion: 1,
    pillars: [
      { id: "F", name: "Foundation", guide: "F.md" },
      { id: "D", name: "Deduction", guide: "D.md" },
    ],
    units: {
      F1: {
        pillar: "F",
        kidName: "See vs think",
        formalName: "Observation vs inference",
        opensAt: "R1",
        card: { rule: "Separate seen from thought.", example: "Mud on shoes vs was in garden." },
        objectives: {
          "F1.R1.a": { rank: "R1", text: "Tag Saw it, Heard it, or Thinks it" },
          "F1.R2.a": { rank: "R2", text: "Rewrite mixed statements" },
        },
        traps: {},
        patterns: {},
      },
      D1: {
        pillar: "D",
        kidName: "Rule out",
        formalName: "Elimination",
        opensAt: "R1",
        card: { rule: "Cross out impossible suspects.", example: "Wrong flight rules them out." },
        objectives: {
          "D1.R1.a": { rank: "R1", text: "Cross out impossible suspects using verified clues" },
        },
        traps: {},
        patterns: {},
      },
      D3: {
        pillar: "D",
        kidName: "Order and time",
        formalName: "Temporal ordering & alibi windows",
        opensAt: "R1",
        card: { rule: "Put events on one timeline.", example: "A before B before C." },
        objectives: {
          "D3.R1.a": { rank: "R1", text: "Order events on a timeline" },
        },
        traps: {},
        patterns: {},
      },
    },
  },
  cast: {
    schemaVersion: 1,
    actors: { watson: { id: "watson", name: "Watson", role: "mentor", poses: ["neutral"] } },
  },
  settings: {
    schemaVersion: 1,
    settings: { airport: { id: "airport", name: "Skyport Airport", scenes: ["gate7"] } },
  },
};

const SAMPLE_MANIFEST: PackManifest = {
  formatVersion: "0.1",
  packId: "CB1",
  title: "Casebook 1 — Skyport Airport",
  description: "Rank 1 mysteries",
  rank: "R1",
  setting: "airport",
  cases: [
    {
      id: "CB1-01",
      order: 1,
      file: "cb1-01.case.json",
      sha256: "a".repeat(64),
      title: "The Lost Boarding Pass",
      summary: "Red cap mystery at Gate 7",
      units: ["F1", "D1"],
      assesses: ["F1.R1.a", "D1.R1.a"],
      minutes: 12,
    },
  ],
  upcoming: [
    {
      id: "CB1-05",
      order: 5,
      title: "The Late Snack Trolley",
      summary: "Timeline puzzle",
      units: ["D3"],
      minutes: 12,
    },
  ],
};

function makeSnapshot(overrides: Partial<VMSnapshot> = {}): VMSnapshot {
  return {
    schemaVersion: 1,
    profileId: "chris",
    caseId: "CB1-01",
    caseVersion: "0.1.0",
    pc: 4,
    callStack: [],
    vars: {},
    lastResult: null,
    stage: { sceneId: "gate7", actors: {} },
    tools: { unlocked: ["clueBoard"], clues: ["K1"], notes: [] },
    interactionState: null,
    reputationStars: 2,
    completed: false,
    safeReturnPc: 0,
    earnedCards: [],
    carryPrompts: [],
    lastInteractionPc: null,
    activeFeedback: null,
    ...overrides,
  };
}

describe("buildCasebookCatalog & filterCatalogCases", () => {
  it("merges playable & upcoming cases in order and resolves curriculum topics & objectives", () => {
    const view = buildCasebookCatalog({
      manifest: SAMPLE_MANIFEST,
      registries: SAMPLE_REGISTRIES,
      snapshots: new Map(),
      earnedCards: [],
    });

    expect(view.title).toBe("Casebook 1 — Skyport Airport");
    expect(view.settingLabel).toBe("Skyport Airport");
    expect(view.playableCount).toBe(1);
    expect(view.totalCount).toBe(2);
    expect(view.completedCount).toBe(0);
    expect(view.resumeCaseId).toBe("CB1-01");

    const c1 = view.cases[0]!;
    expect(c1.id).toBe("CB1-01");
    expect(c1.status).toBe("new");
    expect(c1.playable).toBe(true);
    expect(c1.topics.map((t) => `${t.unitId}:${t.kidName}`)).toEqual([
      "F1:See vs think",
      "D1:Rule out",
    ]);
    expect(c1.topics[0]?.objectives).toEqual(["Tag Saw it, Heard it, or Thinks it"]);

    const c5 = view.cases[1]!;
    expect(c5.status).toBe("coming_soon");
    expect(c5.playable).toBe(false);
    expect(c5.topics[0]?.formalName).toBe("Temporal ordering & alibi windows");

    expect(view.pillars).toEqual([
      { id: "F", name: "Foundation", caseCount: 1 },
      { id: "D", name: "Deduction", caseCount: 2 },
    ]);
  });

  it("tracks in_progress and completed snapshots plus earned cards count", () => {
    const inProgress = buildCasebookCatalog({
      manifest: SAMPLE_MANIFEST,
      registries: SAMPLE_REGISTRIES,
      snapshots: new Map([["CB1-01", makeSnapshot({ completed: false, reputationStars: 2 })]]),
      earnedCards: [],
    });
    expect(inProgress.cases[0]?.status).toBe("in_progress");
    expect(inProgress.cases[0]?.stars).toBe(2);
    expect(inProgress.cases[0]?.cluesFound).toBe(1);
    expect(inProgress.completedCount).toBe(0);

    const solved = buildCasebookCatalog({
      manifest: SAMPLE_MANIFEST,
      registries: SAMPLE_REGISTRIES,
      snapshots: new Map([
        ["CB1-01", makeSnapshot({ completed: true, reputationStars: 3, earnedCards: ["F1"] })],
      ]),
      earnedCards: [
        { profileId: "chris", unitId: "F1", caseId: "CB1-01", earnedAt: "2026-12-14T00:00:00Z" },
      ],
    });
    expect(solved.cases[0]?.status).toBe("completed");
    expect(solved.completedCount).toBe(1);
    expect(solved.earnedCardsCount).toBe(1);
  });

  it("filters cases by pillar cleanly", () => {
    const view = buildCasebookCatalog({
      manifest: SAMPLE_MANIFEST,
      registries: SAMPLE_REGISTRIES,
      snapshots: new Map(),
      earnedCards: [],
    });

    expect(filterCatalogCases(view.cases, "all").map((c) => c.id)).toEqual(["CB1-01", "CB1-05"]);
    expect(filterCatalogCases(view.cases, "F").map((c) => c.id)).toEqual(["CB1-01"]);
    expect(filterCatalogCases(view.cases, "D").map((c) => c.id)).toEqual(["CB1-01", "CB1-05"]);
  });

  it("handles legacy M1 manifests without optional metadata, deduplicates unitIds, and matches manifest.rank", () => {
    const legacyManifest: PackManifest = {
      formatVersion: "0.1",
      packId: "LEGACY",
      title: "Legacy Pack",
      rank: "R2",
      setting: "airport",
      cases: [
        {
          id: "LEG-01",
          order: 1,
          file: "leg-01.case.json",
          sha256: "b".repeat(64),
        },
        {
          id: "LEG-02",
          order: 2,
          file: "leg-02.case.json",
          sha256: "c".repeat(64),
          units: ["F1", "F1"],
        },
      ],
    };

    const view = buildCasebookCatalog({
      manifest: legacyManifest,
      registries: SAMPLE_REGISTRIES,
      snapshots: new Map(),
      earnedCards: [],
    });

    expect(view.description).toBe("R2 reasoning mysteries at Skyport Airport");
    expect(view.cases[0]).toMatchObject({
      id: "LEG-01",
      title: "LEG-01",
      minutes: 12,
      topics: [],
      status: "new",
    });
    expect(view.cases[1]?.topics).toHaveLength(1);
    expect(view.cases[1]?.topics[0]?.objectives).toEqual(["Rewrite mixed statements"]);
  });
});
