import React, { useEffect, useRef } from "react";
import type { CaseProgramV1, RuntimeRegistries, VMSnapshot } from "@dc/core";
import { formatClueSourceLabel } from "../components/shared/AttributeChips.js";

export type DrawerTab = "clues" | "notebook" | "casebook";

export interface EvidenceDrawerProps {
  openTab: DrawerTab | null;
  program: CaseProgramV1;
  snapshot: VMSnapshot;
  registries: RuntimeRegistries;
  resolveText: (key: string) => string;
  speak: (text: string) => void;
  onSelectTab: (tab: DrawerTab) => void;
  onClose: () => void;
}

export const EvidenceDrawer: React.FC<EvidenceDrawerProps> = ({
  openTab,
  program,
  snapshot,
  registries,
  resolveText,
  speak,
  onSelectTab,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (openTab !== null) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [openTab]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      onCloseRef.current();
    };

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutsideRef.current = isOutside(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutsideRef.current && isOutside(e)) {
        dialog.close();
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  const tabs: readonly DrawerTab[] = ["clues", "notebook", "casebook"];
  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      onSelectTab(tabs[(idx + 1) % tabs.length]!);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      onSelectTab(tabs[(idx - 1 + tabs.length) % tabs.length]!);
    }
  };

  const title =
    openTab === "notebook"
      ? "Detective Notebook"
      : openTab === "casebook"
        ? "Casebook Cards"
        : "Clue Board";

  return (
    <dialog
      ref={dialogRef}
      id="evidence-drawer"
      className="evidence-drawer"
      aria-labelledby="evidence-drawer-title"
      data-testid="evidence-drawer"
    >
      <div className="drawer-header">
        <h2 id="evidence-drawer-title" style={{ fontSize: "1.05rem", fontWeight: 800 }}>
          {title}
        </h2>
        <button
          type="button"
          autoFocus
          className="control-btn"
          data-testid="close-drawer-btn"
          aria-label="Close drawer"
          onClick={() => dialogRef.current?.close()}
        >
          Close
        </button>
      </div>

      {/* Drawer Tab Switcher */}
      <div
        role="tablist"
        aria-label="Evidence tabs"
        style={{
          display: "flex",
          gap: "0.4rem",
          padding: "0.65rem 1rem",
          borderBottom: "2px solid #e2e8f0",
          background: "var(--comic-tint)",
        }}
      >
        {(
          [
            ["clues", `Clues (${snapshot.tools.clues.length})`],
            ["notebook", "Notebook"],
            ["casebook", `Casebook (${snapshot.earnedCards.length})`],
          ] as const
        ).map(([id, label], idx) => (
          <button
            key={id}
            id={`drawer-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={openTab === id}
            aria-controls={`drawer-panel-${id}`}
            className="control-btn"
            style={{
              minHeight: "44px",
              flex: 1,
              fontSize: "0.75rem",
              background: openTab === id ? "var(--comic-cobalt)" : "#FFFFFF",
              color: openTab === id ? "#FFFFFF" : "var(--comic-ink)",
            }}
            onKeyDown={(e) => handleTabKeyDown(e, idx)}
            onClick={() => onSelectTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        className="drawer-body"
        data-testid="drawer-body"
        role="tabpanel"
        id={openTab ? `drawer-panel-${openTab}` : "drawer-panel-clues"}
        aria-labelledby={openTab ? `drawer-tab-${openTab}` : "drawer-tab-clues"}
      >
        {openTab === "clues" && (
          <>
            {snapshot.tools.clues.length === 0 ? (
              <p style={{ color: "var(--comic-muted)", fontWeight: 700 }}>
                No clues unlocked yet. Complete investigation steps to add clues here.
              </p>
            ) : (
              snapshot.tools.clues.map((clueId, idx) => {
                const clue = program.world?.clues[clueId];
                if (!clue) return null;
                const text = resolveText(clue.textKey);
                const sourceLabel = formatClueSourceLabel(clue.source);
                const actorName = clue.by ? (registries.cast.actors[clue.by]?.name ?? clue.by) : null;
                return (
                  <div
                    key={clueId}
                    data-testid={`drawer-clue-${clueId}`}
                    className="comic-panel-sm"
                    style={{
                      padding: "0.75rem",
                      background:
                        clue.source === "document"
                          ? "var(--comic-emerald-soft)"
                          : "var(--comic-amber-soft)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "0.5rem",
                      }}
                    >
                      <span style={{ fontSize: "0.75rem", fontWeight: 800 }}>
                        Clue {idx + 1} · {sourceLabel}
                        {actorName ? ` (${actorName})` : ""}
                      </span>
                      <button
                        type="button"
                        className="control-btn"
                        style={{ minHeight: "44px", minWidth: "44px", fontSize: "0.72rem" }}
                        onClick={() => speak(text)}
                      >
                        Speak
                      </button>
                    </div>
                    <div style={{ fontWeight: 800, marginTop: "0.35rem" }}>{text}</div>
                  </div>
                );
              })
            )}
          </>
        )}

        {openTab === "notebook" && (
          <>
            <div className="comic-panel-sm" style={{ padding: "0.85rem", background: "var(--comic-amber-soft)" }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "var(--comic-amber-text)" }}>
                Active Case: {resolveText(program.header.titleKey)}
              </div>
              <p style={{ margin: "0.3rem 0 0", fontWeight: 700 }}>
                Separate direct observations from guesses, then use your Clue Board to prove the answer.
              </p>
            </div>
            {snapshot.tools.notes.map((note) => (
              <div key={note.id} className="comic-panel-sm" style={{ padding: "0.75rem" }}>
                <div style={{ fontWeight: 700 }}>{resolveText(note.textKey)}</div>
              </div>
            ))}
          </>
        )}

        {openTab === "casebook" && (
          <>
            {snapshot.earnedCards.length === 0 ? (
              <p style={{ color: "var(--comic-muted)", fontWeight: 700 }}>
                Prove this case to earn your first Casebook card!
              </p>
            ) : (
              snapshot.earnedCards.map((unitId) => {
                const unit = registries.curriculum.units[unitId];
                if (!unit) return null;
                return (
                  <div key={unitId} className="comic-panel-sm" style={{ padding: "0.85rem", background: "var(--comic-sky)" }}>
                    <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
                      {unitId}: {unit.kidName}
                    </div>
                    <p style={{ margin: "0.3rem 0 0", fontWeight: 700 }}>{unit.card.rule}</p>
                    <p style={{ margin: "0.35rem 0 0", fontSize: "0.82rem", color: "var(--comic-muted)", fontWeight: 600 }}>
                      Example: {unit.card.example}
                    </p>
                  </div>
                );
              })
            )}
          </>
        )}
      </div>
    </dialog>
  );
};
