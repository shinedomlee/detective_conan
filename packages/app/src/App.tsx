import React, { Suspense, useEffect, useMemo, useState } from "react";
import { getTeachingPolicy, type Beat } from "@dc/core";
import { buildReasoningAutopsy } from "@dc/engine";
import { ComponentSandbox } from "./components/sandbox/ComponentSandbox.js";
import { DebugOverlay } from "./debug/DebugOverlay.js";
import { ComponentHost } from "./host/ComponentHost.js";
import { ParentPinDialog } from "./parent/ParentPinDialog.js";
import { ErrorBoundary } from "./shell/ErrorBoundary.js";
import { IpadInstallBanner } from "./shell/IpadInstallBanner.js";
import { ToolsDock } from "./shell/ToolsDock.js";
import { TopBar } from "./shell/TopBar.js";
import { WatsonCoPlayCard } from "./shell/WatsonCoPlayCard.js";
import { useCaseSession } from "./shell/useCaseSession.js";
import { CaseWrapUp } from "./stage/CaseWrapUp.js";
import { DialogueBubble } from "./stage/DialogueBubble.js";
import { StagePanel, layoutStageActors, type StageActorEntry } from "./stage/StagePanel.js";
import { EvidenceDrawer, type DrawerTab } from "./tools/EvidenceDrawer.js";
import { WelcomePage } from "./welcome/WelcomePage.js";

const LazyParentDashboard = React.lazy(() =>
  import("./parent/ParentDashboard.js").then((m) => ({ default: m.ParentDashboard }))
);

const STORY_PACK_ORDER = ["CB1", "CB2", "CB3"];

function computeStoryCaseOffset(
  packId: string,
  kind: string | undefined,
  manifests: ReadonlyArray<{ packId: string; cases: readonly unknown[] }>
): number {
  if (kind === "check" || kind === "side") return 0;
  const idx = STORY_PACK_ORDER.indexOf(packId);
  if (idx <= 0) return 0;
  const earlier = new Set(STORY_PACK_ORDER.slice(0, idx));
  return manifests
    .filter((m) => earlier.has(m.packId))
    .reduce((sum, m) => sum + m.cases.length, 0);
}

function readQueryParam(name: string): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(name);
}

export const App: React.FC = () => {
  const sandboxKind = useMemo(() => readQueryParam("sandbox"), []);
  if (sandboxKind) {
    return <ComponentSandbox componentKind={sandboxKind} />;
  }
  return <CasePlayerApp />;
};

