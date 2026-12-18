import React, { useEffect, useMemo, useRef, useState } from "react";
import { CompiledEliminateConfigSchema, type CompiledEliminateConfig } from "@dc/core";
import {
  evaluateEliminate,
  getVisibleEntityAttributes,
  resolveEliminateTraps,
  resolveExpectedSurvivors,
} from "@dc/engine";
import type { ComponentHostProps } from "../../host/types.js";
import { AttributeChips } from "../shared/AttributeChips.js";

const SUSPECT_COLORS: Record<string, { coat: string; skin: string; cap: string | null }> = {
  ali: { coat: "#BE123C", skin: "#FDE68A", cap: "#BE123C" },
  mei: { coat: "#1D4ED8", skin: "#FDE68A", cap: null },
  raj: { coat: "#0F766E", skin: "#FED7AA", cap: "#0284C7" },
  nina: { coat: "#0D9488", skin: "#FDE68A", cap: null },
  tomas: { coat: "#EA580C", skin: "#FED7AA", cap: "#FACC15" },
  leo: { coat: "#4338CA", skin: "#FDE68A", cap: null },
  prof_lim: { coat: "#0F766E", skin: "#FDE68A", cap: null },
  chef_hana: { coat: "#F8FAFC", skin: "#FED7AA", cap: "#FFFFFF" },
  sam: { coat: "#CA8A04", skin: "#FDE68A", cap: "#1D4ED8" },
};

function parseDraftEliminated(
  initialDraft: unknown,
  entityIds: readonly string[],
  workedIndices: readonly number[]
): string[] {
  const workedIds = workedIndices.map((idx) => entityIds[idx]).filter((x): x is string => Boolean(x));
  const raw = (initialDraft as { eliminated?: string[] } | undefined)?.eliminated ?? [];
  return [...new Set([...raw, ...workedIds])];
}

