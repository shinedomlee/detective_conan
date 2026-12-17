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
  "s.venn.prompt": "Sort each clue card into Blue Ribbon, Green Tag, or Both.",
  "s.v.c1": "Blue ribbon",
  "s.v.c2": "Green tag",
  "s.v.i1": "Ali's bag (ribbon only)",
  "s.v.i2": "Mei's bag (ribbon and tag)",
  "s.seg.prompt": "Tap | where the sighting stops and the guess starts.",
  "s.seg.l": "Saw it",
  "s.seg.r": "Thinks it",
  "s.seg.t1": "I saw a red tag,",
  "s.seg.t2": "so Ali must be",
  "s.seg.t3": "late.",
  "s.tl.prompt": "Order the events around the missing trolley window.",
  "s.tl.win": "Vanishing window",
  "s.tl.e1": "Bumble parks trolley",
  "s.tl.e2": "Crew enters lounge",
  "s.grid.prompt": "Tick ✓ for each passenger's flight.",
  "s.g.r1": "Ali",
  "s.g.r2": "Mei",
  "s.g.c1": "Osaka",
  "s.g.c2": "Tokyo",
  "s.sup.prompt": "Test each witness story — which avoids a clash?",
  "s.sup.1": "Only Ali opened the locker.",
  "s.sup.2": "The locker key stayed with Mei.",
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
        : componentKind === "venn"
          ? {
              promptKey: "s.venn.prompt",
              circles: [
                { id: "ribbon", labelKey: "s.v.c1" },
                { id: "tag", labelKey: "s.v.c2" },
              ],
              items: [
                { textKey: "s.v.i1", answer: "ribbon", locked: true },
                { textKey: "s.v.i2", answer: "ribbon+tag", traps: { neither: "F2-T1" } },
              ],
            }
          : componentKind === "segment"
            ? {
                promptKey: "s.seg.prompt",
                items: [
                  {
                    tokenKeys: ["s.seg.t1", "s.seg.t2", "s.seg.t3"],
                    splitAfter: 0,
                    leftLabelKey: "s.seg.l",
                    rightLabelKey: "s.seg.r",
                    traps: { "1": "F1-T1" },
                  },
                ],
              }
            : componentKind === "timeline"
              ? {
                  promptKey: "s.tl.prompt",
                  window: { startIndex: 0, endIndex: 1, labelKey: "s.tl.win" },
                  events: [
                    { id: "e1", textKey: "s.tl.e1", position: 0 },
                    { id: "e2", textKey: "s.tl.e2", position: 1 },
                  ],
                }
              : componentKind === "grid"
                ? {
                    promptKey: "s.grid.prompt",
                    rows: [
                      { id: "ali", labelKey: "s.g.r1" },
                      { id: "mei", labelKey: "s.g.r2" },
                    ],
                    cols: [
                      { id: "osaka", labelKey: "s.g.c1" },
                      { id: "tokyo", labelKey: "s.g.c2" },
                    ],
                    solution: { ali: "osaka", mei: "tokyo" },
                    traps: { "ali:tokyo": "D6-T2" },
                  }
                : componentKind === "suppose"
                  ? {
                      promptKey: "s.sup.prompt",
                      statements: [
                        { id: "st1", speaker: "ali", textKey: "s.sup.1", clashesWith: ["st2"] },
                        { id: "st2", speaker: "mei", textKey: "s.sup.2", clashesWith: ["st1"] },
                      ],
                      answer: "st2",
                      traps: { st1: "D5-T1" },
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