const CasePlayerApp: React.FC = () => {
  const {
    session,
    profiles,
    allEvents,
    carryItems,
    parentPinRecord,
    playtestNotes,
    catalogPacks,
    allManifests,
    allSnapshotsByCaseId,
    allCaseOptions,
    lockMap,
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
    announce,
    resetNonce,
    storageWarning,
    dismissStorageWarning,
    logger,
    unlockSpeech,
    speakManual,
    dispatchAction,
    toggleReadAloud,
    toggleWatsonCoPlay,
    toggleUnlockAllCases,
    setTextSize,
    selectPack,
    openCase,
    returnToWelcome,
    restartCase,
    startFreshFromMismatch,
    addPlaytestNote,
    exportBackup,
    exportCsv,
    importBackup,
  } = useCaseSession();

  const debugEnabled = useMemo(() => import.meta.env.DEV || readQueryParam("debug") === "1", []);
  const [drawerTab, setDrawerTab] = useState<DrawerTab | null>(null);
  const [debugOpen, setDebugOpen] = useState<boolean>(false);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [pendingPinTarget, setPendingPinTarget] = useState<"dashboard" | "peek">("dashboard");
  const [parentPeekUnlocked, setParentPeekUnlocked] = useState(false);
  const [coPlayActive, setCoPlayActive] = useState(false);
  const [parentDashboardOpen, setParentDashboardOpen] = useState(false);
  const [watsonRatingsByStep, setWatsonRatingsByStep] = useState<Record<string, "clear" | "needs_work">>({});
  const [ratingMinTsByKey, setRatingMinTsByKey] = useState<Record<string, number>>({});

  const activeSessionKey =
    session.status === "ready" ? `${session.profile.id}:${session.program.header.id}` : "";
  useEffect(() => {
    setParentPeekUnlocked(false);
  }, [activeSessionKey]);

  const checkCases = useMemo(() => {
    const hasCheck = catalogPacks.some((p) => p.kind === "check");
    return hasCheck
      ? [
          { id: "CHECK-R1-PRE", title: "Before Check" },
          { id: "CHECK-R1-POST", title: "After Check" },
        ]
      : [];
  }, [catalogPacks]);

  const latestAutopsy = useMemo(() => {
    if (session.status !== "ready") return null;
    const minTs = ratingMinTsByKey[`${session.profile.id}::${session.program.header.id}`] ?? 0;
    const filteredEvents =
      minTs > 0
        ? session.events.filter((ev) => {
            const ts = Date.parse(ev.timestamp);
            return !Number.isFinite(ts) || ts >= minTs;
          })
        : session.events;
    return buildReasoningAutopsy(session.program, filteredEvents, { profileId: session.profile.id });
  }, [ratingMinTsByKey, session]);

  useEffect(() => {
    if (session.status === "ready") {
      const titleText = session.program.strings[session.program.header.titleKey] ?? session.program.header.id;
      document.title = `${titleText} | Detective Conan`;
    } else if (session.status === "welcome") {
      document.title = `${session.manifest.title} | Detective Conan`;
    } else if (session.status === "error") {
      document.title = "Error | Detective Conan";
    }
  }, [session]);

  if (session.status === "loading") {
    return (
      <div className="app-shell" style={{ justifyContent: "center", alignItems: "center", padding: "2rem" }}>
        <div className="comic-panel" style={{ padding: "1.5rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "1.2rem", fontWeight: 800 }}>Opening Casebook...</h1>
          <p style={{ margin: "0.4rem 0 0", color: "var(--comic-muted)", fontWeight: 600 }}>
            Checking clues and verifying offline case integrity.
          </p>
        </div>
      </div>
    );
  }

  if (session.status === "error") {
    return (
      <div className="app-shell" style={{ justifyContent: "center", alignItems: "center", padding: "2rem" }}>
        <main className="comic-panel" style={{ padding: "1.5rem", maxWidth: "520px", background: "var(--comic-crimson-soft)" }}>
          <h1 style={{ fontSize: "1.2rem", fontWeight: 800 }}>Cannot start this case</h1>
          <p style={{ fontWeight: 700, marginTop: "0.5rem" }}>
            [{session.code}] {session.message}
          </p>
          {session.canReturnToCasebook && (
            <div style={{ marginTop: "1rem" }}>
              <button
                type="button"
                className="comic-btn comic-btn--primary"
                data-testid="error-back-cases-btn"
                onClick={() => void returnToWelcome()}
              >
                Back to Casebook
              </button>
            </div>
          )}
        </main>
      </div>
    );
  }

  if (session.status === "version_mismatch") {
    return (
      <div className="app-shell" style={{ justifyContent: "center", alignItems: "center", padding: "2rem" }}>
        <main className="comic-panel" data-testid="version-mismatch-card" style={{ padding: "1.5rem", maxWidth: "540px", background: "var(--comic-amber-soft)" }}>
          <h1 style={{ fontSize: "1.2rem", fontWeight: 800 }}>
            {session.reason === "corrupted_save" ? "Saved progress needs reset" : "Case script was updated"}
          </h1>
          <p style={{ fontWeight: 700, marginTop: "0.5rem" }}>
            {session.reason === "corrupted_save"
              ? `Saved data for ${session.program.header.id} could not be read safely.`
              : `Saved progress for ${session.program.header.id} is from version ${session.savedVersion ?? "older"}, while this pack is version ${session.program.header.version}.`}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem", marginTop: "1rem" }}>
            <button
              type="button"
              className="comic-btn comic-btn--primary"
              data-testid="version-mismatch-restart-btn"
              onClick={() => void startFreshFromMismatch()}
            >
              Start Fresh on New Version
            </button>
            <button
              type="button"
              className="comic-btn comic-btn--ghost"
              onClick={() => void returnToWelcome()}
            >
              Back to Casebook
            </button>
          </div>
        </main>
      </div>
    );
  }

  if ((session.status === "welcome" || session.status === "ready") && parentDashboardOpen) {
    return (
      <Suspense fallback={<div className="app-shell" style={{ padding: "2rem" }}>Opening Parent Dashboard...</div>}>
        <LazyParentDashboard
          profile={session.profile}
          profiles={profiles}
          registries={session.registries}
          events={allEvents}
          carryItems={carryItems}
          playtestNotes={playtestNotes}
          checkCases={checkCases}
          allManifests={allManifests}
          allCaseOptions={allCaseOptions}
          snapshotsByCaseId={allSnapshotsByCaseId}
          lockMap={lockMap}
          onClose={() => setParentDashboardOpen(false)}
          onSwitchProfile={async (pid) => {
            await switchProfile(pid);
          }}
          onCreateProfile={createProfile}
          onSetReminderMinutes={setSessionReminderMinutes}
          onToggleWatsonCoPlay={toggleWatsonCoPlay}
          onToggleUnlockAll={toggleUnlockAllCases}
          onAddPlaytestNote={addPlaytestNote}
          onExportCsv={exportCsv}
          onLaunchCase={(caseId) => void openCase(caseId)}
          onChangePin={setParentPin}
          onExportBackup={() => void exportBackup()}
          onImportBackup={importBackup}
        />
      </Suspense>
    );
  }

  if (session.status === "welcome") {
    const caseNumberOffset = computeStoryCaseOffset(
      session.manifest.packId,
      session.manifest.kind,
      allManifests
    );
    const allowCheckReplay = Boolean(session.profile.settings.unlockAllCases) || debugEnabled;
    return (
      <>
        <WelcomePage
          profile={session.profile}
          profiles={profiles}
          manifest={session.manifest}
          catalogPacks={catalogPacks}
          registries={session.registries}
          snapshotsByCaseId={session.snapshotsByCaseId}
          lockMap={lockMap}
          caseNumberOffset={caseNumberOffset}
          allowCheckReplay={allowCheckReplay}
          coPlayActive={coPlayActive}
          earnedCards={session.earnedCards}
          isSpeaking={isSpeaking}
          storageWarning={storageWarning}
          sessionReminderDue={sessionReminderDue}
          onDismissSessionReminder={dismissSessionReminder}
          onDismissStorageWarning={dismissStorageWarning}
          onUnlockSpeech={unlockSpeech}
          onToggleReadAloud={toggleReadAloud}
          onToggleCoPlayActive={() => setCoPlayActive((v) => !v)}
          onChangeTextSize={setTextSize}
          onSwitchProfile={(pid) => void switchProfile(pid)}
          onSelectPack={(packId) => void selectPack(packId)}
          onOpenParentDashboard={() => {
            setPendingPinTarget("dashboard");
            setPinDialogOpen(true);
          }}
          onOpenCase={(caseId) => void openCase(caseId)}
        />
        <ParentPinDialog
          open={pinDialogOpen}
          hasExistingPin={parentPinRecord !== null}
          onVerifyPin={verifyParentPinCode}
          onCreatePin={setParentPin}
          onSuccess={() => {
            setPinDialogOpen(false);
            setParentDashboardOpen(true);
          }}
          onClose={() => setPinDialogOpen(false)}
        />
      </>
    );
  }

  const { profile, program, registries, snapshot, events } = session;
  const policy = getTeachingPolicy(program.header.rank);
  const resolveText = (key: string) => program.strings[key] ?? key;

  const isCheckPack = program.header.kind === "check";
  const isSidePack = program.header.kind === "side";
  const storyOffset = computeStoryCaseOffset(program.header.casebook, program.header.kind, allManifests);
  const displayCaseNum = program.header.order + storyOffset;
  const allowCheckReplay = Boolean(profile.settings.unlockAllCases) || debugEnabled;
  const handleRestartCurrentCase = () => {
    const key = `${profile.id}::${program.header.id}`;
    setParentPeekUnlocked(false);
    setPendingPinTarget("dashboard");
    setRatingMinTsByKey((prev) => ({ ...prev, [key]: Date.now() }));
    setWatsonRatingsByStep({});
    void restartCase();
  };
  const curInstr = program.program[snapshot.pc];
  const currentBeat: Beat = program.sourceMap[String(snapshot.pc)]?.beat ?? "hook";
  const settingName = registries.settings.settings[program.header.setting]?.name ?? program.header.setting;

  const activeActors: StageActorEntry[] = Object.entries(snapshot.stage.actors).map(([id, info]) => ({
    id,
    name: registries.cast.actors[id]?.name ?? id.charAt(0).toUpperCase() + id.slice(1),
    slot: info.slot,
    pose: info.pose,
  }));

  const positionedActors = layoutStageActors(activeActors);

  const activeSpeakerId =
    curInstr && (curInstr.op === "say" || curInstr.op === "feedback")
      ? curInstr.actor
      : curInstr && curInstr.op === "interact" && curInstr.mode === "demo"
        ? "watson"
        : undefined;

  const speakerPointerPercent =
    positionedActors.find((a) => a.id === activeSpeakerId)?.xPercent ?? 50;

  const lastCarryKey = snapshot.carryPrompts[snapshot.carryPrompts.length - 1];

  const showComicStage =
    curInstr?.op === "say" ||
    curInstr?.op === "narrate" ||
    curInstr?.op === "feedback" ||
    curInstr?.op === "wait" ||
    curInstr?.op === "choice" ||
    (curInstr?.op === "interact" && curInstr.mode === "demo");

  return (
    <div
      className="app-shell"
      onPointerDownCapture={unlockSpeech}
      onKeyDownCapture={unlockSpeech}
    >
      <div className="visually-hidden" aria-live="polite">
        {announcement}
      </div>

      <TopBar
        kicker={
          isCheckPack
            ? program.header.id.includes("POST")
              ? "Check-In | Follow-Up"
              : "Check-In | Baseline"
            : isSidePack
              ? `Practice ${program.header.order} | ${settingName}`
              : `Case ${displayCaseNum} | ${settingName}`
        }
        title={resolveText(program.header.titleKey)}
        currentBeat={currentBeat}
        reputationStars={snapshot.reputationStars}
        showCaseProgress={!isCheckPack}
        readAloud={profile.settings.readAloud}
        isSpeaking={isSpeaking}
        textSize={profile.settings.textSize}
        onToggleReadAloud={toggleReadAloud}
        onChangeTextSize={setTextSize}
        {...(debugEnabled ? { onToggleDebug: () => setDebugOpen((v) => !v) } : {})}
        onBackToCases={() => void returnToWelcome()}
      />

      <main className={`stage-main stage-main--${profile.settings.textSize}`}>
        <IpadInstallBanner />

        {sessionReminderDue && curInstr?.op !== "end" && (
          <div
            role="status"
            data-testid="break-reminder-banner"
            className="comic-panel-sm"
            style={{
              padding: "0.75rem 1rem",
              background: "var(--comic-amber-soft)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.75rem",
            }}
          >
            <span style={{ fontWeight: 700, fontSize: "0.88rem" }}>
              Great detective work! Ready for a short eye break after this step?
            </span>
            <button type="button" className="control-btn" onClick={dismissSessionReminder}>
              Keep Playing
            </button>
          </div>
        )}

        {storageWarning && (
          <div
            role="status"
            className="comic-panel-sm"
            style={{
              padding: "0.75rem 1rem",
              background: "var(--comic-crimson-soft)",
              borderColor: "var(--comic-crimson)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.75rem",
            }}
          >
            <span style={{ fontWeight: 700, fontSize: "0.85rem" }}>{storageWarning}</span>
            <button type="button" className="control-btn" onClick={dismissStorageWarning}>
              Dismiss
            </button>
          </div>
        )}

        <ErrorBoundary
          logger={logger}
          onRecover={() => dispatchAction({ type: "RECOVER_TO_SAFE_PC" })}
        >
          {/* Comic Stage is shown for dialogue, feedback, choices, and Watson demos; interactive play gets full canvas height */}
          {showComicStage && (
            <StagePanel
              sceneId={snapshot.stage.sceneId}
              actors={activeActors}
              activeSpeakerId={activeSpeakerId}
            />
          )}

          {/* Dialogue / Feedback / Narration */}
          {curInstr && (curInstr.op === "say" || curInstr.op === "narrate" || curInstr.op === "feedback") && (
            <DialogueBubble
              speakerId={curInstr.op === "narrate" ? "narrator" : curInstr.actor}
              speakerName={
                curInstr.op === "narrate"
                  ? "Narrator"
                  : (registries.cast.actors[curInstr.actor]?.name ?? curInstr.actor)
              }
              beat={currentBeat}
              pointerPercent={speakerPointerPercent}
              text={resolveText(curInstr.textKey)}
              isFeedback={curInstr.op === "feedback"}
              onSpeak={() => speakManual(resolveText(curInstr.textKey))}
              onAdvance={() => dispatchAction({ type: "ADVANCE" })}
            />
          )}

          {/* Choice Block */}
          {curInstr?.op === "choice" && (
            <section className="comic-panel" style={{ padding: "1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <h2 style={{ fontSize: "1.05rem", fontWeight: 800 }}>Choose your next move</h2>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem" }}>
                {curInstr.options.map((opt, idx) => (
                  <button
                    key={opt.textKey}
                    type="button"
                    className="comic-btn comic-btn--primary"
                    onClick={() => dispatchAction({ type: "SELECT_CHOICE", optionIndex: idx })}
                  >
                    {resolveText(opt.textKey)}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Wait Beat */}
          {curInstr?.op === "wait" && (
            <section className="comic-panel" style={{ padding: "1rem", display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="comic-btn comic-btn--primary"
                onClick={() => dispatchAction({ type: "ADVANCE" })}
              >
                Continue
              </button>
            </section>
          )}

          {/* Interaction & Accusation Host */}
          {curInstr &&
            curInstr.op === "interact" &&
            curInstr.mode === "play" &&
            !isCheckPack &&
            coPlayActive &&
            profile.settings.watsonCoPlay !== false && (
              <WatsonCoPlayCard
                watsonCoPlay
                stepId={curInstr.id}
                mode="cue"
                {...(program.header.watsonPromptKey ? { promptText: resolveText(program.header.watsonPromptKey) } : {})}
              />
            )}

          {curInstr && curInstr.op === "accuse" && coPlayActive && profile.settings.watsonCoPlay !== false && (() => {
            const ratingKey = `${profile.id}::${program.header.id}::${resetNonce}::${curInstr.id}`;
            const latestEventRating = latestAutopsy?.watsonRatings.find((w) => w.stepId === curInstr.id)?.rating;
            const currentRating = watsonRatingsByStep[ratingKey] ?? latestEventRating;
            return (
              <WatsonCoPlayCard
                watsonCoPlay
                stepId={curInstr.id}
                mode="rate"
                {...(program.header.watsonPromptKey ? { promptText: resolveText(program.header.watsonPromptKey) } : {})}
                {...(currentRating ? { currentRating } : {})}
                onRate={(rating) => {
                  setWatsonRatingsByStep((prev) => ({ ...prev, [ratingKey]: rating }));
                  dispatchAction({
                    type: "LOG_WATSON_RATING",
                    stepId: curInstr.id,
                    rating,
                    assesses: program.header.assesses,
                  });
                }}
              />
            );
          })()}

          {curInstr && (curInstr.op === "interact" || curInstr.op === "accuse") && (
            <ComponentHost
              program={program}
              instruction={curInstr}
              snapshot={snapshot}
              policy={policy}
              registries={registries}
              resetNonce={resetNonce}
              resolveText={resolveText}
              speak={speakManual}
              announce={announce}
              onDraftChange={(draft) => dispatchAction({ type: "UPDATE_DRAFT", draft })}
              onRequestHint={() => dispatchAction({ type: "REQUEST_HINT" })}
              onCompleteDemo={() => dispatchAction({ type: "COMPLETE_DEMO" })}
              onSubmitInteraction={(result) =>
                dispatchAction({ type: "SUBMIT_INTERACTION", result })
              }
              onSubmitAccuse={(result) => {
                const ratingKey = `${profile.id}::${program.header.id}::${resetNonce}::${curInstr.id}`;
                const chosenRating = watsonRatingsByStep[ratingKey];
                dispatchAction({
                  type: "SUBMIT_ACCUSE",
                  answer: String(result.answer ?? ""),
                  attachedClues: result.attachedClues ?? [],
                  ...(result.confidence ? { confidence: result.confidence } : {}),
                  ...(chosenRating ? { watsonRating: chosenRating } : {}),
                  durationMs: result.durationMs,
                });
              }}
            />
          )}

          {/* Name / Carry / End Wrap-Up */}
          {curInstr && (curInstr.op === "card.award" || curInstr.op === "carry" || curInstr.op === "end") && (
            <CaseWrapUp
              mode={curInstr.op}
              {...(curInstr.op === "card.award" ? { unitId: curInstr.unitId } : {})}
              {...(curInstr.op === "carry"
                ? { carryText: resolveText(curInstr.textKey) }
                : lastCarryKey
                  ? { carryText: resolveText(lastCarryKey) }
                  : {})}
              nextIsCardAward={program.program[snapshot.pc + 1]?.op === "card.award"}
              isCheckPack={isCheckPack}
              allowReplay={!isCheckPack || allowCheckReplay}
              parentPeekUnlocked={parentPeekUnlocked}
              pinDialogOpen={pinDialogOpen}
              snapshot={snapshot}
              program={program}
              profileId={profile.id}
              registries={registries}
              events={events}
              onContinue={() => dispatchAction({ type: "ADVANCE" })}
              onExportBackup={() => void exportBackup()}
              onRestartCase={handleRestartCurrentCase}
              onBackToCases={() => void returnToWelcome()}
              onRequestParentPeek={() => {
                setPendingPinTarget("peek");
                setPinDialogOpen(true);
              }}
              onOpenParentDashboard={() => {
                if (parentPeekUnlocked) {
                  setParentDashboardOpen(true);
                } else {
                  setPendingPinTarget("dashboard");
                  setPinDialogOpen(true);
                }
              }}
            />
          )}
        </ErrorBoundary>
      </main>

      {!isCheckPack && (
        <>
          <ToolsDock
            unlockedTools={snapshot.tools.unlocked}
            clueCount={snapshot.tools.clues.length}
            cardCount={snapshot.earnedCards.length}
            activeDrawerTab={drawerTab}
            onOpenDrawer={(tab) => setDrawerTab((prev) => (prev === tab ? null : tab))}
          />

          <EvidenceDrawer
            openTab={drawerTab}
            program={program}
            snapshot={snapshot}
            registries={registries}
            resolveText={resolveText}
            speak={speakManual}
            onSelectTab={setDrawerTab}
            onClose={() => setDrawerTab(null)}
          />
        </>
      )}

      {debugEnabled && (
        <DebugOverlay
          open={debugOpen}
          program={program}
          snapshot={snapshot}
          logs={logs}
          onClose={() => setDebugOpen(false)}
          onJumpToLabel={(label) => dispatchAction({ type: "JUMP_TO_LABEL", label })}
          onReplayLastInteraction={() => dispatchAction({ type: "REPLAY_LAST_INTERACTION" })}
          onRecoverSafe={() => dispatchAction({ type: "RECOVER_TO_SAFE_PC" })}
          onRestartCase={handleRestartCurrentCase}
          onExportBackup={() => void exportBackup()}
          {...(import.meta.env.DEV ? { onImportBackup: importBackup } : {})}
        />
      )}

      <ParentPinDialog
        open={pinDialogOpen}
        hasExistingPin={parentPinRecord !== null}
        onVerifyPin={verifyParentPinCode}
        onCreatePin={setParentPin}
        onSuccess={() => {
          setPinDialogOpen(false);
          if (pendingPinTarget === "peek") {
            setParentPeekUnlocked(true);
          } else {
            setParentDashboardOpen(true);
          }
        }}
        onClose={() => setPinDialogOpen(false)}
      />
    </div>
  );
};
