import React, { useRef } from "react";
import type { Beat } from "@dc/core";

const BEAT_ORDER: readonly Beat[] = ["hook", "model", "try", "prove", "name", "carry"];
const BEAT_LABELS: Record<Beat, string> = {
  hook: "Hook",
  model: "Model",
  try: "Try",
  prove: "Prove",
  name: "Name",
  carry: "Carry",
};

export interface TopBarProps {
  kicker: string;
  title: string;
  currentBeat?: Beat;
  reputationStars?: number;
  showCaseProgress?: boolean;
  readAloud: boolean;
  isSpeaking: boolean;
  textSize: "s" | "m" | "l";
  onToggleReadAloud: () => void;
  onChangeTextSize: (size: "s" | "m" | "l") => void;
  onToggleDebug?: () => void;
  onBackToCases?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  kicker,
  title,
  currentBeat = "hook",
  reputationStars = 3,
  showCaseProgress = true,
  readAloud,
  isSpeaking,
  textSize,
  onToggleReadAloud,
  onChangeTextSize,
  onToggleDebug,
  onBackToCases,
}) => {
  const tapCountRef = useRef(0);
  const lastTapRef = useRef(0);
  const currentBeatIdx = BEAT_ORDER.indexOf(currentBeat);

  const handleVersionTap = () => {
    if (!onToggleDebug) return;
    const now = Date.now();
    if (now - lastTapRef.current > 1800) {
      tapCountRef.current = 0;
    }
    lastTapRef.current = now;
    tapCountRef.current += 1;
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      onToggleDebug();
    }
  };

  return (
    <header className="top-bar">
      <div className="brand-group">
        {onBackToCases && (
          <button
            type="button"
            className="control-btn"
            data-testid="back-to-cases-btn"
            aria-label="Back to Casebook list"
            onClick={onBackToCases}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            <span>Cases</span>
          </button>
        )}
        <div className="crest-badge" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="7" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="case-kicker">{kicker}</div>
          <h1 className="case-title">{title}</h1>
        </div>
      </div>

      {/* 6-Beat Progress Strip */}
      {showCaseProgress && (
        <div className="beat-strip" aria-label="Case progress">
          {BEAT_ORDER.map((beat, idx) => {
            const stateClass =
              idx === currentBeatIdx
                ? "beat-pill--active"
                : idx < currentBeatIdx
                  ? "beat-pill--done"
                  : "";
            return (
              <React.Fragment key={beat}>
                {idx > 0 && (
                  <span aria-hidden="true" style={{ fontSize: "0.75rem", color: "var(--comic-muted)" }}>
                    &rsaquo;
                  </span>
                )}
                <span className={`beat-pill ${stateClass}`}>{BEAT_LABELS[beat]}</span>
              </React.Fragment>
            );
          })}
        </div>
      )}

      <div className="top-controls">
        {/* Reputation Stars */}
        {showCaseProgress && (
          <div
            className="stars-pill"
            data-testid="stars-display"
            aria-label={`${reputationStars} of 3 reputation stars`}
          >
            {[0, 1, 2].map((idx) => (
              <svg
                key={idx}
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill={idx < reputationStars ? "#F59E0B" : "#E2E8F0"}
                stroke="#0F172A"
                strokeWidth="2"
                aria-hidden="true"
              >
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
            ))}
          </div>
        )}

        {/* Read-Aloud Toggle */}
        <button
          type="button"
          className="control-btn"
          data-testid="tts-toggle"
          aria-pressed={readAloud}
          onClick={onToggleReadAloud}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          </svg>
          <span>{readAloud ? "Read-Aloud On" : "Read-Aloud Off"}</span>
          {readAloud && isSpeaking && (
            <span className="audio-wave" aria-hidden="true">
              <span className="audio-bar" />
              <span className="audio-bar" />
              <span className="audio-bar" />
            </span>
          )}
        </button>

        {/* S / M / L Text Size */}
        <div className="size-group" role="group" aria-label="Text size">
          {(["s", "m", "l"] as const).map((size) => (
            <button
              key={size}
              type="button"
              data-testid={`size-${size}`}
              aria-pressed={textSize === size}
              aria-label={`Text size ${size.toUpperCase()}`}
              className={`size-btn${size === "m" ? " size-btn--mid" : ""}`}
              onClick={() => onChangeTextSize(size)}
            >
              {size.toUpperCase()}
            </button>
          ))}
        </div>

        {/* Hidden 5-tap Debug Trigger */}
        {onToggleDebug && (
          <button
            type="button"
            className="version-chip"
            data-testid="version-badge"
            aria-label="Version 0.1.0"
            onClick={handleVersionTap}
          >
            v0.1.0
          </button>
        )}
      </div>
    </header>
  );
};

