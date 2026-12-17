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
  "s.ch.prompt": "Pick the rule that fits every boarding gate test.",
  "s.ch.o1": "Only Tokyo flight passes unlock Gate 7.",
  "s.ch.o2": "Red hats unlock Gate 7.",
  "s.ch.e1": "Tokyo pass opened Gate 7.",
  "s.ch.e2": "Red hat passenger stayed locked out.",
  "s.lk.prompt": "Connect each physical cause to what actually happened.",
  "s.lk.c1": "Open window breeze",
  "s.lk.e1": "First domino fell",
  "s.lk.decoy": "Lucky green pencil",
  "s.pr.prompt": "Test one wing setting at a time against the baseline.",
  "s.pr.fw": "Wing Fold",
  "s.pr.fp": "Paper Weight",
  "s.pr.o1": "Wide",
  "s.pr.o2": "Narrow",
  "s.pr.p1": "Light",
  "s.pr.p2": "Heavy",
  "s.pr.r0": "Flew 4m",
  "s.pr.r1": "Flew 7m",
  "s.pr.r2": "Flew 5m",
  "s.pr.c1": "Narrow wing flies farther.",
  "s.pr.c2": "Heavy paper won by luck.",
  "s.mt.prompt": "Rate how likely each draw is from 0% to 100%.",
  "s.mt.s0": "Impossible",
  "s.mt.s1": "Possible",
  "s.mt.s2": "Likely",
  "s.mt.s3": "Certain",
  "s.mt.i1": "Drawing a red token from 9 red and 1 blue.",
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
  const requestedMode =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("mode") === "review"
      ? "review"
      : "play";
  const defaultDraft =
    requestedMode === "review" && componentKind === "choose"
      ? { selectedOptionId: "o2", supportClueId: "e2" }
      : undefined;
  const [draft, setDraft] = useState<unknown>(defaultDraft);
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
                  : componentKind === "choose"
                    ? {
                        promptKey: "s.ch.prompt",
                        options: [
                          { id: "o1", textKey: "s.ch.o1" },
                          { id: "o2", textKey: "s.ch.o2" },
                        ],
                        answer: "o1",
                        evidence: [
                          { id: "e1", textKey: "s.ch.e1" },
                          { id: "e2", textKey: "s.ch.e2" },
                        ],
                        validSupportClues: ["e1"],
                        traps: { o2: "E1-T1" },
                        wrongClueTrap: "E1-T2",
                      }
                    : componentKind === "link"
                      ? {
                          promptKey: "s.lk.prompt",
                          nodes: [
                            { id: "c1", labelKey: "s.lk.c1", group: "left" },
                            { id: "decoy", labelKey: "s.lk.decoy", group: "left" },
                            { id: "e1", labelKey: "s.lk.e1", group: "right" },
                          ],
                          solution: [{ from: "c1", to: "e1" }],
                          traps: { "decoy->e1": "I5-T1" },
                        }
                      : componentKind === "probe"
                        ? {
                            promptKey: "s.pr.prompt",
                            targetFactor: "wing",
                            factors: [
                              {
                                id: "wing",
                                labelKey: "s.pr.fw",
                                options: [
                                  { id: "wide", labelKey: "s.pr.o1" },
                                  { id: "narrow", labelKey: "s.pr.o2" },
                                ],
                              },
                              {
                                id: "paper",
                                labelKey: "s.pr.fp",
                                options: [
                                  { id: "light", labelKey: "s.pr.p1" },
                                  { id: "heavy", labelKey: "s.pr.p2" },
                                ],
                              },
                            ],
                            baseline: { wing: "wide", paper: "light" },
                            baselineResultKey: "s.pr.r0",
                            outcomes: [{ when: { wing: "narrow", paper: "light" }, resultKey: "s.pr.r1" }],
                            defaultResultKey: "s.pr.r2",
                            conclusions: [
                              { id: "c1", textKey: "s.pr.c1" },
                              { id: "c2", textKey: "s.pr.c2" },
                            ],
                            answer: "c1",
                            requireFairTest: true,
                            unfairTestTrap: "I1-T1",
                            traps: { c2: "I1-T2" },
                          }
                        : componentKind === "meter"
                          ? {
                              promptKey: "s.mt.prompt",
                              stops: [
                                { id: "impossible", labelKey: "s.mt.s0", value: 0 },
                                { id: "possible", labelKey: "s.mt.s1", value: 40 },
                                { id: "likely", labelKey: "s.mt.s2", value: 75 },
                                { id: "certain", labelKey: "s.mt.s3", value: 100 },
                              ],
                              items: [
                                {
                                  textKey: "s.mt.i1",
                                  answer: "likely",
                                  acceptedStops: ["possible"],
                                  traps: { certain: "I3-T1" },
                                },
                              ],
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
          <div className="case-kicker">Component Sandbox (PC-08) · mode={requestedMode}</div>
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
                mode={requestedMode}
                initialDraft={draft}
                hintLevel={0}
                context={{
                  world: SAMPLE_WORLD,
                  proofs: { owner: { answer: "mei", sets: [["K1", "K2"]] } },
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

