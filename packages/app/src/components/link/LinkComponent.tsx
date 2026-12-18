import React, { useEffect, useMemo, useState } from "react";
import { CompiledLinkConfigSchema, type CompiledLinkConfig } from "@dc/core";
import { evaluateLink } from "@dc/engine";
import type { ComponentHostProps } from "../../host/types.js";
import { DemoPointer } from "../shared/DemoPointer.js";

interface LinkEdge {
  from: string;
  to: string;
}

function parseLinkEdges(
  config: CompiledLinkConfig,
  initialDraft: unknown,
  workedIndices: readonly number[]
): LinkEdge[] {
  const workedSet = new Set(workedIndices);
  const rawEdges = (initialDraft as { edges?: LinkEdge[] } | undefined)?.edges ?? [];
  const edgeMap = new Map<string, LinkEdge>();

  for (const e of rawEdges) {
    if (e.from && e.to && e.from !== e.to) {
      edgeMap.set(`${e.from}->${e.to}`, { from: e.from, to: e.to });
    }
  }
  config.solution.forEach((sol, idx) => {
    if (sol.locked || workedSet.has(idx)) {
      edgeMap.set(`${sol.from}->${sol.to}`, { from: sol.from, to: sol.to });
    }
  });
  return [...edgeMap.values()];
}

