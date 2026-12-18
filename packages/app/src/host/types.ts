import type {
  CastRegistry,
  CompiledWorld,
  InteractionResult,
  ProofSpec,
  Rank,
} from "@dc/core";
import type React from "react";
import type { z } from "zod";

export interface HostRuntimeContext {
  world?: CompiledWorld;
  rank?: Rank;
  proofs?: Record<string, ProofSpec>;
  revealedClues: readonly string[];
  cast?: CastRegistry["actors"];
  wrongIndices: readonly number[];
  workedIndices: readonly number[];
  attempts: number;
  watsonIntercepted?: boolean;
  announce: (msg: string) => void;
}

export interface ComponentHostProps<TConfig = Record<string, unknown>> {
  config: TConfig;
  mode: "play" | "demo" | "review";
  demoItemIndex?: number;
  lockedItems?: { index: number; answer: string }[];
  hidePrompt?: boolean;
  initialDraft?: unknown;
  hintLevel: 0 | 1 | 2 | 3;
  hintText?: string;
  context?: HostRuntimeContext;
  resolveText: (key: string) => string;
  speak: (text: string) => void;
  onDraftChange: (draft: unknown) => void;
  onSubmit: (result: InteractionResult) => void;
}

export interface ComponentDefinition<TSchema extends z.ZodType = z.ZodType> {
  id: string;
  version: number;
  configSchema: TSchema;
  Component: React.FC<ComponentHostProps<z.output<TSchema>>>;
  botSolve?: (config: z.output<TSchema>, strategy: "correct" | { trap: string }) => InteractionResult;
}
