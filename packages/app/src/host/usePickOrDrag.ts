import { useCallback, useEffect, useRef, useState } from "react";
import type React from "react";

export interface ActiveDrag {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface UsePickOrDragOptions {
  onDropItem: (itemId: string, targetZone: string) => void;
  announce?: (msg: string) => void;
}

const DRAG_THRESHOLD_PX = 8;

function findDropZoneAtPoint(clientX: number, clientY: number): string | null {
  if (typeof document === "undefined" || typeof document.elementsFromPoint !== "function") {
    return null;
  }
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const el of elements) {
    if (el instanceof HTMLElement) {
      const zoneEl = el.closest("[data-drop-zone]");
      if (zoneEl instanceof HTMLElement && zoneEl.dataset["dropZone"]) {
        return zoneEl.dataset["dropZone"];
      }
    }
  }
  return null;
}

/**
 * Dual-input pointer-drag + tap-to-pick/tap-to-place hook (`PC-03`).
 * Supports iPad touch, desktop mouse, and keyboard click selection uniformly.
 */
export function usePickOrDrag(options: UsePickOrDragOptions) {
  const { onDropItem, announce } = options;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<ActiveDrag | null>(null);
  const [activeDropZone, setActiveDropZone] = useState<string | null>(null);

  const pendingRef = useRef<{
    pointerId: number;
    itemId: string;
    label: string;
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);
  const suppressedItemIdRef = useRef<string | null>(null);

  const onDropRef = useRef(onDropItem);
  onDropRef.current = onDropItem;

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const pending = pendingRef.current;
      if (!pending || e.pointerId !== pending.pointerId) return;

      const dx = e.clientX - pending.startX;
      const dy = e.clientY - pending.startY;
      if (!pending.active) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        pending.active = true;
      }

      setDragState({
        id: pending.itemId,
        label: pending.label,
        x: e.clientX,
        y: e.clientY,
      });
      setActiveDropZone(findDropZoneAtPoint(e.clientX, e.clientY));
    };

    const handlePointerUpOrCancel = (e: PointerEvent) => {
      const pending = pendingRef.current;
      if (!pending || e.pointerId !== pending.pointerId) return;
      const wasActive = pending.active;
      const itemId = pending.itemId;
      pendingRef.current = null;
      setDragState(null);
      setActiveDropZone(null);

      if (wasActive && e.type === "pointerup") {
        suppressedItemIdRef.current = itemId;
        globalThis.setTimeout(() => {
          if (suppressedItemIdRef.current === itemId) {
            suppressedItemIdRef.current = null;
          }
        }, 80);
        const zone = findDropZoneAtPoint(e.clientX, e.clientY);
        if (zone) {
          onDropRef.current(itemId, zone);
          setSelectedId(null);
        }
      }
    };

    document.addEventListener("pointermove", handlePointerMove);
    document.addEventListener("pointerup", handlePointerUpOrCancel);
    document.addEventListener("pointercancel", handlePointerUpOrCancel);
    return () => {
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", handlePointerUpOrCancel);
      document.removeEventListener("pointercancel", handlePointerUpOrCancel);
    };
  }, []);

  const startPointerDrag = useCallback((itemId: string, label: string, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if (e.target instanceof HTMLElement && e.target.closest("button[data-no-drag='true']")) {
      return;
    }
    pendingRef.current = {
      pointerId: e.pointerId,
      itemId,
      label,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
    };
  }, []);

  const handleItemClick = useCallback(
    (itemId: string, label: string) => {
      if (suppressedItemIdRef.current === itemId) {
        suppressedItemIdRef.current = null;
        return;
      }
      setSelectedId((prev) => {
        const next = prev === itemId ? null : itemId;
        announce?.(next ? `Selected: ${label}. Now choose a bin.` : "Selection cleared.");
        return next;
      });
    },
    [announce]
  );

  const handleZoneClick = useCallback(
    (zoneId: string, zoneLabel?: string) => {
      if (!selectedId) return;
      onDropRef.current(selectedId, zoneId);
      announce?.(`Moved card to ${zoneLabel ?? zoneId}.`);
      setSelectedId(null);
    },
    [selectedId, announce]
  );

  const clearSelection = useCallback(() => {
    setSelectedId(null);
  }, []);

  return {
    selectedId,
    dragState,
    activeDropZone,
    startPointerDrag,
    handleItemClick,
    handleZoneClick,
    clearSelection,
  };
}
