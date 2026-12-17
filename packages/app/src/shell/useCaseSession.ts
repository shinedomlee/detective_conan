import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ParentPinRecordSchema,
  PlaytestNoteRecordSchema,
  RingBufferLogger,
  VMSnapshotSchema,
  getTeachingPolicy,
  type CarryItemRecord,
  type CaseProgramV1,
  type EarnedCardRecord,
  type LogEntry,
  type PackCatalogEntry,
  type PackManifest,
  type ParentPinRecord,
  type PlayEvent,
  type PlaytestNoteRecord,
  type Profile,
  type RuntimeRegistries,
  type VMSnapshot,
} from "@dc/core";
import { exportEventsToCsv, initVM, reduceVM, type VMAction, type VMEffect } from "@dc/engine";
import {
  IdbStorageAdapter,
  PackLoadError,
  WebSpeechAdapter,
  createParentPinRecord,
  loadPackCatalog,
  loadPackManifest,
  loadRuntimeRegistries,
  loadVerifiedCaseProgram,
  requestPersistentStorage,
  verifyParentPin,
  type SpeechPort,
  type StoragePort,
} from "@dc/adapters";
import { AVAILABLE_COMPONENTS } from "../host/componentRegistry.js";

const DEFAULT_PROFILE_ID = "chris";

export interface UseCaseSessionDeps {
  storage?: StoragePort;
  speech?: SpeechPort;
  packCatalogUrl?: string;
  packManifestUrl?: string;
  packBaseUrl?: string;
  registriesUrl?: string;
}

export type SessionLoadState =
  | { status: "loading" }
  | { status: "error"; code: string; message: string; canReturnToCasebook: boolean }
  | {
      status: "welcome";
      profile: Profile;
      manifest: PackManifest;
      registries: RuntimeRegistries;
      snapshotsByCaseId: Record<string, VMSnapshot>;
      earnedCards: EarnedCardRecord[];
    }
  | {
      status: "ready";
      profile: Profile;
      manifest: PackManifest;
      registries: RuntimeRegistries;
      program: CaseProgramV1;
      snapshot: VMSnapshot;
      events: PlayEvent[];
    };

function readRequestedCaseId(): string | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("case");
  return raw && raw.trim().length > 0 ? raw.trim() : null;
}

function updateBrowserCaseParam(caseId: string | null): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (caseId) {
    url.searchParams.set("case", caseId);
  } else {
    url.searchParams.delete("case");
  }
  window.history.pushState({ caseId }, "", `${url.pathname}${url.search}${url.hash}`);
}

async function loadCatalogProgress(
  storage: StoragePort,
  profileId: string,
  manifest: PackManifest
): Promise<{ snapshotsByCaseId: Record<string, VMSnapshot>; earnedCards: EarnedCardRecord[] }> {
  const [snapList, earnedCards] = await Promise.all([
    Promise.all(manifest.cases.map((c) => storage.getSnapshot(profileId, c.id))),
    storage.listCards(profileId),
  ]);
  const snapshotsByCaseId: Record<string, VMSnapshot> = {};
  manifest.cases.forEach((c, idx) => {
    const raw = snapList[idx];
    if (!raw) return;
    const parsed = VMSnapshotSchema.safeParse(raw);
    if (parsed.success) {
      snapshotsByCaseId[c.id] = parsed.data;
    }
  });
  return { snapshotsByCaseId, earnedCards };
}

function makeDefaultProfile(): Profile {
  return {
    id: DEFAULT_PROFILE_ID,
    name: "Chris",
    avatar: "watson",
    rank: "R1",
    createdAt: new Date().toISOString(),
    settings: { readAloud: true, textSize: "m", sessionReminderMinutes: 20, watsonCoPlay: true },
  };
}

const META_ACTIVE_PROFILE = "active_profile";
const META_PARENT_PIN = "parent_pin";
const META_PLAYTEST_NOTES = "playtest_notes";

function parsePlaytestNotesValue(value: unknown): PlaytestNoteRecord[] {
  const parsed = PlaytestNoteRecordSchema.array().safeParse(value);
  return parsed.success ? parsed.data : [];
}

async function loadParentData(
  storage: StoragePort,
  profileId: string
): Promise<{
  profiles: Profile[];
  allEvents: PlayEvent[];
  carryItems: CarryItemRecord[];
  parentPinRecord: ParentPinRecord | null;
  playtestNotes: PlaytestNoteRecord[];
}> {
  const [profiles, allEvents, carryItems, pinMeta, notesMeta] = await Promise.all([
    storage.listProfiles(),
    storage.listEvents(profileId),
    storage.listCarryItems(profileId),
    storage.getMeta(META_PARENT_PIN),
    storage.getMeta(META_PLAYTEST_NOTES),
  ]);
  const pinParsed = pinMeta ? ParentPinRecordSchema.safeParse(pinMeta.value) : null;
  return {
    profiles,
    allEvents,
    carryItems,
    parentPinRecord: pinParsed?.success ? pinParsed.data : null,
    playtestNotes: notesMeta ? parsePlaytestNotesValue(notesMeta.value) : [],
  };
}

