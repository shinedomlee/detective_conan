import type {
  CarryItemRecord,
  EarnedCardRecord,
  PlayEvent,
  Profile,
  StorageExportBundle,
  StorageMetaRecord,
  VMSnapshot,
} from "@dc/core";

export interface CommitStepInput {
  snapshot: VMSnapshot;
  event?: PlayEvent;
  events?: readonly PlayEvent[];
  awardCard?: EarnedCardRecord;
  awardCards?: readonly EarnedCardRecord[];
  carryItem?: CarryItemRecord;
  carryItems?: readonly CarryItemRecord[];
}

export interface StoragePort {
  getProfile(profileId: string): Promise<Profile | null>;
  listProfiles(): Promise<Profile[]>;
  saveProfile(profile: Profile): Promise<void>;
  getSnapshot(profileId: string, caseId: string): Promise<VMSnapshot | null>;
  saveSnapshot(snapshot: VMSnapshot): Promise<void>;
  deleteSnapshot(profileId: string, caseId: string): Promise<void>;
  commitStep(input: CommitStepInput): Promise<void>;
  listEvents(profileId: string, caseId?: string): Promise<PlayEvent[]>;
  listCards(profileId: string): Promise<EarnedCardRecord[]>;
  listCarryItems(profileId: string): Promise<CarryItemRecord[]>;
  getMeta(key: string): Promise<StorageMetaRecord | null>;
  setMeta(record: StorageMetaRecord): Promise<void>;
  exportAll(nowIso?: string): Promise<StorageExportBundle>;
  importAll(bundle: unknown): Promise<void>;
}

/**
 * Serializes overlapping asynchronous storage writes so rapid user actions
 * cannot reorder snapshot updates or interleave multi-store commits.
 */
export class AsyncWriteQueue {
  private tail: Promise<unknown> = Promise.resolve();

  enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(task, task);
    this.tail = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }
}
