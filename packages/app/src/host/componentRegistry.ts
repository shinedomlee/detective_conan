import React from "react";
import type { ComponentHostProps } from "./types.js";

export type AnyComponentLoader = React.LazyExoticComponent<
  React.ComponentType<ComponentHostProps<never>>
>;

export const COMPONENT_LOADERS: Record<string, AnyComponentLoader> = {
  "classify@1": React.lazy(() =>
    import("../components/classify/ClassifyComponent.js").then((m) => ({
      default: m.ClassifyComponent as React.ComponentType<ComponentHostProps<never>>,
    }))
  ),
  "eliminate@1": React.lazy(() =>
    import("../components/eliminate/EliminateComponent.js").then((m) => ({
      default: m.EliminateComponent as React.ComponentType<ComponentHostProps<never>>,
    }))
  ),
  "accuse@1": React.lazy(() =>
    import("../components/accuse/AccuseComponent.js").then((m) => ({
      default: m.AccuseComponent as React.ComponentType<ComponentHostProps<never>>,
    }))
  ),
};

export const AVAILABLE_COMPONENTS: ReadonlySet<string> = new Set(Object.keys(COMPONENT_LOADERS));

