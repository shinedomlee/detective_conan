import React, { useState } from "react";

function isRunningStandalone(): boolean {
  if (typeof window === "undefined") return true;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia?.("(display-mode: standalone)")?.matches === true
  );
}

function isSafariTouchDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isTouch = navigator.maxTouchPoints > 0;
  return isTouch && /Safari/i.test(ua) && !/Chrome|CriOS|FxiOS/i.test(ua);
}

export const IpadInstallBanner: React.FC = () => {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || isRunningStandalone() || !isSafariTouchDevice()) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Add to Home Screen tip"
      className="comic-panel-sm"
      style={{
        padding: "0.75rem 1rem",
        background: "var(--comic-amber-soft)",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "0.75rem",
      }}
    >
      <div style={{ fontSize: "0.85rem", fontWeight: 700, flex: "1 1 260px" }}>
        <strong>Parent Tip (iPad Offline Save):</strong> Tap Safari&apos;s{" "}
        <strong>Share &rarr; Add to Home Screen</strong> before starting — Home-Screen apps keep separate storage from Safari and stay immune to Safari&apos;s 7-day cleanup.
      </div>
      <button type="button" className="control-btn" onClick={() => setDismissed(true)}>
        Got it
      </button>
    </div>
  );
};

