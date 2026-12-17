import { PlayEventSchema, type ClockPort, type PlayEvent } from "@dc/core";

export interface BuildPlayEventInput {
  profileId: string;
  caseId: string;
  caseVersion: string;
  setting: string;
  stepId: string;
  pc: number;
  assesses: readonly string[];
  traps: readonly string[];
  status: PlayEvent["status"];
  proofStatus?: PlayEvent["proofStatus"];
  hintsUsed: number;
  attempts: number;
  confidence?: PlayEvent["confidence"];
  durationMs: number;
  eventKind?: PlayEvent["eventKind"];
  answer?: unknown;
  attachedClues?: readonly string[];
  watsonRating?: PlayEvent["watsonRating"];
  isCheckPack?: boolean;
}

export interface EventLogDeps {
  clock: ClockPort;
  nextEventId: () => string;
}

/**
 * Builds and schema-validates a bounded telemetry PlayEvent (EN-06).
 */
export function buildPlayEvent(input: BuildPlayEventInput, deps: EventLogDeps): PlayEvent {
  return PlayEventSchema.parse({
    eventId: deps.nextEventId(),
    profileId: input.profileId,
    caseId: input.caseId,
    caseVersion: input.caseVersion,
    setting: input.setting,
    stepId: input.stepId,
    pc: input.pc,
    assesses: [...input.assesses],
    traps: [...input.traps],
    status: input.status,
    ...(input.proofStatus !== undefined ? { proofStatus: input.proofStatus } : {}),
    hintsUsed: input.hintsUsed,
    attempts: input.attempts,
    ...(input.confidence !== undefined ? { confidence: input.confidence } : {}),
    durationMs: Math.max(0, input.durationMs),
    timestamp: deps.clock.nowIso(),
    ...(input.eventKind !== undefined ? { eventKind: input.eventKind } : {}),
    ...(input.answer !== undefined ? { answer: input.answer } : {}),
    ...(input.attachedClues !== undefined ? { attachedClues: [...input.attachedClues] } : {}),
    ...(input.watsonRating !== undefined ? { watsonRating: input.watsonRating } : {}),
    ...(input.isCheckPack !== undefined ? { isCheckPack: input.isCheckPack } : {}),
  });
}

