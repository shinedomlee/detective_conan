import {
  CarryItemRecordSchema,
  EarnedCardRecordSchema,
  PlayEventSchema,
  ProfileSchema,
  StorageExportBundleSchema,
  StorageMetaRecordSchema,
  VMSnapshotSchema,
  type CarryItemRecord,
  type EarnedCardRecord,
  type PlayEvent,
  type Profile,
  type StorageExportBundle,
  type StorageMetaRecord,
  type VMSnapshot,
} from "@dc/core";
import { AsyncWriteQueue, type CommitStepInput, type StoragePort } from "./storagePort.js";

function clone<T>(value: T): T {
  return structuredClone(value);
}

export interface MemoryStorageOptions {
  writeDelayMs?: number;
}

/**
 * In-memory test double implementing `StoragePort` with deep cloning and
 * serialized atomic commits.
 */
export class MemoryStorageAdapter implements StoragePort {
  private readonly writeQueue = new AsyncWriteQueue();
  private readonly writeDelayMs: number;
  private readonly profiles = new Map<string, Profile>();
  private readonly snapshots = new Map<string, VMSnapshot>();
  private readonly events = new Map<string, PlayEvent>();
  private readonly cards = new Map<string, EarnedCardRecord>();
  private readonly carryQueue = new Map<string, CarryItemRecord>();
  private readonly meta = new Map<string, StorageMetaRecord>();

  constructor(options: MemoryStorageOptions = {}) {
    this.writeDelayMs = options.writeDelayMs ?? 0;
  }

  private async maybeDelay(): Promise<void> {
    if (this.writeDelayMs > 0) {
      await new Promise((r) => setTimeout(r, this.writeDelayMs));
    }
  }

  private snapKey(profileId: string, caseId: string): string {
    return `${profileId}::${caseId}`;
  }

  private cardKey(profileId: string, unitId: string): string {
    return `${profileId}::${unitId}`;
  }

  async getProfile(profileId: string): Promise<Profile | null> {
    const p = this.profiles.get(profileId);
    return p ? clone(p) : null;
  }

  async listProfiles(): Promise<Profile[]> {
    return [...this.profiles.values()].map(clone);
  }

  async saveProfile(profile: Profile): Promise<void> {
    const validated = ProfileSchema.parse(profile);
    await this.writeQueue.enqueue(async () => {
      await this.maybeDelay();
      this.profiles.set(validated.id, clone(validated));
    });
  }

  async getSnapshot(profileId: string, caseId: string): Promise<VMSnapshot | null> {
    const s = this.snapshots.get(this.snapKey(profileId, caseId));
    return s ? clone(s) : null;
  }

  async saveSnapshot(snapshot: VMSnapshot): Promise<void> {
    const validated = VMSnapshotSchema.parse(snapshot);
    await this.writeQueue.enqueue(async () => {
      await this.maybeDelay();
      this.snapshots.set(this.snapKey(validated.profileId, validated.caseId), clone(validated));
    });
  }

  async deleteSnapshot(profileId: string, caseId: string): Promise<void> {
    await this.writeQueue.enqueue(async () => {
      await this.maybeDelay();
      this.snapshots.delete(this.snapKey(profileId, caseId));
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
      await this.maybeDelay();
      this.snapshots.set(this.snapKey(snapshot.profileId, snapshot.caseId), clone(snapshot));
      for (const evt of events) {
        this.events.set(evt.eventId, clone(evt));
      }
      for (const card of awardCards) {
        this.cards.set(this.cardKey(card.profileId, card.unitId), clone(card));
      }
      for (const item of carryItems) {
        this.carryQueue.set(item.id, clone(item));
      }
    });
  }

  async listEvents(profileId: string, caseId?: string): Promise<PlayEvent[]> {
    return [...this.events.values()]
      .filter((e) => e.profileId === profileId && (caseId ? e.caseId === caseId : true))
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.eventId.localeCompare(b.eventId))
      .map(clone);
  }

  async listCards(profileId: string): Promise<EarnedCardRecord[]> {
    return [...this.cards.values()].filter((c) => c.profileId === profileId).map(clone);
  }

  async listCarryItems(profileId: string): Promise<CarryItemRecord[]> {
    return [...this.carryQueue.values()].filter((q) => q.profileId === profileId).map(clone);
  }

  async getMeta(key: string): Promise<StorageMetaRecord | null> {
    const m = this.meta.get(key);
    return m ? clone(m) : null;
  }

  async setMeta(record: StorageMetaRecord): Promise<void> {
    const validated = StorageMetaRecordSchema.parse(record);
    await this.writeQueue.enqueue(async () => {
      await this.maybeDelay();
      this.meta.set(validated.key, clone(validated));
    });
  }

  async exportAll(nowIso = new Date().toISOString()): Promise<StorageExportBundle> {
    return this.writeQueue.enqueue(async () =>
      StorageExportBundleSchema.parse({
        schemaVersion: 1,
        exportedAt: nowIso,
        profiles: [...this.profiles.values()].map(clone),
        snapshots: [...this.snapshots.values()].map(clone),
        events: [...this.events.values()].map(clone),
        cards: [...this.cards.values()].map(clone),
        carryQueue: [...this.carryQueue.values()].map(clone),
        meta: [...this.meta.values()].filter((m) => m.key !== "parent_pin").map(clone),
      })
    );
  }

  async importAll(bundle: unknown): Promise<void> {
    const parsed = StorageExportBundleSchema.parse(bundle);
    await this.writeQueue.enqueue(async () => {
      const existingPin = this.meta.get("parent_pin");
      this.profiles.clear();
      this.snapshots.clear();
      this.events.clear();
      this.cards.clear();
      this.carryQueue.clear();
      this.meta.clear();

      for (const p of parsed.profiles) this.profiles.set(p.id, clone(p));
      for (const s of parsed.snapshots) {
        this.snapshots.set(this.snapKey(s.profileId, s.caseId), clone(s));
      }
      for (const e of parsed.events) this.events.set(e.eventId, clone(e));
      for (const c of parsed.cards) this.cards.set(this.cardKey(c.profileId, c.unitId), clone(c));
      for (const q of parsed.carryQueue) this.carryQueue.set(q.id, clone(q));
      for (const m of parsed.meta) {
        if (m.key === "parent_pin") continue;
        this.meta.set(m.key, clone(m));
      }
      if (existingPin) {
        this.meta.set("parent_pin", clone(existingPin));
      }
    });
  }
}
