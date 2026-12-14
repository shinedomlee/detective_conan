import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
import type { PlayEvent, VMSnapshot } from "@dc/core";
import { IdbStorageAdapter } from "./storage/idbStorage.js";
import { MemoryStorageAdapter } from "./storage/memoryStorage.js";
import { WebSpeechAdapter, type SpeechSynthesisLike, type SpeechUtteranceLike } from "./speech/webSpeech.js";

function makeSnapshot(pc: number): VMSnapshot {
  return {
    schemaVersion: 1,
    profileId: "chris",
    caseId: "CB1-01",
    caseVersion: "1.0.0",
    pc,
    callStack: [],
    vars: { step: pc },
    lastResult: null,
    stage: { sceneId: "gate7-morning", actors: {} },
    tools: { unlocked: ["clueBoard"], clues: [], notes: [] },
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
    eventId: `conc_evt_${seq}`,
    profileId: "chris",
    caseId: "CB1-01",
    caseVersion: "1.0.0",
    setting: "airport",
    stepId: "bumble-statement",
    pc: seq,
    assesses: ["F1.R1.a"],
    traps: [],
    status: "correct",
    hintsUsed: 0,
    attempts: seq,
    durationMs: 100,
    timestamp: `2026-12-14T00:00:${String(seq).padStart(2, "0")}.000Z`,
  };
}

describe("Concurrency & Race Protection Tests", () => {
  it("preserves exact final snapshot and zero lost events across 25 overlapping commits", async () => {
    const mem = new MemoryStorageAdapter({ writeDelayMs: 2 });
    const dbName = `dc-conc-${Math.random().toString(36).slice(2)}`;
    const idb = new IdbStorageAdapter({ dbName });

    try {
      const memPromises = Array.from({ length: 25 }, (_, i) =>
        mem.commitStep({ snapshot: makeSnapshot(i + 1), event: makeEvent(i + 1) })
      );
      const idbPromises = Array.from({ length: 25 }, (_, i) =>
        idb.commitStep({ snapshot: makeSnapshot(i + 1), event: makeEvent(i + 1) })
      );

      await Promise.all([...memPromises, ...idbPromises]);

      expect((await mem.getSnapshot("chris", "CB1-01"))?.pc).toBe(25);
      expect(await mem.listEvents("chris")).toHaveLength(25);
      expect((await idb.getSnapshot("chris", "CB1-01"))?.pc).toBe(25);
      expect(await idb.listEvents("chris")).toHaveLength(25);
    } finally {
      await idb.close();
    }
  });

  it("drops stale queued utterances under rapid 20x speech bursts", () => {
    vi.useFakeTimers();
    const spokenTexts: string[] = [];
    const synth: SpeechSynthesisLike = {
      getVoices: () => [],
      cancel: () => {},
      speak: (utt) => {
        spokenTexts.push(utt.text);
      },
    };
    const makeUtt = (text: string): SpeechUtteranceLike => ({
      text,
      lang: "en-US",
      rate: 1,
      pitch: 1,
      volume: 1,
      voice: null,
      onstart: null,
      onend: null,
      onerror: null,
    });

    const adapter = new WebSpeechAdapter({
      synthesis: synth,
      createUtterance: makeUtt,
      delayMs: 30,
    });

    for (let i = 1; i <= 20; i++) {
      adapter.speak(`Line ${i}`);
      vi.advanceTimersByTime(5);
    }

    vi.advanceTimersByTime(35);
    expect(spokenTexts).toEqual(["Line 20"]);
    vi.useRealTimers();
  });
});

