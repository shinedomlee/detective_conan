import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import {
  CarryItemRecordSchema,
  EarnedCardRecordSchema,
  PlayEventSchema,
  ProfileSchema,
  StorageExportBundleSchema,
  StorageMetaRecordSchema,
  VMSnapshotSchema,
  noopLogger,
  type CarryItemRecord,
  type EarnedCardRecord,
  type LoggerPort,
  type PlayEvent,
  type Profile,
  type StorageExportBundle,
  type StorageMetaRecord,
  type VMSnapshot,
} from "@dc/core";
import { AsyncWriteQueue, type CommitStepInput, type StoragePort } from "./storagePort.js";

export interface DetectiveConanDbSchema extends DBSchema {
  profiles: {
    key: string;
    value: Profile;
  };
  snapshots: {
    key: [string, string];
    value: VMSnapshot;
  };
  events: {
    key: string;
    value: PlayEvent;
    indexes: {
      byProfile: string;
      byCase: string;
      byTimestamp: string;
    };
  };
  cards: {
    key: [string, string];
    value: EarnedCardRecord;
  };
  carryQueue: {
    key: string;
    value: CarryItemRecord;
    indexes: {
      byProfile: string;
    };
  };
  meta: {
    key: string;
    value: StorageMetaRecord;
  };
}

export interface IdbStorageOptions {
  dbName?: string;
  logger?: LoggerPort;
}

/**
 * IndexedDB storage adapter (`idb`) using atomic multi-store `readwrite`
 * transactions and serialized write queueing (`EN-04`, `EN-06`, `EN-17`).
 */
export class IdbStorageAdapter implements StoragePort {
  private readonly dbName: string;
  private readonly logger: LoggerPort;
  private readonly writeQueue = new AsyncWriteQueue();
  private dbPromise: Promise<IDBPDatabase<DetectiveConanDbSchema>> | null = null;

  constructor(options: IdbStorageOptions = {}) {
    this.dbName = options.dbName ?? "detective-conan-db";
    this.logger = options.logger ?? noopLogger;
  }

