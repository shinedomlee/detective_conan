import React from "react";

export interface WatsonCoPlayCardProps {
  watsonCoPlay: boolean;
  stepId: string;
  mode?: "cue" | "rate";
  promptText?: string;
  currentRating?: "clear" | "needs_work";
  onRate?: (rating: "clear" | "needs_work") => void;
}

export const WatsonCoPlayCard: React.FC<WatsonCoPlayCardProps> = ({
  watsonCoPlay,
  stepId,
  mode = "rate",
  promptText,
  currentRating,
  onRate,
}) => {
  if (!watsonCoPlay) return null;

  const message =
    promptText ??
    (mode === "cue"
      ? "Ask your child why their chosen clue fits before checking the answer."
      : "Ask your child to explain why these clues prove their conclusion before submitting.");

  return (
    <aside
      className="watson-coplay-card comic-panel-sm"
      data-testid={mode === "cue" ? "watson-coplay-cue" : "watson-coplay-card"}
      data-step-id={stepId}
      aria-label="Parent co-play prompt"
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "0.5rem",
        }}
      >
        <div>
          <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
            Watson Co-Play Prompt (Parent Optional)
          </div>
          <p style={{ fontSize: "0.86rem", fontWeight: 600, marginTop: "0.15rem" }}>
            {message}
          </p>
        </div>
        {mode === "rate" && onRate && (
          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
            <button
              type="button"
              className={`comic-btn ${currentRating === "clear" ? "comic-btn--emerald" : ""}`}
              style={{ minHeight: "38px", padding: "0.35rem 0.8rem", fontSize: "0.82rem" }}
              aria-pressed={currentRating === "clear"}
              data-testid="watson-rate-clear"
              onClick={() => onRate("clear")}
            >
              Clear
            </button>
            <button
              type="button"
              className={`comic-btn ${currentRating === "needs_work" ? "comic-btn--amber" : ""}`}
              style={{ minHeight: "38px", padding: "0.35rem 0.8rem", fontSize: "0.82rem" }}
              aria-pressed={currentRating === "needs_work"}
              data-testid="watson-rate-needs-work"
              onClick={() => onRate("needs_work")}
            >
              Needs work
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
