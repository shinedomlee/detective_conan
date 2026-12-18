import React, { Suspense } from "react";
import type {
  CaseProgramV1,
  Instruction,
  InteractionResult,
  RuntimeRegistries,
  TeachingPolicy,
  VMSnapshot,
} from "@dc/core";
import { COMPONENT_LOADERS } from "./componentRegistry.js";
import type { HostRuntimeContext } from "./types.js";

export interface ComponentHostWrapperProps {
  program: CaseProgramV1;
  instruction: Extract<Instruction, { op: "interact" | "accuse" }>;
  snapshot: VMSnapshot;
  policy: TeachingPolicy;
  registries: RuntimeRegistries;
  resetNonce?: number;
  resolveText: (key: string) => string;
  speak: (text: string) => void;
  announce: (msg: string) => void;
  onDraftChange: (draft: unknown) => void;
  onRequestHint: () => void;
  onCompleteDemo: () => void;
  onSubmitInteraction: (result: InteractionResult) => void;
  onSubmitAccuse: (result: InteractionResult) => void;
}

function getComponentCopy(
  componentId: string,
  config: Record<string, unknown>
): { fallbackTitle: string; instruction: string } {
  switch (componentId) {
    case "classify@1":
      return config["variant"] === "stamps"
        ? { fallbackTitle: "Stamp each item", instruction: "Pick the best label for each item below." }
        : { fallbackTitle: "Sort the cards", instruction: "Tap a card, then tap a bin — or drag it straight in." };
    case "venn@1":
      return {
        fallbackTitle: "Sort into the circles",
        instruction: "Drag a card onto a region — or tap a card, then tap its region.",
      };
    case "segment@1":
      return {
        fallbackTitle: "Split the sentence",
        instruction: "Tap | to mark where the first part ends and the next begins.",
      };
    case "timeline@1":
      return {
        fallbackTitle: "Order the timeline",
        instruction: "Drag each event into time order — or tap a card, then tap a slot.",
      };
    case "grid@1":
      return {
        fallbackTitle: "Fill in the deduction grid",
        instruction: "Tap each cell to cycle ✓ match, ✗ ruled out, or empty.",
      };
    case "suppose@1":
      return {
        fallbackTitle: "Test each witness story",
        instruction: "Use 'Suppose True' to spot clashes, then pick the consistent story.",
      };
    case "choose@1":
      return {
        fallbackTitle: "Choose the best answer",
        instruction: "Pick the strongest option and attach the supporting clue if asked.",
      };
    case "link@1":
      return {
        fallbackTitle: "Connect causes and effects",
        instruction: "Tap a starting card, then tap its matching effect card to draw an arrow.",
      };
    case "probe@1":
      return {
        fallbackTitle: "Run a fair test",
        instruction: "Change one factor at a time, run a test trial, then pick your conclusion.",
      };
    case "meter@1":
      return {
        fallbackTitle: "Rate likelihood & weight",
        instruction: "Place each statement onto the right stop along the certainty scale.",
      };
    default:
      return {
        fallbackTitle: "Filter the suspects",
        instruction: "Tap each suspect card ruled out by your Clue Board.",
      };
  }
}

