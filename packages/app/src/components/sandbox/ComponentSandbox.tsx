import React, { Suspense, useState } from "react";
import type { CompiledWorld, InteractionResult } from "@dc/core";
import { COMPONENT_LOADERS } from "../../host/componentRegistry.js";

const SAMPLE_STRINGS: Record<string, string> = {
  "s.saw": "Saw it",
  "s.heard": "Heard it",
  "s.thinks": "Thinks it",
  "s.1": "I saw a boy in a red cap at Gate 7.",
  "s.2": "He must have dropped his boarding pass.",
  "s.3": "The cleaner told me she found a pass under seat 12.",
  "s.k1": "The pass is for the Tokyo flight.",
  "s.k2": "Flight cards for Ali (Osaka), Mei (Tokyo), and Raj (Bangkok)",
  "s.elim.prompt": "Cross out the passengers who are not flying to Tokyo.",
  "s.accuse.q": "Whose boarding pass is it?",
};

const SAMPLE_WORLD: CompiledWorld = {
  collections: {
    people: {
      ali: { cap: "red", flight: "Osaka" },
      mei: { cap: "none", flight: "Tokyo" },
      raj: { cap: "blue", flight: "Bangkok" },
    },
  },
  shown: ["people.cap"],
  unknowns: { owner: { one_of: "people" } },
  truth: { owner: "mei" },
  clues: {
    K1: { id: "K1", textKey: "s.k1", source: "saw", by: "bumble", truthful: true },
    K2: {
      id: "K2",
      textKey: "s.k2",
      source: "document",
      reveals: ["people.flight"],
      truthful: true,
    },
  },
};

export const ComponentSandbox: React.FC<{ componentKind: string }> = ({ componentKind }) => {
  const [draft, setDraft] = useState<unknown>(undefined);
  const [lastResult, setLastResult] = useState<InteractionResult | null>(null);
  const key = `${componentKind}@1`;
  const Loaded = COMPONENT_LOADERS[key];

  const resolveText = (k: string) => SAMPLE_STRINGS[k] ?? k;

  const config: Record<string, unknown> =
    componentKind === "classify"
      ? {
          variant: "bins",
          bins: [
            { id: "saw", labelKey: "s.saw", icon: "eye" },
            { id: "heard", labelKey: "s.heard", icon: "ear" },
            { id: "thinks", labelKey: "s.thinks", icon: "thought" },
          ],
          items: [
            { textKey: "s.1", answer: "saw", traps: { heard: "F1-T3", thinks: "F1-T2" } },
            { textKey: "s.2", answer: "thinks", locked: true },
            { textKey: "s.3", answer: "heard", traps: { saw: "F1-T3", thinks: "F1-T2" } },
          ],
        }
      : componentKind === "eliminate"
        ? {
            cards: "people",
            promptKey: "s.elim.prompt",
            expectedSurvivors: ["mei"],
          }
        : {
            unknown: "owner",
            questionKey: "s.accuse.q",
            confidence: true,
            allowCantTell: false,
          };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand-group">
          <div className="case-kicker">Component Sandbox (PC-08)</div>
          <h1 className="case-title">{key}</h1>
        </div>
        <a href="/" className="control-btn" style={{ textDecoration: "none" }}>
          Back to Case 1
        </a>
      </header>
      <main className="stage-main stage-main--m">
        {!Loaded ? (
          <div className="comic-panel" style={{ padding: "1rem" }}>
            Unknown sandbox component <code>{key}</code>.
          </div>
        ) : (
          <div className="comic-panel" style={{ padding: "1rem" }}>
            <Suspense fallback={<p>Loading component...</p>}>
              <Loaded
                config={config as never}
                mode="play"
                initialDraft={draft}
                hintLevel={0}
                context={{
                  world: SAMPLE_WORLD,
                  revealedClues: ["K1", "K2"],
                  wrongIndices: [],
                  workedIndices: [],
                  attempts: 0,
                  announce: () => {},
                }}
                resolveText={resolveText}
                speak={() => {}}
                onDraftChange={setDraft}
                onSubmit={setLastResult}
              />
            </Suspense>
          </div>
        )}

        <section className="comic-panel-sm" style={{ padding: "1rem" }}>
          <h2 style={{ fontSize: "0.95rem", fontWeight: 800, marginBottom: "0.5rem" }}>
            Last InteractionResult JSON
          </h2>
          <pre
            data-testid="sandbox-result-json"
            style={{
              margin: 0,
              fontSize: "0.8rem",
              background: "var(--comic-tint)",
              padding: "0.75rem",
              borderRadius: "8px",
              overflowX: "auto",
            }}
          >
            {lastResult ? JSON.stringify(lastResult, null, 2) : "No submission yet"}
          </pre>
        </section>
      </main>
    </div>
  );
};

