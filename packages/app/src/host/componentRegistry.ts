import React from "react";
import type { ComponentHostProps } from "./types.js";

type ComponentModule = { default: React.ComponentType<ComponentHostProps<never>> };

const COMPONENT_IMPORTERS: Record<string, () => Promise<ComponentModule>> = {
  "classify@1": () =>
    import("../components/classify/ClassifyComponent.js").then((m) => ({
      default: m.ClassifyComponent as React.ComponentType<ComponentHostProps<never>>,
    })),
  "eliminate@1": () =>
    import("../components/eliminate/EliminateComponent.js").then((m) => ({
      default: m.EliminateComponent as React.ComponentType<ComponentHostProps<never>>,
    })),
  "accuse@1": () =>
    import("../components/accuse/AccuseComponent.js").then((m) => ({
      default: m.AccuseComponent as React.ComponentType<ComponentHostProps<never>>,
    })),
  "venn@1": () =>
    import("../components/venn/VennComponent.js").then((m) => ({
      default: m.VennComponent as React.ComponentType<ComponentHostProps<never>>,
    })),
  "segment@1": () =>
    import("../components/segment/SegmentComponent.js").then((m) => ({
      default: m.SegmentComponent as React.ComponentType<ComponentHostProps<never>>,
    })),
  "timeline@1": () =>
    import("../components/timeline/TimelineComponent.js").then((m) => ({
      default: m.TimelineComponent as React.ComponentType<ComponentHostProps<never>>,
    })),
  "grid@1": () =>
    import("../components/grid/GridComponent.js").then((m) => ({
      default: m.GridComponent as React.ComponentType<ComponentHostProps<never>>,
    })),
  "suppose@1": () =>
    import("../components/suppose/SupposeComponent.js").then((m) => ({
      default: m.SupposeComponent as React.ComponentType<ComponentHostProps<never>>,
    })),
  "choose@1": () =>
    import("../components/choose/ChooseComponent.js").then((m) => ({
      default: m.ChooseComponent as React.ComponentType<ComponentHostProps<never>>,
    })),
  "link@1": () =>
    import("../components/link/LinkComponent.js").then((m) => ({
      default: m.LinkComponent as React.ComponentType<ComponentHostProps<never>>,
    })),
  "probe@1": () =>
    import("../components/probe/ProbeComponent.js").then((m) => ({
      default: m.ProbeComponent as React.ComponentType<ComponentHostProps<never>>,
    })),
  "meter@1": () =>
    import("../components/meter/MeterComponent.js").then((m) => ({
      default: m.MeterComponent as React.ComponentType<ComponentHostProps<never>>,
    })),
};

export const COMPONENT_LOADERS: Record<
  string,
  React.LazyExoticComponent<React.ComponentType<ComponentHostProps<never>>>
> = Object.fromEntries(
  Object.entries(COMPONENT_IMPORTERS).map(([id, loader]) => [id, React.lazy(loader)])
);

export const AVAILABLE_COMPONENTS: ReadonlySet<string> = new Set(Object.keys(COMPONENT_IMPORTERS));

/**
 * Eagerly preloads lazy chunks needed by a case before rendering beat 1 (`EN-02`).
 */
export async function preloadCaseComponents(componentIds: readonly string[]): Promise<void> {
  const unique = [...new Set(componentIds)];
  await Promise.allSettled(
    unique.map((id) => COMPONENT_IMPORTERS[id]?.() ?? Promise.resolve(undefined))
  );
}