export const LinkComponent: React.FC<ComponentHostProps<CompiledLinkConfig>> = ({
  config: rawConfig,
  mode,
  hidePrompt,
  hintLevel,
  initialDraft,
  context,
  resolveText,
  speak,
  onDraftChange,
  onSubmit,
}) => {
  const config = useMemo(() => CompiledLinkConfigSchema.parse(rawConfig), [rawConfig]);
  const workedIndices = context?.workedIndices ?? [];
  const isReadOnly = mode === "review";

  const [edges, setEdges] = useState<LinkEdge[]>(() =>
    parseLinkEdges(config, initialDraft, workedIndices)
  );
  const [pickedFrom, setPickedFrom] = useState<string | null>(null);
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [mountTime] = useState<number>(() => Date.now());

  useEffect(() => {
    setEdges(parseLinkEdges(config, initialDraft, workedIndices));
  }, [config, initialDraft, workedIndices]);

  const lockedEdgeKeys = useMemo(() => {
    const workedSet = new Set(workedIndices);
    const out = new Set<string>();
    config.solution.forEach((sol, idx) => {
      if (sol.locked || workedSet.has(idx)) out.add(`${sol.from}->${sol.to}`);
    });
    return out;
  }, [config.solution, workedIndices]);

  const nodeLabel = useMemo(() => {
    const map = new Map<string, string>();
    for (const nd of config.nodes) map.set(nd.id, resolveText(nd.labelKey));
    return (id: string) => map.get(id) ?? id;
  }, [config.nodes, resolveText]);

  if (mode === "demo") {
    const sol = config.solution[0]!;
    return (
      <div
        className="comic-panel-sm"
        style={{ padding: "1rem", background: "var(--comic-sky)" }}
        data-testid="link-demo-board"
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
            Watson&apos;s worked example (Link Cause -&gt; Effect)
          </div>
          <DemoPointer label="Linked here" />
        </div>
        <div className="comic-panel-sm" style={{ padding: "0.75rem", fontWeight: 700 }}>
          Locked link: <strong>{nodeLabel(sol.from)}</strong> -&gt; <strong>{nodeLabel(sol.to)}</strong>
        </div>
        <div style={{ marginTop: "0.9rem", display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            className="comic-btn comic-btn--primary"
            onClick={() =>
              onSubmit({
                status: "correct",
                traps: [],
                answer: { demoItemIndex: 0 },
                attempts: 1,
                hintsUsed: 0,
                durationMs: 0,
              })
            }
          >
            Got it — my turn
          </button>
        </div>
      </div>
    );
  }

  const commitEdges = (next: LinkEdge[]) => {
    setEdges(next);
    setValidationMsg(null);
    onDraftChange({ edges: next });
  };

  const handleNodeClick = (nodeId: string) => {
    if (isReadOnly) return;
    if (!pickedFrom) {
      setPickedFrom(nodeId);
      return;
    }
    if (pickedFrom === nodeId) {
      setPickedFrom(null);
      return;
    }
    const key = `${pickedFrom}->${nodeId}`;
    if (lockedEdgeKeys.has(key)) {
      setPickedFrom(null);
      return;
    }
    const exists = edges.some((e) => e.from === pickedFrom && e.to === nodeId);
    const next = exists
      ? edges.filter((e) => !(e.from === pickedFrom && e.to === nodeId))
      : [...edges, { from: pickedFrom, to: nodeId }];
    setPickedFrom(null);
    commitEdges(next);
  };

  const removeEdge = (from: string, to: string) => {
    if (isReadOnly || lockedEdgeKeys.has(`${from}->${to}`)) return;
    commitEdges(edges.filter((e) => !(e.from === from && e.to === to)));
  };

  const handleSubmit = () => {
    const res = evaluateLink(config, edges, workedIndices);
    if (!res.complete) {
      const msg = `Draw at least ${res.unplacedCount} more link arrow(s) before checking.`;
      setValidationMsg(msg);
      speak(msg);
      return;
    }
    onSubmit({
      status: res.status,
      traps: res.traps,
      answer: { edges },
      attempts: (context?.attempts ?? 0) + 1,
      hintsUsed: 0,
      durationMs: Math.max(0, Date.now() - mountTime),
    });
  };

  const leftNodes = config.nodes.filter((n) => n.group === "left" || n.group === "any");
  const rightNodes = config.nodes.filter((n) => n.group === "right");
  const showColumns = rightNodes.length > 0 && leftNodes.length > 0;
  const solutionSet = new Set(config.solution.map((s) => `${s.from}->${s.to}`));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }} data-testid="link-board">
      {!hidePrompt && (
        <h3 style={{ margin: 0, fontWeight: 800, fontSize: "1.02rem" }}>
          {config.promptKey
            ? resolveText(config.promptKey)
            : "Tap a starting card, then tap the card it leads to."}
        </h3>
      )}

      {mode === "review" && (
        <div className="comic-panel-sm review-summary-banner" data-testid="link-review-banner">
          <strong>Review Mode:</strong>{" "}
          Expected {config.solution.map((s) => `${nodeLabel(s.from)} -> ${nodeLabel(s.to)}`).join("; ")}
        </div>
      )}

      {validationMsg && (
        <div
          role="status"
          className="comic-panel-sm"
          style={{ padding: "0.7rem", background: "var(--comic-amber-soft)", fontWeight: 700 }}
        >
          {validationMsg}
        </div>
      )}

      {mode !== "review" && pickedFrom && (
        <div style={{ fontSize: "0.84rem", fontWeight: 700, color: "var(--comic-muted)" }}>
          Selected &ldquo;{nodeLabel(pickedFrom)}&rdquo; — now tap its target card (or tap again to cancel).
        </div>
      )}

      <div className={showColumns ? "link-columns" : "link-grid"}>
        <div className="link-col">
          {showColumns && <div className="link-col__header">Causes / Claims</div>}
          {(showColumns ? leftNodes : config.nodes).map((node) => {
            const label = resolveText(node.labelKey);
            const selected = pickedFrom === node.id;
            return (
              <div key={node.id} style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                <button
                  type="button"
                  data-testid={`link-node-${node.id}`}
                  aria-pressed={selected}
                  disabled={isReadOnly}
                  className={`comic-btn ${selected ? "comic-btn--primary" : "comic-btn--ghost"}`}
                  style={{ flex: 1, justifyContent: "flex-start" }}
                  onClick={() => handleNodeClick(node.id)}
                >
                  {label}
                </button>
                <button
                  type="button"
                  className="control-btn"
                  aria-label={`Read aloud: ${label}`}
                  onClick={() => speak(label)}
                >
                  Read
                </button>
              </div>
            );
          })}
        </div>

        {showColumns && (
          <div className="link-col">
            <div className="link-col__header">Effects / Reasons</div>
            {rightNodes.map((node) => {
              const label = resolveText(node.labelKey);
              const selected = pickedFrom === node.id;
              return (
                <div key={node.id} style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                  <button
                    type="button"
                    data-testid={`link-node-${node.id}`}
                    aria-pressed={selected}
                    disabled={isReadOnly}
                    className={`comic-btn ${selected ? "comic-btn--primary" : "comic-btn--ghost"}`}
                    style={{ flex: 1, justifyContent: "flex-start" }}
                    onClick={() => handleNodeClick(node.id)}
                  >
                    {label}
                  </button>
                  <button
                    type="button"
                    className="control-btn"
                    aria-label={`Read aloud: ${label}`}
                    onClick={() => speak(label)}
                  >
                    Read
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div
        className={`comic-panel-sm ${hintLevel >= 1 && hintLevel < 3 && !isReadOnly && context?.wrongIndices?.length ? "hint-target-highlight" : ""}`}
        style={{ padding: "0.8rem", background: "var(--comic-tint)" }}
      >
        <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "var(--comic-cobalt)", marginBottom: "0.45rem" }}>
          Connected Arrows ({edges.length} / {config.solution.length} needed):
        </div>
        {edges.length === 0 ? (
          <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--comic-muted)" }}>
            No arrows drawn yet.
          </div>
        ) : (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
            {edges.map((e) => {
              const key = `${e.from}->${e.to}`;
              const locked = lockedEdgeKeys.has(key);
              const isValid = solutionSet.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  data-testid={`link-edge-${e.from}-${e.to}`}
                  disabled={locked || isReadOnly}
                  className={`pill-badge ${mode === "review" ? (isValid ? "pill-badge--emerald" : "pill-badge--crimson") : ""}`}
                  style={{ cursor: locked || isReadOnly ? "default" : "pointer", minHeight: "36px" }}
                  onClick={() => removeEdge(e.from, e.to)}
                  title={locked ? "Worked example locked" : "Tap to remove link"}
                >
                  <span>{nodeLabel(e.from)}</span>
                  <svg width="16" height="14" viewBox="0 0 18 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ margin: "0 0.25rem", verticalAlign: "middle" }}>
                    <line x1="1" y1="7" x2="15" y2="7" />
                    <polyline points="10 2 16 7 10 12" />
                  </svg>
                  <span>{nodeLabel(e.to)}</span>
                  {locked ? " (Locked)" : isReadOnly ? (isValid ? " ✓" : " ✗") : " ×"}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {mode !== "review" && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            data-testid="link-submit"
            className="comic-btn comic-btn--primary"
            onClick={handleSubmit}
          >
            Check Links
          </button>
        </div>
      )}
    </div>
  );
};
