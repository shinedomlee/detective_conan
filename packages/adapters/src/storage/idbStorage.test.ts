import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import type { PlayEvent, Profile, VMSnapshot } from "@dc/core";
import { IdbStorageAdapter } from "./idbStorage.js";
import { MemoryStorageAdapter } from "./memoryStorage.js";

function makeProfile(id = "chris"): Profile {
  return {
    id,
    name: "Chris",
    avatar: "watson",
    rank: "R1",
    createdAt: "2026-12-14T00:00:00.000Z",
    settings: { readAloud: true, textSize: "m", watsonCoPlay: true, unlockAllCases: false },
  };
}

function makeSnapshot(pc = 5): VMSnapshot {
  return {
    schemaVersion: 1,
    profileId: "chris",
    caseId: "CB1-01",
    caseVersion: "1.0.0",
    pc,
    callStack: [],
    vars: {},
    lastResult: null,
    stage: { sceneId: "gate7-morning", actors: {} },
    tools: { unlocked: ["clueBoard"], clues: ["K1"], notes: [] },
    interactionState: null,
    reputationStars: 3,
    completed: false,
    safeReturnPc: 0,
    earnedCards: [],
    carryPrompts: [],
    lastInteractionPc: null,
    activeFeedback: null,
  };
}

function makeEvent(seq: number): PlayEvent {
  return {
    eventId: `evt_${seq}`,
    profileId: "chris",
    caseId: "CB1-01",
    caseVersion: "1.0.0",
    setting: "airport",
    stepId: "bumble-statement",
    pc: 15,
    assesses: ["F1.R1.a"],
    traps: ["F1-T1"],
    status: "wrong",
    hintsUsed: 0,
    attempts: seq,
    durationMs: 1200,
    timestamp: `2026-12-14T00:00:0${seq}.000Z`,
  };
}

describe("IdbStorageAdapter & MemoryStorageAdapter", () => {
  const openAdapters: IdbStorageAdapter[] = [];

  afterEach(async () => {
    for (const adapter of openAdapters) {
      await adapter.close();
    }
    openAdapters.length = 0;
  });

  it("commits snapshot, event, earned card, and carry item atomically via idb", async () => {
    const dbName = `dc-test-${Math.random().toString(36).slice(2)}`;
    const storage = new IdbStorageAdapter({ dbName });
    openAdapters.push(storage);

    await storage.saveProfile(makeProfile());
    await storage.commitStep({
      snapshot: makeSnapshot(40),
      event: makeEvent(1),
      awardCard: {
        profileId: "chris",
        unitId: "F1",
        caseId: "CB1-01",
        earnedAt: "2026-12-14T00:01:00.000Z",
      },
      carryItem: {
        id: "chris::CB1-01::s.cb1-01.carry.001",
        profileId: "chris",
        caseId: "CB1-01",
        textKey: "s.cb1-01.carry.001",
        shownAt: "2026-12-14T00:01:00.000Z",
        discussed: false,
      },
    });

    expect((await storage.getSnapshot("chris", "CB1-01"))?.pc).toBe(40);
    expect(await storage.listEvents("chris", "CB1-01")).toHaveLength(1);
    expect(await storage.listCards("chris")).toHaveLength(1);
    expect(await storage.listCarryItems("chris")).toHaveLength(1);

    const exported = await storage.exportAll("2026-12-14T00:02:00.000Z");
    const target = new MemoryStorageAdapter();
    await target.importAll(exported);
    expect((await target.getProfile("chris"))?.name).toBe("Chris");
    expect((await target.getSnapshot("chris", "CB1-01"))?.pc).toBe(40);
    expect(await target.listEvents("chris")).toHaveLength(1);

    const idbClone = new IdbStorageAdapter({ dbName: `dc-import-${Math.random().toString(36).slice(2)}` });
    openAdapters.push(idbClone);
    await idbClone.importAll(exported);
    expect((await idbClone.getProfile("chris"))?.name).toBe("Chris");
    expect((await idbClone.getSnapshot("chris", "CB1-01"))?.pc).toBe(40);
    expect(await idbClone.listEvents("chris")).toHaveLength(1);
    expect(await idbClone.listCards("chris")).toHaveLength(1);
    expect(await idbClone.listCarryItems("chris")).toHaveLength(1);
  });

  it("rejects corrupted import bundles without clearing existing data", async () => {
    const storage = new MemoryStorageAdapter();
    await storage.saveProfile(makeProfile());

    await expect(storage.importAll({ schemaVersion: 99, profiles: [] })).rejects.toThrow();
    expect((await storage.getProfile("chris"))?.name).toBe("Chris");
  });

  it("reads and writes metadata records cleanly in both adapters", async () => {
    const dbName = `dc-meta-${Math.random().toString(36).slice(2)}`;
    const idb = new IdbStorageAdapter({ dbName });
    openAdapters.push(idb);
    const mem = new MemoryStorageAdapter();

    await idb.setMeta({ key: "active_profile", value: "chris" });
    await mem.setMeta({ key: "active_profile", value: "chris" });
    expect((await idb.getMeta("active_profile"))?.value).toBe("chris");
    expect((await mem.getMeta("active_profile"))?.value).toBe("chris");
    expect(await idb.getMeta("missing")).toBeNull();
  });

  it("excludes parent_pin from exportAll and preserves device parent_pin on importAll in both adapters", async () => {
    const idb = new IdbStorageAdapter({ dbName: `dc-pin-${Math.random().toString(36).slice(2)}` });
    openAdapters.push(idb);
    const mem = new MemoryStorageAdapter();

    const devicePin = { saltHex: "abcd1234", hashHex: "a".repeat(64), updatedAt: "2026-12-18T00:00:00.000Z" };
    const attackerPin = { saltHex: "99999999", hashHex: "f".repeat(64), updatedAt: "2026-12-18T01:00:00.000Z" };

    for (const adapter of [mem, idb]) {
      await adapter.saveProfile(makeProfile());
      await adapter.setMeta({ key: "active_profile", value: "chris" });
      await adapter.setMeta({ key: "parent_pin", value: devicePin });

      const exported = await adapter.exportAll();
      expect(exported.meta.some((m) => m.key === "parent_pin")).toBe(false);
      expect(exported.meta.some((m) => m.key === "active_profile")).toBe(true);

      // Backup with attacker PIN or no PIN must never overwrite/clear device's PIN
      await adapter.importAll({
        ...exported,
        meta: [
          ...exported.meta,
          { key: "parent_pin", value: attackerPin },
        ],
      });
      expect((await adapter.getMeta("parent_pin"))?.value).toEqual(devicePin);
    }
  });

  it("returns corrupted/incompatible IDB snapshots without throwing ZodError so caller can recover", async () => {
    const dbName = `dc-corrupt-${Math.random().toString(36).slice(2)}`;
    const storage = new IdbStorageAdapter({ dbName });
    openAdapters.push(storage);

    const db = await (storage as unknown as { getDb: () => Promise<{ put: (s: string, v: unknown) => Promise<unknown> }> }).getDb();
    await db.put("snapshots", {
      profileId: "chris",
      caseId: "CB1-01",
      caseVersion: "9.9.9",
      broken: true,
    });

    const rawSnap = await storage.getSnapshot("chris", "CB1-01");
    expect(rawSnap).not.toBeNull();
    expect((rawSnap as unknown as { broken?: boolean }).broken).toBe(true);
  });
});