export const ComponentHost: React.FC<ComponentHostWrapperProps> = ({
  program,
  instruction,
  snapshot,
  policy,
  registries,
  resetNonce = 0,
  resolveText,
  speak,
  announce,
  onDraftChange,
  onRequestHint,
  onCompleteDemo,
  onSubmitInteraction,
  onSubmitAccuse,
}) => {
  const componentId = instruction.op === "accuse" ? "accuse@1" : instruction.component;
  const LoadedComponent = COMPONENT_LOADERS[componentId];

  if (!LoadedComponent) {
    return (
      <div className="comic-panel" style={{ padding: "1rem", background: "var(--comic-crimson-soft)" }}>
        Missing component renderer for <code>{componentId}</code>.
      </div>
    );
  }

  const intState = snapshot.interactionState;
  const isPlayInteract =
    instruction.op === "interact" &&
    instruction.mode === "play" &&
    program.header.kind !== "check";
  const maxHints = isPlayInteract ? Math.min(3, instruction.hints.length) : 0;
  const hintsUsed = (intState?.hintsUsed ?? 0) as 0 | 1 | 2 | 3;

  const activeHintText = (() => {
    if (!intState?.activeHintKey) return undefined;
    if (intState.activeHintKey === "@worked-item") {
      if (intState.activeHintWorkedNote && program.strings[intState.activeHintWorkedNote]) {
        return `Worked example locked: "${resolveText(intState.activeHintWorkedNote)}"`;
      }
      return "Watson locked one worked item for you so you can finish the rest.";
    }
    return resolveText(intState.activeHintKey);
  })();

  const attempts = intState?.attempts ?? 0;
  const offerHint =
    isPlayInteract &&
    maxHints > hintsUsed &&
    policy.hintOfferAfterWrongs !== null &&
    attempts >= policy.hintOfferAfterWrongs;
  const showHintBtn =
    maxHints > 0 &&
    (policy.hintOfferAfterWrongs === null ||
      attempts >= policy.hintOfferAfterWrongs ||
      hintsUsed > 0);

  const hostContext: HostRuntimeContext = {
    ...(program.world ? { world: program.world } : {}),
    rank: program.header.rank,
    proofs: program.proofs,
    revealedClues: snapshot.tools.clues,
    cast: registries.cast.actors,
    wrongIndices: intState?.wrongIndices ?? [],
    workedIndices: intState?.workedIndices ?? [],
    attempts,
    watsonIntercepted: intState?.watsonIntercepted ?? false,
    announce,
  };

  const config: Record<string, unknown> =
    instruction.op === "accuse"
      ? {
          unknown: instruction.unknown,
          questionKey: instruction.questionKey,
          confidence: instruction.confidence,
          allowCantTell: instruction.allowCantTell ?? false,
          cantTellExpected: instruction.cantTellExpected ?? false,
        }
      : instruction.config;

  const headerCopy = getComponentCopy(componentId, config);

  return (
    <section
      aria-label={instruction.id}
      className="comic-panel"
      style={{ padding: "1rem 1.15rem", display: "flex", flexDirection: "column", gap: "0.85rem" }}
    >
      {/* Component Header + Hint Ladder Control */}
      {instruction.op === "interact" && instruction.mode === "play" && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.75rem",
            paddingBottom: "0.65rem",
            borderBottom: "2px solid #e2e8f0",
          }}
        >
          <div>
            <h2 style={{ fontSize: "1.1rem", fontWeight: 800 }}>
              {typeof instruction.config["promptKey"] === "string"
                ? resolveText(instruction.config["promptKey"])
                : headerCopy.fallbackTitle}
            </h2>
            <p style={{ margin: "0.15rem 0 0", fontSize: "0.85rem", color: "var(--comic-muted)", fontWeight: 600 }}>
              {headerCopy.instruction}
            </p>
          </div>

          {showHintBtn && (
            <button
              type="button"
              data-testid="hint-btn"
              disabled={hintsUsed >= maxHints}
              className={`comic-btn ${offerHint ? "comic-btn--amber" : "comic-btn--ghost"}`}
              onClick={onRequestHint}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
                <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
              </svg>
              <span>
                {offerHint ? "Stuck? Get a hint" : "Need a hint?"} ({hintsUsed}/{maxHints})
              </span>
            </button>
          )}
        </div>
      )}

      {/* Sticky Trap Feedback / Hint Banner */}
      {(snapshot.activeFeedback || activeHintText) && (
        <div
          role="status"
          data-testid="host-feedback-banner"
          data-trap-id={snapshot.activeFeedback?.trap}
          className="comic-panel-sm"
          style={{
            padding: "0.75rem 0.9rem",
            display: "flex",
            alignItems: "flex-start",
            gap: "0.75rem",
            background: snapshot.activeFeedback ? "var(--comic-crimson-soft)" : "var(--comic-amber-soft)",
            borderColor: snapshot.activeFeedback ? "var(--comic-crimson)" : "var(--comic-ink)",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: "34px",
              height: "34px",
              borderRadius: "999px",
              background: "var(--comic-cobalt)",
              border: "2px solid var(--comic-ink)",
              color: "#FFFFFF",
              fontWeight: 800,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            W
          </span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: "0.82rem", fontWeight: 800 }}>
              {snapshot.activeFeedback
                ? snapshot.activeFeedback.trap
                  ? "Watson's Tip"
                  : "Watson"
                : `Watson Hint ${hintsUsed}`}
            </div>
            <p style={{ margin: "0.2rem 0 0", fontSize: "0.9rem", fontWeight: 700 }}>
              {snapshot.activeFeedback
                ? resolveText(snapshot.activeFeedback.textKey)
                : activeHintText}
            </p>
          </div>
        </div>
      )}

      <Suspense
        fallback={
          <div className="comic-panel-sm" style={{ padding: "1rem", fontWeight: 700 }}>
            Loading puzzle board...
          </div>
        }
      >
        <LoadedComponent
          key={`${instruction.id}:${resetNonce}`}
          config={config as never}
          mode={instruction.op === "interact" ? instruction.mode : "play"}
          hidePrompt={instruction.op === "interact" && instruction.mode === "play"}
          {...(instruction.op === "interact" && instruction.demoItemIndex !== undefined
            ? { demoItemIndex: instruction.demoItemIndex }
            : {})}
          initialDraft={intState?.draft}
          hintLevel={hintsUsed}
          {...(activeHintText !== undefined ? { hintText: activeHintText } : {})}
          context={hostContext}
          resolveText={resolveText}
          speak={speak}
          onDraftChange={onDraftChange}
          onSubmit={(res) => {
            if (instruction.op === "interact" && instruction.mode === "demo") {
              onCompleteDemo();
            } else if (instruction.op === "accuse") {
              onSubmitAccuse(res);
            } else {
              onSubmitInteraction(res);
            }
          }}
        />
      </Suspense>
    </section>
  );
};