export function useCaseSession(deps: UseCaseSessionDeps = {}) {
  const loggerRef = useRef<RingBufferLogger | null>(null);
  if (!loggerRef.current) {
    loggerRef.current = new RingBufferLogger({ capacity: 500 });
  }
  const logger = loggerRef.current;

  const storageRef = useRef<StoragePort | null>(null);
  if (!storageRef.current) {
    storageRef.current = deps.storage ?? new IdbStorageAdapter({ logger });
  }
  const storage = storageRef.current;

  const speechRef = useRef<SpeechPort | null>(null);
  if (!speechRef.current) {
    speechRef.current = deps.speech ?? new WebSpeechAdapter();
  }
  const speech = speechRef.current;

  const [session, setSession] = useState<SessionLoadState>({ status: "loading" });
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [logs, setLogs] = useState<readonly LogEntry[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const [resetNonce, setResetNonce] = useState(0);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [allEvents, setAllEvents] = useState<PlayEvent[]>([]);
  const [carryItems, setCarryItems] = useState<CarryItemRecord[]>([]);
  const [parentPinRecord, setParentPinRecord] = useState<ParentPinRecord | null>(null);
  const [playtestNotes, setPlaytestNotes] = useState<PlaytestNoteRecord[]>([]);
  const [catalogPacks, setCatalogPacks] = useState<PackCatalogEntry[]>([]);
  const [sessionReminderDue, setSessionReminderDue] = useState(false);
  const sessionStartMsRef = useRef<number>(Date.now());

  const sessionRef = useRef<SessionLoadState>(session);
  sessionRef.current = session;

  const pendingDraftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDraftSnapshotRef = useRef<VMSnapshot | null>(null);
  const programCacheRef = useRef<Map<string, CaseProgramV1>>(new Map());
  const cachedMetaRef = useRef<{
    profile: Profile;
    manifest: PackManifest;
    registries: RuntimeRegistries;
    catalogPacks: PackCatalogEntry[];
    manifestsByPackId: Map<string, PackManifest>;
    baseUrlByPackId: Map<string, string>;
  } | null>(null);
  const eventCounterRef = useRef(0);
  const restartingRef = useRef(false);
  const navSeqRef = useRef(0);

  const syncLogs = useCallback(() => {
    setLogs(logger.entries());
  }, [logger]);

  const reportStorageError = useCallback(
    (contextLabel: string, err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error("storage", `${contextLabel}: ${msg}`);
      setStorageWarning(`Could not save locally (${msg}). Progress stays in this tab until retried.`);
      syncLogs();
    },
    [logger, syncLogs]
  );

  const flushPendingDraft = useCallback(async () => {
    if (pendingDraftTimerRef.current !== null) {
      globalThis.clearTimeout(pendingDraftTimerRef.current);
      pendingDraftTimerRef.current = null;
    }
    const snap = pendingDraftSnapshotRef.current;
    pendingDraftSnapshotRef.current = null;
    if (snap) {
      try {
        await storage.saveSnapshot(snap);
      } catch (err) {
        reportStorageError("Draft save failed", err);
      }
    }
  }, [reportStorageError, storage]);

  useEffect(() => {
    const unsub = speech.subscribe(setIsSpeaking);
    return unsub;
  }, [speech]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        void flushPendingDraft();
      }
    };
    const handlePageHide = () => {
      void flushPendingDraft();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [flushPendingDraft]);

  const buildReadyCaseState = useCallback(
    async (
      caseId: string,
      profile: Profile,
      manifest: PackManifest,
      registries: RuntimeRegistries
    ): Promise<SessionLoadState> => {
      const entry = manifest.cases.find((c) => c.id === caseId);
      if (!entry) {
        throw new PackLoadError(
          "INVALID_MANIFEST",
          `Case '${caseId}' was not found in pack '${manifest.packId}'.`
        );
      }

      const base = import.meta.env.BASE_URL.endsWith("/")
        ? import.meta.env.BASE_URL
        : `${import.meta.env.BASE_URL}/`;
      const baseUrl =
        deps.packBaseUrl ??
        cachedMetaRef.current?.baseUrlByPackId.get(manifest.packId) ??
        `${base}packs/cb1-airport`;

      let program = programCacheRef.current.get(entry.id);
      if (!program) {
        program = await loadVerifiedCaseProgram({
          baseUrl,
          entry,
          availableComponents: AVAILABLE_COMPONENTS,
        });
        programCacheRef.current.set(entry.id, program);
      }

      const existingSnapshot = await storage.getSnapshot(profile.id, program.header.id);
      let snapshot: VMSnapshot;
      if (existingSnapshot && existingSnapshot.caseVersion === program.header.version) {
        snapshot = VMSnapshotSchema.parse(existingSnapshot);
      } else {
        snapshot = initVM({
          profileId: profile.id,
          program,
          policy: getTeachingPolicy(program.header.rank),
          deps: { logger },
        }).state;
        await storage.saveSnapshot(snapshot);
      }

      const events = await storage.listEvents(profile.id, program.header.id);

      return {
        status: "ready",
        profile,
        manifest,
        registries,
        program,
        snapshot,
        events,
      };
    },
    [deps.packBaseUrl, logger, storage]
  );

  useEffect(() => {
    let cancelled = false;
    const base = import.meta.env.BASE_URL.endsWith("/")
      ? import.meta.env.BASE_URL
      : `${import.meta.env.BASE_URL}/`;
    const catalogUrl = deps.packCatalogUrl ?? `${base}packs/index.json`;
    const registriesUrl = deps.registriesUrl ?? `${base}registries/registries.json`;

    async function boot() {
      const seq = ++navSeqRef.current;
      try {
        void requestPersistentStorage();
        const registries = await loadRuntimeRegistries(registriesUrl);

        let loadedCatalogPacks: PackCatalogEntry[] = [];
        const manifestsByPackId = new Map<string, PackManifest>();
        const baseUrlByPackId = new Map<string, string>();

        if (deps.packManifestUrl) {
          const singleManifest = await loadPackManifest(deps.packManifestUrl);
          manifestsByPackId.set(singleManifest.packId, singleManifest);
          const singleBase = deps.packBaseUrl ?? deps.packManifestUrl.replace(/\/pack\.json$/, "");
          baseUrlByPackId.set(singleManifest.packId, singleBase);
          loadedCatalogPacks = [
            {
              packId: singleManifest.packId,
              title: singleManifest.title,
              ...(singleManifest.description !== undefined ? { description: singleManifest.description } : {}),
              rank: singleManifest.rank,
              setting: singleManifest.setting,
              kind: singleManifest.kind ?? "story",
              manifestUrl: deps.packManifestUrl,
              baseUrl: singleBase,
              caseCount: singleManifest.cases.length,
            },
          ];
        } else {
          const catalog = await loadPackCatalog(catalogUrl);
          if (catalog.packs.length === 0) {
            throw new PackLoadError("INVALID_MANIFEST", "Pack catalog contains no packs.");
          }
          const loadedManifests = await Promise.all(
            catalog.packs.map((entry) => {
              const resolvedUrl = entry.manifestUrl.startsWith("/")
                ? entry.manifestUrl
                : `${base}${entry.manifestUrl}`;
              return loadPackManifest(resolvedUrl);
            })
          );
          loadedCatalogPacks = catalog.packs;
          catalog.packs.forEach((entry, idx) => {
            const loadedManifest = loadedManifests[idx]!;
            manifestsByPackId.set(loadedManifest.packId, loadedManifest);
            const resolvedBase = entry.baseUrl.startsWith("/") ? entry.baseUrl : `${base}${entry.baseUrl}`;
            baseUrlByPackId.set(loadedManifest.packId, resolvedBase);
          });
        }

        const defaultManifest =
          manifestsByPackId.get("CB1") ??
          loadedCatalogPacks
            .filter((p) => p.kind !== "check")
            .map((p) => manifestsByPackId.get(p.packId))
            .find((m): m is PackManifest => Boolean(m)) ??
          [...manifestsByPackId.values()][0];

        if (!defaultManifest || defaultManifest.cases.length === 0) {
          throw new PackLoadError("INVALID_MANIFEST", "Pack contains no cases.");
        }

        let allProfiles = await storage.listProfiles();
        if (allProfiles.length === 0) {
          const def = makeDefaultProfile();
          await storage.saveProfile(def);
          allProfiles = [def];
        }
        const activeMeta = await storage.getMeta(META_ACTIVE_PROFILE);
        const requestedProfileId = typeof activeMeta?.value === "string" ? activeMeta.value : DEFAULT_PROFILE_ID;
        const profile =
          allProfiles.find((p) => p.id === requestedProfileId) ??
          allProfiles.find((p) => p.id === DEFAULT_PROFILE_ID) ??
          allProfiles[0]!;

        const parentData = await loadParentData(storage, profile.id);
        if (cancelled) return;
        setProfiles(parentData.profiles.length > 0 ? parentData.profiles : allProfiles);
        setAllEvents(parentData.allEvents);
        setCarryItems(parentData.carryItems);
        setParentPinRecord(parentData.parentPinRecord);
        setPlaytestNotes(parentData.playtestNotes);
        setCatalogPacks(loadedCatalogPacks);

        const requestedCaseId = readRequestedCaseId();
        let activeManifest = defaultManifest;
        if (requestedCaseId) {
          const owningManifest = [...manifestsByPackId.values()].find((m) =>
            m.cases.some((c) => c.id === requestedCaseId)
          );
          if (owningManifest) {
            activeManifest = owningManifest;
          }
        }

        cachedMetaRef.current = {
          profile,
          manifest: activeManifest,
          registries,
          catalogPacks: loadedCatalogPacks,
          manifestsByPackId,
          baseUrlByPackId,
        };

        let initialState: SessionLoadState;
        if (requestedCaseId && activeManifest.cases.some((c) => c.id === requestedCaseId)) {
          initialState = await buildReadyCaseState(requestedCaseId, profile, activeManifest, registries);
        } else {
          const progress = await loadCatalogProgress(storage, profile.id, activeManifest);
          initialState = {
            status: "welcome",
            profile,
            manifest: activeManifest,
            registries,
            snapshotsByCaseId: progress.snapshotsByCaseId,
            earnedCards: progress.earnedCards,
          };
        }

        if (cancelled || seq !== navSeqRef.current) return;
        sessionRef.current = initialState;
        setSession(initialState);
        syncLogs();
      } catch (err) {
        if (cancelled || seq !== navSeqRef.current) return;
        const code = err instanceof PackLoadError ? err.code : "LOAD_FAILED";
        const message = err instanceof Error ? err.message : String(err);
        logger.error("loader", message, { code });
        syncLogs();
        setSession({
          status: "error",
          code,
          message,
          canReturnToCasebook: cachedMetaRef.current !== null,
        });
      }
    }

    const handlePopState = () => {
      void (async () => {
        const meta = cachedMetaRef.current;
        if (!meta) return;
        const seq = ++navSeqRef.current;
        speech.cancel();
        await flushPendingDraft();
        if (cancelled || seq !== navSeqRef.current) return;

        const requestedCaseId = readRequestedCaseId();
        try {
          const owningManifest = requestedCaseId
            ? [...meta.manifestsByPackId.values()].find((m) =>
                m.cases.some((c) => c.id === requestedCaseId)
              )
            : undefined;
          if (requestedCaseId && owningManifest) {
            cachedMetaRef.current = { ...meta, manifest: owningManifest };
            const nextState = await buildReadyCaseState(
              requestedCaseId,
              meta.profile,
              owningManifest,
              meta.registries
            );
            if (cancelled || seq !== navSeqRef.current) return;
            sessionRef.current = nextState;
            setSession(nextState);
            setResetNonce((n) => n + 1);
          } else {
            const progress = await loadCatalogProgress(storage, meta.profile.id, meta.manifest);
            if (cancelled || seq !== navSeqRef.current) return;
            const nextState: SessionLoadState = {
              status: "welcome",
              profile: meta.profile,
              manifest: meta.manifest,
              registries: meta.registries,
              snapshotsByCaseId: progress.snapshotsByCaseId,
              earnedCards: progress.earnedCards,
            };
            sessionRef.current = nextState;
            setSession(nextState);
          }
          syncLogs();
        } catch (err) {
          if (cancelled || seq !== navSeqRef.current) return;
          const code = err instanceof PackLoadError ? err.code : "LOAD_FAILED";
          const message = err instanceof Error ? err.message : String(err);
          logger.error("loader", message, { code });
          syncLogs();
          setSession({
            status: "error",
            code,
            message,
            canReturnToCasebook: true,
          });
        }
      })();
    };

    window.addEventListener("popstate", handlePopState);
    void boot();
    return () => {
      cancelled = true;
      window.removeEventListener("popstate", handlePopState);
    };
  }, [buildReadyCaseState, deps.packBaseUrl, deps.packCatalogUrl, deps.packManifestUrl, deps.registriesUrl, flushPendingDraft, logger, speech, storage, syncLogs]);

  const unlockSpeech = useCallback(() => {
    speech.unlock();
  }, [speech]);

  const speakManual = useCallback(
    (text: string) => {
      speech.unlock();
      speech.speak(text);
    },
    [speech]
  );

  const applyEffects = useCallback(
    async (
      nextSnapshot: VMSnapshot,
      effects: readonly VMEffect[],
      program: CaseProgramV1,
      registries: RuntimeRegistries,
      profile: Profile,
      persistMode: "immediate" | "debounced"
    ) => {
      const resolveStr = (k: string) => program.strings[k] ?? k;
      const eventsToCommit: PlayEvent[] = [];
      const cardsToAward: { profileId: string; unitId: string; caseId: string; earnedAt: string }[] = [];
      const carriesToEnqueue: CarryItemRecord[] = [];

      for (const eff of effects) {
        if (eff.type === "SPEAK") {
          if (profile.settings.readAloud) {
            const voiceHint = eff.actor ? registries.cast.actors[eff.actor]?.voiceHint : undefined;
            speech.speak(resolveStr(eff.textKey), voiceHint ? { voiceHint } : undefined);
          }
        } else if (eff.type === "EMIT_EVENT") {
          eventsToCommit.push(eff.event);
        } else if (eff.type === "AWARD_CARD") {
          cardsToAward.push({
            profileId: profile.id,
            unitId: eff.unitId,
            caseId: eff.caseId,
            earnedAt: new Date().toISOString(),
          });
        } else if (eff.type === "ENQUEUE_CARRY") {
          carriesToEnqueue.push({
            id: `${profile.id}::${eff.caseId}::${eff.textKey}`,
            profileId: profile.id,
            caseId: eff.caseId,
            textKey: eff.textKey,
            text: resolveStr(eff.textKey),
            shownAt: new Date().toISOString(),
            discussed: false,
          });
        }
      }

      if (eventsToCommit.length > 0) {
        setAllEvents((prev) => [...prev, ...eventsToCommit]);
        setSession((prev) =>
          prev.status === "ready"
            ? { ...prev, events: [...prev.events, ...eventsToCommit] }
            : prev
        );
      }
      if (carriesToEnqueue.length > 0) {
        setCarryItems((prev) => {
          const existingIds = new Set(prev.map((q) => q.id));
          return [...prev, ...carriesToEnqueue.filter((q) => !existingIds.has(q.id))];
        });
      }

      if (
        persistMode === "debounced" &&
        eventsToCommit.length === 0 &&
        cardsToAward.length === 0 &&
        carriesToEnqueue.length === 0
      ) {
        pendingDraftSnapshotRef.current = nextSnapshot;
        if (pendingDraftTimerRef.current !== null) {
          globalThis.clearTimeout(pendingDraftTimerRef.current);
        }
        pendingDraftTimerRef.current = globalThis.setTimeout(() => {
          void flushPendingDraft();
        }, 60);
        return;
      }

      // Cancel any pending debounced draft before writing authoritative newer state
      if (pendingDraftTimerRef.current !== null) {
        globalThis.clearTimeout(pendingDraftTimerRef.current);
        pendingDraftTimerRef.current = null;
      }
      pendingDraftSnapshotRef.current = null;

      try {
        await storage.commitStep({
          snapshot: nextSnapshot,
          ...(eventsToCommit.length > 0 ? { events: eventsToCommit } : {}),
          ...(cardsToAward.length > 0 ? { awardCards: cardsToAward } : {}),
          ...(carriesToEnqueue.length > 0 ? { carryItems: carriesToEnqueue } : {}),
        });
      } catch (err) {
        reportStorageError("Step persistence failed", err);
      }
    },
    [flushPendingDraft, reportStorageError, speech, storage]
  );

  const dispatchAction = useCallback(
    (action: VMAction) => {
      if (restartingRef.current) return;
      const cur = sessionRef.current;
      if (cur.status !== "ready") return;
      speech.unlock();

      const policy = getTeachingPolicy(cur.program.header.rank);
      const result = reduceVM(cur.snapshot, action, cur.program, policy, {
        logger,
        nextEventId: () => {
          eventCounterRef.current += 1;
          return `evt_${cur.snapshot.caseId}_${Date.now()}_${String(eventCounterRef.current).padStart(6, "0")}`;
        },
      });

      const nextSession: SessionLoadState = {
        ...cur,
        snapshot: result.state,
      };
      sessionRef.current = nextSession;
      setSession(nextSession);

      if (
        action.type === "REPLAY_LAST_INTERACTION" ||
        action.type === "RECOVER_TO_SAFE_PC" ||
        action.type === "JUMP_TO_LABEL"
      ) {
        setResetNonce((n) => n + 1);
      }

      const persistMode = action.type === "UPDATE_DRAFT" ? "debounced" : "immediate";
      void applyEffects(
        result.state,
        result.effects,
        cur.program,
        cur.registries,
        cur.profile,
        persistMode
      );
      syncLogs();
    },
    [applyEffects, logger, speech, syncLogs]
  );

  const toggleReadAloud = useCallback(() => {
    const cur = sessionRef.current;
    if (cur.status !== "ready" && cur.status !== "welcome") return;
    speech.unlock();
    const nextReadAloud = !cur.profile.settings.readAloud;
    if (!nextReadAloud) {
      speech.cancel();
    }
    const nextProfile: Profile = {
      ...cur.profile,
      settings: { ...cur.profile.settings, readAloud: nextReadAloud },
    };
    if (cachedMetaRef.current) {
      cachedMetaRef.current = { ...cachedMetaRef.current, profile: nextProfile };
    }
    setProfiles((prev) => prev.map((p) => (p.id === nextProfile.id ? nextProfile : p)));
    const nextState: SessionLoadState = { ...cur, profile: nextProfile };
    sessionRef.current = nextState;
    setSession(nextState);
    storage.saveProfile(nextProfile).catch((err) => reportStorageError("Settings save failed", err));
  }, [reportStorageError, speech, storage]);

  const setTextSize = useCallback(
    (textSize: "s" | "m" | "l") => {
      const cur = sessionRef.current;
      if (cur.status !== "ready" && cur.status !== "welcome") return;
      const nextProfile: Profile = {
        ...cur.profile,
        settings: { ...cur.profile.settings, textSize },
      };
      if (cachedMetaRef.current) {
        cachedMetaRef.current = { ...cachedMetaRef.current, profile: nextProfile };
      }
      setProfiles((prev) => prev.map((p) => (p.id === nextProfile.id ? nextProfile : p)));
      const nextState: SessionLoadState = { ...cur, profile: nextProfile };
      sessionRef.current = nextState;
      setSession(nextState);
      storage.saveProfile(nextProfile).catch((err) => reportStorageError("Text size save failed", err));
    },
    [reportStorageError, storage]
  );

  const openCase = useCallback(
    async (caseId: string) => {
      const meta = cachedMetaRef.current;
      if (!meta) return;
      const owningManifest = [...meta.manifestsByPackId.values()].find((m) =>
        m.cases.some((c) => c.id === caseId)
      );
      if (!owningManifest) return;

      const seq = ++navSeqRef.current;
      try {
        speech.unlock();
        speech.cancel();
        await flushPendingDraft();
        if (seq !== navSeqRef.current) return;

        cachedMetaRef.current = { ...meta, manifest: owningManifest };
        const nextState = await buildReadyCaseState(
          caseId,
          meta.profile,
          owningManifest,
          meta.registries
        );
        if (seq !== navSeqRef.current) return;
        updateBrowserCaseParam(caseId);
        sessionRef.current = nextState;
        setSession(nextState);
        setResetNonce((n) => n + 1);
        syncLogs();
      } catch (err) {
        if (seq !== navSeqRef.current) return;
        const code = err instanceof PackLoadError ? err.code : "LOAD_FAILED";
        const message = err instanceof Error ? err.message : String(err);
        logger.error("loader", message, { code });
        syncLogs();
        setSession({
          status: "error",
          code,
          message,
          canReturnToCasebook: true,
        });
      }
    },
    [buildReadyCaseState, flushPendingDraft, logger, speech, syncLogs]
  );

  const returnToWelcome = useCallback(async () => {
    const meta = cachedMetaRef.current;
    if (!meta) return;
    const seq = ++navSeqRef.current;
    try {
      speech.cancel();
      await flushPendingDraft();
      if (seq !== navSeqRef.current) return;
      const progress = await loadCatalogProgress(storage, meta.profile.id, meta.manifest);
      if (seq !== navSeqRef.current) return;
      updateBrowserCaseParam(null);
      const nextState: SessionLoadState = {
        status: "welcome",
        profile: meta.profile,
        manifest: meta.manifest,
        registries: meta.registries,
        snapshotsByCaseId: progress.snapshotsByCaseId,
        earnedCards: progress.earnedCards,
      };
      sessionRef.current = nextState;
      setSession(nextState);
      syncLogs();
    } catch (err) {
      if (seq !== navSeqRef.current) return;
      reportStorageError("Return to Casebook failed", err);
    }
  }, [flushPendingDraft, reportStorageError, speech, storage, syncLogs]);

  const restartCase = useCallback(async () => {
    if (restartingRef.current) return;
    const cur = sessionRef.current;
    if (cur.status !== "ready") return;
    restartingRef.current = true;
    try {
      speech.cancel();
      await flushPendingDraft();
      const policy = getTeachingPolicy(cur.program.header.rank);
      const initRes = initVM({
        profileId: cur.profile.id,
        program: cur.program,
        policy,
        deps: { logger },
      });
      await storage.saveSnapshot(initRes.state);
      const nextState: SessionLoadState = {
        ...cur,
        snapshot: initRes.state,
      };
      sessionRef.current = nextState;
      setSession(nextState);
      setResetNonce((n) => n + 1);
    } catch (err) {
      reportStorageError("Case restart failed", err);
    } finally {
      restartingRef.current = false;
    }
  }, [flushPendingDraft, logger, reportStorageError, speech, storage]);

  const selectPack = useCallback(
    async (packId: string) => {
      const meta = cachedMetaRef.current;
      if (!meta) return;
      const targetManifest = meta.manifestsByPackId.get(packId);
      if (!targetManifest) return;

      const seq = ++navSeqRef.current;
      try {
        speech.cancel();
        await flushPendingDraft();
        if (seq !== navSeqRef.current) return;

        cachedMetaRef.current = { ...meta, manifest: targetManifest };
        const progress = await loadCatalogProgress(storage, meta.profile.id, targetManifest);
        if (seq !== navSeqRef.current) return;
        updateBrowserCaseParam(null);
        const nextState: SessionLoadState = {
          status: "welcome",
          profile: meta.profile,
          manifest: targetManifest,
          registries: meta.registries,
          snapshotsByCaseId: progress.snapshotsByCaseId,
          earnedCards: progress.earnedCards,
        };
        sessionRef.current = nextState;
        setSession(nextState);
        syncLogs();
      } catch (err) {
        if (seq !== navSeqRef.current) return;
        reportStorageError("Pack selection failed", err);
      }
    },
    [flushPendingDraft, reportStorageError, speech, storage, syncLogs]
  );

  const exportBackup = useCallback(async () => {
    await flushPendingDraft();
    const rawBundle = await storage.exportAll();
    const notesMeta = await storage.getMeta(META_PLAYTEST_NOTES);
    const notes = notesMeta ? parsePlaytestNotesValue(notesMeta.value) : [];
    const bundle = notes.length > 0 ? { ...rawBundle, playtestNotes: notes } : rawBundle;
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `detective-conan-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    globalThis.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [flushPendingDraft, storage]);

  const exportCsv = useCallback(() => {
    const meta = cachedMetaRef.current;
    if (!meta) return;
    const csv = exportEventsToCsv(allEvents, meta.registries.curriculum, {
      profileId: meta.profile.id,
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `detective-conan-events-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    globalThis.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [allEvents]);

  const importBackup = useCallback(
    async (jsonText: string): Promise<{ ok: boolean; error?: string }> => {
      const cur = sessionRef.current;
      if (cur.status !== "ready" && cur.status !== "welcome") {
        return { ok: false, error: "Session is not ready yet." };
      }
      try {
        speech.cancel();
        await flushPendingDraft();
        const parsedJson = JSON.parse(jsonText) as Record<string, unknown>;
        await storage.importAll(parsedJson);

        if (Array.isArray(parsedJson["playtestNotes"])) {
          const parsedNotes = parsePlaytestNotesValue(parsedJson["playtestNotes"]);
          await storage.setMeta({ key: META_PLAYTEST_NOTES, value: parsedNotes });
        }

        const activeMeta = await storage.getMeta(META_ACTIVE_PROFILE);
        const preferredId = typeof activeMeta?.value === "string" ? activeMeta.value : DEFAULT_PROFILE_ID;
        let importedProfiles = await storage.listProfiles();
        if (importedProfiles.length === 0) {
          const def = makeDefaultProfile();
          await storage.saveProfile(def);
          importedProfiles = [def];
        }
        const reloadedProfile =
          importedProfiles.find((p) => p.id === preferredId) ??
          importedProfiles.find((p) => p.id === DEFAULT_PROFILE_ID) ??
          importedProfiles[0] ??
          cur.profile;
        const parentData = await loadParentData(storage, reloadedProfile.id);
        setProfiles(parentData.profiles.length > 0 ? parentData.profiles : importedProfiles);
        setAllEvents(parentData.allEvents);
        setCarryItems(parentData.carryItems);
        setParentPinRecord(parentData.parentPinRecord);
        setPlaytestNotes(parentData.playtestNotes);
        if (cachedMetaRef.current) {
          cachedMetaRef.current = { ...cachedMetaRef.current, profile: reloadedProfile };
        }
        const progress = await loadCatalogProgress(storage, reloadedProfile.id, cur.manifest);

        if (cur.status === "ready") {
          let reloadedSnap = await storage.getSnapshot(reloadedProfile.id, cur.program.header.id);
          if (!reloadedSnap || reloadedSnap.caseVersion !== cur.program.header.version) {
            reloadedSnap = initVM({
              profileId: reloadedProfile.id,
              program: cur.program,
              policy: getTeachingPolicy(cur.program.header.rank),
              deps: { logger },
            }).state;
            await storage.saveSnapshot(reloadedSnap);
          }
          const reloadedEvents = await storage.listEvents(reloadedProfile.id, cur.program.header.id);
          const nextState: SessionLoadState = {
            ...cur,
            profile: reloadedProfile,
            snapshot: reloadedSnap,
            events: reloadedEvents,
          };
          sessionRef.current = nextState;
          setSession(nextState);
          setResetNonce((n) => n + 1);
        } else {
          const nextState: SessionLoadState = {
            ...cur,
            profile: reloadedProfile,
            snapshotsByCaseId: progress.snapshotsByCaseId,
            earnedCards: progress.earnedCards,
          };
          sessionRef.current = nextState;
          setSession(nextState);
        }
        syncLogs();
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.warn("storage", `Save JSON import rejected: ${message}`);
        syncLogs();
        return { ok: false, error: message };
      }
    },
    [flushPendingDraft, logger, speech, storage, syncLogs]
  );

  const dismissStorageWarning = useCallback(() => setStorageWarning(null), []);

  const dismissSessionReminder = useCallback(() => {
    sessionStartMsRef.current = Date.now();
    setSessionReminderDue(false);
  }, []);

  const currentReminderMinutes =
    session.status === "ready" || session.status === "welcome"
      ? (session.profile.settings.sessionReminderMinutes ?? 20)
      : 0;

  useEffect(() => {
    if (currentReminderMinutes <= 0) {
      setSessionReminderDue(false);
      return;
    }
    const timer = globalThis.setInterval(() => {
      if (Date.now() - sessionStartMsRef.current >= currentReminderMinutes * 60_000) {
        setSessionReminderDue(true);
      }
    }, 15_000);
    return () => globalThis.clearInterval(timer);
  }, [currentReminderMinutes]);

  const setSessionReminderMinutes = useCallback(
    (minutes: number) => {
      const cur = sessionRef.current;
      if (cur.status !== "ready" && cur.status !== "welcome") return;
      const clamped = Math.max(0, Math.min(120, Math.round(minutes)));
      const nextProfile: Profile = {
        ...cur.profile,
        settings: { ...cur.profile.settings, sessionReminderMinutes: clamped },
      };
      if (cachedMetaRef.current) {
        cachedMetaRef.current = { ...cachedMetaRef.current, profile: nextProfile };
      }
      setProfiles((prev) => prev.map((p) => (p.id === nextProfile.id ? nextProfile : p)));
      sessionStartMsRef.current = Date.now();
      setSessionReminderDue(false);
      const nextState: SessionLoadState = { ...cur, profile: nextProfile };
      sessionRef.current = nextState;
      setSession(nextState);
      storage.saveProfile(nextProfile).catch((err) => reportStorageError("Reminder setting save failed", err));
    },
    [reportStorageError, storage]
  );

  const switchProfile = useCallback(
    async (profileId: string) => {
      const meta = cachedMetaRef.current;
      if (!meta) return;
      const seq = ++navSeqRef.current;
      const target = await storage.getProfile(profileId);
      if (!target || seq !== navSeqRef.current) return;
      speech.cancel();
      await flushPendingDraft();
      if (seq !== navSeqRef.current) return;

      await storage.setMeta({ key: META_ACTIVE_PROFILE, value: target.id });
      if (seq !== navSeqRef.current) return;
      const [progress, parentData] = await Promise.all([
        loadCatalogProgress(storage, target.id, meta.manifest),
        loadParentData(storage, target.id),
      ]);
      if (seq !== navSeqRef.current) return;

      cachedMetaRef.current = { ...meta, profile: target };
      setProfiles(parentData.profiles);
      setAllEvents(parentData.allEvents);
      setCarryItems(parentData.carryItems);
      setParentPinRecord(parentData.parentPinRecord);
      setPlaytestNotes(parentData.playtestNotes);
      sessionStartMsRef.current = Date.now();
      setSessionReminderDue(false);
      updateBrowserCaseParam(null);

      const nextState: SessionLoadState = {
        status: "welcome",
        profile: target,
        manifest: meta.manifest,
        registries: meta.registries,
        snapshotsByCaseId: progress.snapshotsByCaseId,
        earnedCards: progress.earnedCards,
      };
      sessionRef.current = nextState;
      setSession(nextState);
      syncLogs();
    },
    [flushPendingDraft, speech, storage, syncLogs]
  );

  const createProfile = useCallback(
    async (name: string, avatar: string) => {
      const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 16);
      const id = `${slug || "kid"}-${Date.now().toString(36)}`;
      const created: Profile = {
        id,
        name: name.trim(),
        avatar,
        rank: "R1",
        createdAt: new Date().toISOString(),
        settings: { readAloud: true, textSize: "m", sessionReminderMinutes: 20, watsonCoPlay: true },
      };
      await storage.saveProfile(created);
      await switchProfile(created.id);
    },
    [storage, switchProfile]
  );

  const setParentPin = useCallback(
    async (pin: string) => {
      const record = await createParentPinRecord(pin);
      await storage.setMeta({ key: META_PARENT_PIN, value: record });
      setParentPinRecord(record);
    },
    [storage]
  );

  const verifyParentPinCode = useCallback(
    async (pin: string) => {
      if (!parentPinRecord) return false;
      return verifyParentPin(pin, parentPinRecord);
    },
    [parentPinRecord]
  );

  const toggleWatsonCoPlay = useCallback(() => {
    const cur = sessionRef.current;
    if (cur.status !== "ready" && cur.status !== "welcome") return;
    const nextValue = !(cur.profile.settings.watsonCoPlay ?? true);
    const nextProfile: Profile = {
      ...cur.profile,
      settings: { ...cur.profile.settings, watsonCoPlay: nextValue },
    };
    if (cachedMetaRef.current) {
      cachedMetaRef.current = { ...cachedMetaRef.current, profile: nextProfile };
    }
    setProfiles((prev) => prev.map((p) => (p.id === nextProfile.id ? nextProfile : p)));
    const nextState: SessionLoadState = { ...cur, profile: nextProfile };
    sessionRef.current = nextState;
    setSession(nextState);
    storage.saveProfile(nextProfile).catch((err) => reportStorageError("Watson co-play save failed", err));
  }, [reportStorageError, storage]);

  const addPlaytestNote = useCallback(
    async (caseId: string, note: string) => {
      const meta = cachedMetaRef.current;
      if (!meta) return;
      const trimmed = note.trim();
      if (!trimmed) return;
      const targetCaseId = caseId.trim() || "GENERAL";
      const cachedProg = programCacheRef.current.get(targetCaseId);
      const caseVersion = cachedProg?.header.version ?? "1.0.0";
      const newRecord: PlaytestNoteRecord = PlaytestNoteRecordSchema.parse({
        id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        profileId: meta.profile.id,
        caseId: targetCaseId,
        caseVersion,
        note: trimmed,
        createdAt: new Date().toISOString(),
      });
      try {
        const existingMeta = await storage.getMeta(META_PLAYTEST_NOTES);
        const existing = existingMeta ? parsePlaytestNotesValue(existingMeta.value) : [];
        const nextNotes = [...existing, newRecord];
        await storage.setMeta({ key: META_PLAYTEST_NOTES, value: nextNotes });
        setPlaytestNotes(nextNotes);
      } catch (err) {
        reportStorageError("Playtest note save failed", err);
      }
    },
    [reportStorageError, storage]
  );

  return useMemo(
    () => ({
      session,
      profiles,
      allEvents,
      carryItems,
      parentPinRecord,
      playtestNotes,
      catalogPacks,
      activePackId: session.status === "ready" || session.status === "welcome" ? session.manifest.packId : null,
      sessionReminderDue,
      dismissSessionReminder,
      setSessionReminderMinutes,
      switchProfile,
      createProfile,
      setParentPin,
      verifyParentPinCode,
      isSpeaking,
      logs,
      announcement,
      announce: setAnnouncement,
      resetNonce,
      storageWarning,
      dismissStorageWarning,
      logger,
      unlockSpeech,
      speakManual,
      dispatchAction,
      toggleReadAloud,
      toggleWatsonCoPlay,
      setTextSize,
      selectPack,
      openCase,
      returnToWelcome,
      restartCase,
      addPlaytestNote,
      exportBackup,
      exportCsv,
      importBackup,
    }),
    [
      addPlaytestNote,
      allEvents,
      announcement,
      carryItems,
      catalogPacks,
      createProfile,
      dismissSessionReminder,
      dismissStorageWarning,
      dispatchAction,
      exportBackup,
      exportCsv,
      importBackup,
      isSpeaking,
      logger,
      logs,
      openCase,
      parentPinRecord,
      playtestNotes,
      profiles,
      resetNonce,
      restartCase,
      returnToWelcome,
      selectPack,
      session,
      sessionReminderDue,
      setParentPin,
      setSessionReminderMinutes,
      setTextSize,
      speakManual,
      storageWarning,
      switchProfile,
      toggleReadAloud,
      toggleWatsonCoPlay,
      unlockSpeech,
      verifyParentPinCode,
    ]
  );
}
