import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  RingBufferLogger,
  VMSnapshotSchema,
  getTeachingPolicy,
  type CaseProgramV1,
  type EarnedCardRecord,
  type LogEntry,
  type PackManifest,
  type PlayEvent,
  type Profile,
  type RuntimeRegistries,
  type VMSnapshot,
} from "@dc/core";
import { initVM, reduceVM, type VMAction, type VMEffect } from "@dc/engine";
import {
  IdbStorageAdapter,
  PackLoadError,
  WebSpeechAdapter,
  loadPackManifest,
  loadRuntimeRegistries,
  loadVerifiedCaseProgram,
  requestPersistentStorage,
  type SpeechPort,
  type StoragePort,
} from "@dc/adapters";
import { AVAILABLE_COMPONENTS } from "../host/componentRegistry.js";

const DEFAULT_PROFILE_ID = "chris";

export interface UseCaseSessionDeps {
  storage?: StoragePort;
  speech?: SpeechPort;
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
    settings: { readAloud: true, textSize: "m" },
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

  const sessionRef = useRef<SessionLoadState>(session);
  sessionRef.current = session;

  const pendingDraftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDraftSnapshotRef = useRef<VMSnapshot | null>(null);
  const programCacheRef = useRef<Map<string, CaseProgramV1>>(new Map());
  const cachedMetaRef = useRef<{
    profile: Profile;
    manifest: PackManifest;
    registries: RuntimeRegistries;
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
      const baseUrl = deps.packBaseUrl ?? `${base}packs/cb1-airport`;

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
    const manifestUrl = deps.packManifestUrl ?? `${base}packs/cb1-airport/pack.json`;
    const registriesUrl = deps.registriesUrl ?? `${base}registries/registries.json`;

    async function boot() {
      const seq = ++navSeqRef.current;
      try {
        void requestPersistentStorage();
        const [registries, manifest] = await Promise.all([
          loadRuntimeRegistries(registriesUrl),
          loadPackManifest(manifestUrl),
        ]);

        if (manifest.cases.length === 0) {
          throw new PackLoadError("INVALID_MANIFEST", "Pack contains no cases.");
        }

        let profile = await storage.getProfile(DEFAULT_PROFILE_ID);
        if (!profile) {
          profile = makeDefaultProfile();
          await storage.saveProfile(profile);
        }

        cachedMetaRef.current = { profile, manifest, registries };

        const requestedCaseId = readRequestedCaseId();
        let initialState: SessionLoadState;
        if (requestedCaseId && manifest.cases.some((c) => c.id === requestedCaseId)) {
          initialState = await buildReadyCaseState(requestedCaseId, profile, manifest, registries);
        } else {
          const progress = await loadCatalogProgress(storage, profile.id, manifest);
          initialState = {
            status: "welcome",
            profile,
            manifest,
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
          if (requestedCaseId && meta.manifest.cases.some((c) => c.id === requestedCaseId)) {
            const nextState = await buildReadyCaseState(
              requestedCaseId,
              meta.profile,
              meta.manifest,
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
  }, [buildReadyCaseState, deps.packManifestUrl, deps.registriesUrl, flushPendingDraft, logger, speech, storage, syncLogs]);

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
      const carriesToEnqueue: {
        id: string;
        profileId: string;
        caseId: string;
        textKey: string;
        shownAt: string;
        discussed: boolean;
      }[] = [];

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
            shownAt: new Date().toISOString(),
            discussed: false,
          });
        }
      }

      if (eventsToCommit.length > 0) {
        setSession((prev) =>
          prev.status === "ready"
            ? { ...prev, events: [...prev.events, ...eventsToCommit] }
            : prev
        );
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
      if (!meta || !meta.manifest.cases.some((c) => c.id === caseId)) return;

      const seq = ++navSeqRef.current;
      try {
        speech.unlock();
        speech.cancel();
        await flushPendingDraft();
        if (seq !== navSeqRef.current) return;

        const nextState = await buildReadyCaseState(
          caseId,
          meta.profile,
          meta.manifest,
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

  const exportBackup = useCallback(async () => {
    await flushPendingDraft();
    const bundle = await storage.exportAll();
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `detective-conan-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [flushPendingDraft, storage]);

  const importBackup = useCallback(
    async (jsonText: string): Promise<{ ok: boolean; error?: string }> => {
      const cur = sessionRef.current;
      if (cur.status !== "ready" && cur.status !== "welcome") {
        return { ok: false, error: "Session is not ready yet." };
      }
      try {
        speech.cancel();
        await flushPendingDraft();
        const parsedJson: unknown = JSON.parse(jsonText);
        await storage.importAll(parsedJson);

        const reloadedProfile =
          (await storage.getProfile(DEFAULT_PROFILE_ID)) ?? cur.profile;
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

  return useMemo(
    () => ({
      session,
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
      setTextSize,
      openCase,
      returnToWelcome,
      restartCase,
      exportBackup,
      importBackup,
    }),
    [
      announcement,
      dismissStorageWarning,
      dispatchAction,
      exportBackup,
      importBackup,
      isSpeaking,
      logger,
      logs,
      openCase,
      resetNonce,
      restartCase,
      returnToWelcome,
      session,
      setTextSize,
      speakManual,
      storageWarning,
      toggleReadAloud,
      unlockSpeech,
    ]
  );
}