  private getDb(): Promise<IDBPDatabase<DetectiveConanDbSchema>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<DetectiveConanDbSchema>(this.dbName, 1, {
        upgrade(db) {
          if (!db.objectStoreNames.contains("profiles")) {
            db.createObjectStore("profiles", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("snapshots")) {
            db.createObjectStore("snapshots", { keyPath: ["profileId", "caseId"] });
          }
          if (!db.objectStoreNames.contains("events")) {
            const events = db.createObjectStore("events", { keyPath: "eventId" });
            events.createIndex("byProfile", "profileId");
            events.createIndex("byCase", "caseId");
            events.createIndex("byTimestamp", "timestamp");
          }
          if (!db.objectStoreNames.contains("cards")) {
            db.createObjectStore("cards", { keyPath: ["profileId", "unitId"] });
          }
          if (!db.objectStoreNames.contains("carryQueue")) {
            const carry = db.createObjectStore("carryQueue", { keyPath: "id" });
            carry.createIndex("byProfile", "profileId");
          }
          if (!db.objectStoreNames.contains("meta")) {
            db.createObjectStore("meta", { keyPath: "key" });
          }
        },
      }).catch((err) => {
        this.dbPromise = null;
        throw err;
      });
    }
    return this.dbPromise;
  }

  async getProfile(profileId: string): Promise<Profile | null> {
    const db = await this.getDb();
    const raw = await db.get("profiles", profileId);
    return raw ? ProfileSchema.parse(raw) : null;
  }

  async listProfiles(): Promise<Profile[]> {
    const db = await this.getDb();
    const all = await db.getAll("profiles");
    return all.map((p) => ProfileSchema.parse(p));
  }

  async saveProfile(profile: Profile): Promise<void> {
    const validated = ProfileSchema.parse(profile);
    await this.writeQueue.enqueue(async () => {
      const db = await this.getDb();
      await db.put("profiles", validated);
    });
  }

  async getSnapshot(profileId: string, caseId: string): Promise<VMSnapshot | null> {
    const db = await this.getDb();
    const raw = await db.get("snapshots", [profileId, caseId]);
    if (!raw) return null;
    const parsed = VMSnapshotSchema.safeParse(raw);
    return parsed.success ? parsed.data : (raw as VMSnapshot);
  }

  async saveSnapshot(snapshot: VMSnapshot): Promise<void> {
    const validated = VMSnapshotSchema.parse(snapshot);
    await this.writeQueue.enqueue(async () => {
      const db = await this.getDb();
      await db.put("snapshots", validated);
    });
  }

  async deleteSnapshot(profileId: string, caseId: string): Promise<void> {
    await this.writeQueue.enqueue(async () => {
      const db = await this.getDb();
      await db.delete("snapshots", [profileId, caseId]);
    });
  }

  async commitStep(input: CommitStepInput): Promise<void> {
    const snapshot = VMSnapshotSchema.parse(input.snapshot);
    const events = [
      ...(input.event ? [PlayEventSchema.parse(input.event)] : []),
      ...(input.events ?? []).map((e) => PlayEventSchema.parse(e)),
    ];
    const awardCards = [
      ...(input.awardCard ? [EarnedCardRecordSchema.parse(input.awardCard)] : []),
      ...(input.awardCards ?? []).map((c) => EarnedCardRecordSchema.parse(c)),
    ];
    const carryItems = [
      ...(input.carryItem ? [CarryItemRecordSchema.parse(input.carryItem)] : []),
      ...(input.carryItems ?? []).map((q) => CarryItemRecordSchema.parse(q)),
    ];

    await this.writeQueue.enqueue(async () => {
      const db = await this.getDb();
      const tx = db.transaction(["snapshots", "events", "cards", "carryQueue"], "readwrite");
      const ops: Promise<unknown>[] = [tx.objectStore("snapshots").put(snapshot)];
      for (const evt of events) ops.push(tx.objectStore("events").put(evt));
      for (const card of awardCards) ops.push(tx.objectStore("cards").put(card));
      for (const item of carryItems) ops.push(tx.objectStore("carryQueue").put(item));
      ops.push(tx.done);
      await Promise.all(ops);
    });
  }

  async listEvents(profileId: string, caseId?: string): Promise<PlayEvent[]> {
    const db = await this.getDb();
    const rows = await db.getAllFromIndex("events", "byProfile", profileId);
    const filtered = caseId ? rows.filter((r) => r.caseId === caseId) : rows;
    return filtered.sort(
      (a, b) => a.timestamp.localeCompare(b.timestamp) || a.eventId.localeCompare(b.eventId)
    );
  }

  async listCards(profileId: string): Promise<EarnedCardRecord[]> {
    const db = await this.getDb();
    const all = await db.getAll("cards");
    return all.filter((c) => c.profileId === profileId);
  }

  async listCarryItems(profileId: string): Promise<CarryItemRecord[]> {
    const db = await this.getDb();
    return db.getAllFromIndex("carryQueue", "byProfile", profileId);
  }

  async getMeta(key: string): Promise<StorageMetaRecord | null> {
    const db = await this.getDb();
    const raw = await db.get("meta", key);
    return raw ? StorageMetaRecordSchema.parse(raw) : null;
  }

  async setMeta(record: StorageMetaRecord): Promise<void> {
    const validated = StorageMetaRecordSchema.parse(record);
    await this.writeQueue.enqueue(async () => {
      const db = await this.getDb();
      await db.put("meta", validated);
    });
  }

  async exportAll(nowIso = new Date().toISOString()): Promise<StorageExportBundle> {
    return this.writeQueue.enqueue(async () => {
      const db = await this.getDb();
      const [profiles, snapshots, events, cards, carryQueue, meta] = await Promise.all([
        db.getAll("profiles"),
        db.getAll("snapshots"),
        db.getAll("events"),
        db.getAll("cards"),
        db.getAll("carryQueue"),
        db.getAll("meta"),
      ]);
      return StorageExportBundleSchema.parse({
        schemaVersion: 1,
        exportedAt: nowIso,
        profiles,
        snapshots,
        events,
        cards,
        carryQueue,
        meta: meta.filter((m) => m.key !== "parent_pin"),
      });
    });
  }

  async importAll(bundle: unknown): Promise<void> {
    const parsed = StorageExportBundleSchema.parse(bundle);
    await this.writeQueue.enqueue(async () => {
      const db = await this.getDb();
      const tx = db.transaction(
        ["profiles", "snapshots", "events", "cards", "carryQueue", "meta"],
        "readwrite"
      );
      const existingPin = await tx.objectStore("meta").get("parent_pin");
      const ops: Promise<unknown>[] = [
        tx.objectStore("profiles").clear(),
        tx.objectStore("snapshots").clear(),
        tx.objectStore("events").clear(),
        tx.objectStore("cards").clear(),
        tx.objectStore("carryQueue").clear(),
        tx.objectStore("meta").clear(),
      ];

      for (const p of parsed.profiles) ops.push(tx.objectStore("profiles").put(p));
      for (const s of parsed.snapshots) ops.push(tx.objectStore("snapshots").put(s));
      for (const e of parsed.events) ops.push(tx.objectStore("events").put(e));
      for (const c of parsed.cards) ops.push(tx.objectStore("cards").put(c));
      for (const q of parsed.carryQueue) ops.push(tx.objectStore("carryQueue").put(q));
      for (const m of parsed.meta) {
        if (m.key === "parent_pin") continue;
        ops.push(tx.objectStore("meta").put(m));
      }
      if (existingPin !== undefined) {
        ops.push(tx.objectStore("meta").put(existingPin));
      }
      ops.push(tx.done);

      await Promise.all(ops);
      this.logger.info("storage", "Imported backup bundle into IndexedDB", {
        profiles: parsed.profiles.length,
        snapshots: parsed.snapshots.length,
        events: parsed.events.length,
      });
    });
  }

  async close(): Promise<void> {
    if (!this.dbPromise) return;
    const db = await this.dbPromise;
    db.close();
    this.dbPromise = null;
  }
}

/**
 * Requests durable storage on iPad Safari / browsers that support `StorageManager.persist` (`NF-05`).
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    return false;
  }
  return false;
}
