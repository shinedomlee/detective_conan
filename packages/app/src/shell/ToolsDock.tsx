import React from "react";
import type { ToolId } from "@dc/core";
import type { DrawerTab } from "../tools/EvidenceDrawer.js";

export interface ToolsDockProps {
  unlockedTools: readonly ToolId[];
  clueCount: number;
  cardCount: number;
  activeDrawerTab: DrawerTab | null;
  onOpenDrawer: (tab: DrawerTab) => void;
  onExportBackup: () => void;
}

export const ToolsDock: React.FC<ToolsDockProps> = ({
  unlockedTools,
  clueCount,
  cardCount,
  activeDrawerTab,
  onOpenDrawer,
  onExportBackup,
}) => {
  const casebookUnlocked = unlockedTools.includes("casebook") || cardCount > 0;
  return (
    <footer className="tools-dock">
      <div className="tools-dock-inner">
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
          <button
            type="button"
            data-testid="dock-clues-btn"
            aria-expanded={activeDrawerTab === "clues"}
            aria-controls="evidence-drawer"
            className="control-btn"
            style={{ background: "var(--comic-sky)" }}
            onClick={() => onOpenDrawer("clues")}
          >
            <span>Clue Board</span>
            <span
              data-testid="clue-count-badge"
              style={{
                padding: "0.1rem 0.45rem",
                borderRadius: "6px",
                background: "var(--comic-cobalt)",
                color: "#FFFFFF",
                fontSize: "0.75rem",
              }}
            >
              {clueCount}
            </span>
          </button>

          <button
            type="button"
            data-testid="dock-notebook-btn"
            aria-expanded={activeDrawerTab === "notebook"}
            aria-controls="evidence-drawer"
            className="control-btn"
            onClick={() => onOpenDrawer("notebook")}
          >
            Notebook
          </button>

          <button
            type="button"
            data-testid="dock-casebook-btn"
            aria-expanded={activeDrawerTab === "casebook"}
            aria-controls="evidence-drawer"
            className="control-btn"
            style={!casebookUnlocked ? { opacity: 0.78 } : undefined}
            onClick={() => onOpenDrawer("casebook")}
          >
            <span>Casebook</span>
            {cardCount > 0 && (
              <span
                style={{
                  padding: "0.1rem 0.45rem",
                  borderRadius: "6px",
                  background: "var(--comic-emerald)",
                  color: "#FFFFFF",
                  fontSize: "0.75rem",
                }}
              >
                {cardCount}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          className="control-btn tools-backup-btn"
          style={{ fontSize: "0.75rem" }}
          onClick={onExportBackup}
        >
          Backup JSON
        </button>
      </div>
    </footer>
  );
};