export const EliminateComponent: React.FC<ComponentHostProps<CompiledEliminateConfig>> = ({
  config: rawConfig,
  mode,
  hidePrompt,
  hintLevel,
  initialDraft,
  context,
  resolveText,
  onDraftChange,
  onSubmit,
}) => {
  const config = useMemo(() => CompiledEliminateConfigSchema.parse(rawConfig), [rawConfig]);
  const world = context?.world;
  const revealedClues = context?.revealedClues ?? [];
  const workedIndices = context?.workedIndices ?? [];
  const wrongIndices = context?.wrongIndices ?? [];
  const collection = world?.collections[config.cards] ?? {};
  const entityIds = useMemo(() => Object.keys(collection), [collection]);
  const workedSet = useMemo(() => new Set(workedIndices), [workedIndices]);
  const wrongSet = useMemo(() => new Set(wrongIndices), [wrongIndices]);

  const [eliminated, setEliminated] = useState<string[]>(() =>
    parseDraftEliminated(initialDraft, entityIds, workedIndices)
  );
  const eliminatedRef = useRef(eliminated);
  eliminatedRef.current = eliminated;
  const [mountTime] = useState<number>(() => Date.now());

  useEffect(() => {
    const synced = parseDraftEliminated(initialDraft, entityIds, workedIndices);
    eliminatedRef.current = synced;
    setEliminated(synced);
  }, [entityIds, initialDraft, workedIndices]);

  const toggleEntity = (idx: number, entityId: string) => {
    if (mode === "review" || workedSet.has(idx)) return;
    const prev = eliminatedRef.current;
    const next = prev.includes(entityId)
      ? prev.filter((id) => id !== entityId)
      : [...prev, entityId];
    eliminatedRef.current = next;
    setEliminated(next);
    onDraftChange({ eliminated: next });
  };

  const handleSubmit = () => {
    if (!world) return;
    const evalRes = evaluateEliminate(config, world, eliminated);
    const traps = resolveEliminateTraps(config, world, eliminated, evalRes.wrongIds);
    onSubmit({
      status: evalRes.status,
      traps,
      answer: { eliminated },
      attempts: (context?.attempts ?? 0) + 1,
      hintsUsed: 0,
      durationMs: Math.max(0, Date.now() - mountTime),
    });
  };

  const expectedSurvivorSet = useMemo(
    () => (world ? new Set(resolveExpectedSurvivors(config, world)) : new Set<string>()),
    [config, world]
  );

  const hintTargetIdx =
    hintLevel >= 1 && hintLevel < 3 && mode !== "review"
      ? (wrongIndices[0] ?? -1)
      : -1;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }} data-testid="eliminate-board">
      {!hidePrompt && config.promptKey && (
        <p style={{ margin: 0, fontWeight: 700, color: "var(--comic-muted)" }}>
          {resolveText(config.promptKey)}
        </p>
      )}

      <div className="suspects-grid">
        {entityIds.map((entityId, idx) => {
          const isLocked = workedSet.has(idx);
          const isReadOnly = isLocked || mode === "review";
          const isWrong = wrongSet.has(idx);
          const isEliminated = eliminated.includes(entityId);
          const shouldSurvive = expectedSurvivorSet.has(entityId);
          const matchedInReview = isEliminated ? !shouldSurvive : shouldSurvive;
          const actorName =
            context?.cast?.[entityId]?.name ?? entityId.charAt(0).toUpperCase() + entityId.slice(1);
          const visibleAttrs = world
            ? getVisibleEntityAttributes(world, config.cards, entityId, revealedClues)
            : {};
          const palette = SUSPECT_COLORS[entityId] ?? {
            coat: "#334155",
            skin: "#FDE68A",
            cap: null,
          };

          return (
            <button
              key={entityId}
              type="button"
              data-testid={`suspect-card-${entityId}`}
              aria-pressed={isEliminated}
              disabled={isReadOnly}
              className={`comic-panel-sm${hintTargetIdx === idx && !isReadOnly ? " hint-target-highlight" : ""}`}
              onClick={() => toggleEntity(idx, entityId)}
              style={{
                padding: "0.75rem",
                textAlign: "left",
                display: "flex",
                alignItems: "center",
                gap: "0.75rem",
                minHeight: "76px",
                cursor: isReadOnly ? "default" : "pointer",
                borderColor: isWrong ? "var(--comic-crimson)" : "var(--comic-ink)",
                background: isWrong
                  ? "var(--comic-crimson-soft)"
                  : isEliminated
                    ? "#F1F5F9"
                    : "var(--comic-paper)",
                opacity: isEliminated ? 0.78 : 1,
              }}
            >
              <svg
                width="52"
                height="52"
                viewBox="0 0 60 60"
                aria-hidden="true"
                style={{
                  flexShrink: 0,
                  borderRadius: "10px",
                  border: "2px solid var(--comic-ink)",
                  background: "var(--comic-sky)",
                }}
              >
                <circle cx="30" cy="28" r="14" fill={palette.skin} stroke="#0F172A" strokeWidth="2" />
                <path
                  d="M 14 56 C 14 40 46 40 46 56 Z"
                  fill={palette.coat}
                  stroke="#0F172A"
                  strokeWidth="2"
                />
                {palette.cap && (
                  <path
                    d="M 16 22 C 18 10 42 10 44 22 Z"
                    fill={palette.cap}
                    stroke="#0F172A"
                    strokeWidth="2"
                  />
                )}
              </svg>

              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.35rem" }}>
                  <span
                    style={{
                      fontWeight: 800,
                      textDecoration: isEliminated ? "line-through" : "none",
                    }}
                  >
                    {actorName}
                  </span>
                  <div style={{ display: "flex", gap: "0.25rem", flexWrap: "wrap", justifyContent: "flex-end" }}>
                    {isLocked && (
                      <span
                        data-testid={`suspect-locked-${entityId}`}
                        style={{
                          fontSize: "0.68rem",
                          fontWeight: 800,
                          padding: "0.15rem 0.45rem",
                          borderRadius: "6px",
                          background: "var(--comic-amber-soft)",
                          border: "1.5px solid var(--comic-ink)",
                          color: "var(--comic-ink)",
                        }}
                      >
                        Worked hint (Locked)
                      </span>
                    )}
                    {isWrong && (
                      <span
                        style={{
                          fontSize: "0.68rem",
                          fontWeight: 800,
                          padding: "0.15rem 0.45rem",
                          borderRadius: "6px",
                          background: "var(--comic-crimson)",
                          color: "#FFFFFF",
                        }}
                      >
                        Check clue!
                      </span>
                    )}
                    {isEliminated && (
                      <span
                        style={{
                          fontSize: "0.7rem",
                          fontWeight: 800,
                          padding: "0.15rem 0.45rem",
                          borderRadius: "6px",
                          background: "var(--comic-ink)",
                          color: "#FFFFFF",
                        }}
                      >
                        Ruled out
                      </span>
                    )}
                    {mode === "review" && (
                      <span className={`pill-badge ${matchedInReview ? "pill-badge--emerald" : "pill-badge--crimson"}`}>
                        {shouldSurvive ? "Expected: Keep" : "Expected: Cross out"}
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--comic-muted)", marginTop: "0.2rem" }}>
                  {Object.keys(visibleAttrs).length > 0 ? (
                    <AttributeChips attrs={Object.entries(visibleAttrs)} />
                  ) : (
                    "No visible attributes yet"
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {mode !== "review" && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            data-testid="eliminate-submit-btn"
            className="comic-btn comic-btn--primary"
            onClick={handleSubmit}
          >
            Check suspects
          </button>
        </div>
      )}
    </div>
  );
};
