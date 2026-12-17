import React, { useEffect, useState } from "react";
import type { Beat } from "@dc/core";

const SPEAKER_BADGE_COLORS: Record<string, string> = {
  bumble: "#F59E0B",
  hasty: "#FB7185",
  ali: "#34D399",
  watson: "#93C5FD",
  mei: "#C4B5FD",
  raj: "#FDBA74",
  nina: "#5EEAD4",
  tomas: "#FDBA74",
  leo: "#A5B4FC",
  prof_lim: "#86EFAC",
  chef_hana: "#FED7AA",
  sam: "#FDE047",
  narrator: "#E2E8F0",
};

export interface DialogueBubbleProps {
  speakerId?: string | undefined;
  speakerName: string;
  beat: Beat;
  pointerPercent: number;
  text: string;
  isFeedback?: boolean;
  onSpeak: () => void;
  onAdvance: () => void;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export const DialogueBubble: React.FC<DialogueBubbleProps> = ({
  speakerId,
  speakerName,
  beat,
  pointerPercent,
  text,
  isFeedback = false,
  onSpeak,
  onAdvance,
}) => {
  const [revealed, setRevealed] = useState<{ text: string; count: number }>(() => ({
    text,
    count: prefersReducedMotion() ? text.length : 0,
  }));

  const currentCount =
    revealed.text === text ? revealed.count : prefersReducedMotion() ? text.length : 0;

  useEffect(() => {
    if (prefersReducedMotion()) {
      setRevealed({ text, count: text.length });
      return;
    }

    setRevealed({ text, count: 0 });
    const id = globalThis.setInterval(() => {
      setRevealed((prev) => {
        const base = prev.text === text ? prev.count : 0;
        if (base >= text.length) {
          globalThis.clearInterval(id);
          return prev.text === text ? prev : { text, count: text.length };
        }
        return { text, count: Math.min(text.length, base + 4) };
      });
    }, 16);
    return () => globalThis.clearInterval(id);
  }, [text]);

  const isTyping = currentCount < text.length;
  const shownText = isTyping ? text.slice(0, currentCount) : text;
  const badgeColor = SPEAKER_BADGE_COLORS[speakerId ?? "narrator"] ?? "#E2E8F0";

  const handleTap = () => {
    if (isTyping) {
      setRevealed({ text, count: text.length });
      return;
    }
    onAdvance();
  };

  return (
    <div className="speech-wrap">
      <div
        className="comic-panel speech-bubble"
        style={isFeedback ? { background: "var(--comic-crimson-soft)" } : undefined}
        data-testid="dialogue-bubble"
      >
        <svg
          className="speech-pointer"
          style={{ left: `${pointerPercent}%` }}
          viewBox="0 0 26 16"
          aria-hidden="true"
        >
          <polygon
            points="13,1 25,16 1,16"
            fill={isFeedback ? "#FFE4E6" : "#FFFFFF"}
          />
          <polyline
            points="1,16 13,1 25,16"
            fill="none"
            stroke="#0F172A"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.5rem",
            marginBottom: "0.4rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span className="speaker-badge" style={{ background: badgeColor }}>
              {speakerName}
            </span>
            <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--comic-muted)", textTransform: "capitalize" }}>
              {beat} beat
            </span>
          </div>
          <button
            type="button"
            className="control-btn"
            style={{ minHeight: "44px", minWidth: "44px", fontSize: "0.75rem" }}
            aria-label={`Read ${speakerName}'s line aloud`}
            onClick={onSpeak}
          >
            Read line
          </button>
        </div>

        <button
          type="button"
          className="dialogue-tap"
          data-testid="dialogue-tap-area"
          onClick={handleTap}
        >
          <p className="dialogue-line" data-testid="dialogue-text">
            {shownText}
          </p>
          <span style={{ display: "inline-block", marginTop: "0.25rem", fontSize: "0.75rem", fontWeight: 700, color: "var(--comic-muted)" }}>
            {isTyping ? "Tap to show full line" : "Tap line to continue"}
          </span>
        </button>

        <div className="dialogue-footer">
          <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--comic-muted)" }}>
            {isFeedback ? "Watson tip — check your cards and try again" : "Story progress saved automatically"}
          </span>
          <button
            type="button"
            data-testid="dialogue-next-btn"
            data-typing={String(isTyping)}
            className="comic-btn comic-btn--primary"
            onClick={handleTap}
          >
            {isTyping ? "Skip" : isFeedback ? "Try again" : "Next line"}
          </button>
        </div>
      </div>
    </div>
  );
};
