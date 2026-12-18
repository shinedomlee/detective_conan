import { z } from "zod";
import {
  CastRegistrySchema,
  CurriculumRegistrySchema,
  RankSchema,
  SettingsRegistrySchema,
  UpcomingCaseEntrySchema,
} from "./registry.js";

export const BeatSchema = z.enum(["hook", "model", "try", "prove", "name", "carry"]);
export type Beat = z.output<typeof BeatSchema>;

export const ClueSourceSchema = z.enum(["saw", "heard", "thinks", "document", "object"]);
export type ClueSource = z.output<typeof ClueSourceSchema>;

export const ToolIdSchema = z.enum(["notebook", "clueBoard", "casebook"]);
export type ToolId = z.output<typeof ToolIdSchema>;

export const StageSlotSchema = z.enum(["left", "centre", "center", "right"]);
export type StageSlot = z.output<typeof StageSlotSchema>;

export const InteractionStatusSchema = z.enum(["correct", "wrong", "partial", "abandoned"]);
export const ProofStatusSchema = z.enum(["proved", "right_unproved", "wrong"]);
export const ConfidenceLevelSchema = z.enum(["guess", "think", "sure"]);

export const InteractionResultSchema = z.object({
  status: InteractionStatusSchema,
  traps: z.array(z.string()),
  answer: z.unknown(),
  attempts: z.number().int().nonnegative(),
  hintsUsed: z.number().int().nonnegative(),
  durationMs: z.number().nonnegative(),
  proofStatus: ProofStatusSchema.optional(),
  confidence: ConfidenceLevelSchema.optional(),
  attachedClues: z.array(z.string()).optional(),
});
export type InteractionResult = z.output<typeof InteractionResultSchema>;

export const PrimitiveVarSchema = z.union([z.string(), z.number(), z.boolean()]);

export const InstructionSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("scene.set"), sceneId: z.string(), music: z.string().optional() }),
  z.object({
    op: z.literal("actor.enter"),
    actor: z.string(),
    slot: StageSlotSchema,
    pose: z.string().optional(),
  }),
  z.object({ op: z.literal("actor.exit"), actor: z.string() }),
  z.object({ op: z.literal("actor.pose"), actor: z.string(), pose: z.string() }),
  z.object({ op: z.literal("say"), actor: z.string(), textKey: z.string() }),
  z.object({ op: z.literal("narrate"), textKey: z.string() }),
  z.object({ op: z.literal("wait"), ms: z.number().int().nonnegative().optional() }),
  z.object({ op: z.literal("tool.grant"), tool: ToolIdSchema }),
  z.object({ op: z.literal("clue.add"), clueId: z.string() }),
  z.object({ op: z.literal("note.add"), id: z.string(), textKey: z.string(), fixed: z.boolean().optional() }),
  z.object({
    op: z.literal("interact"),
    id: z.string(),
    component: z.string(),
    pattern: z.string().optional(),
    assesses: z.array(z.string()),
    mode: z.enum(["play", "demo"]),
    demoItemIndex: z.number().int().nonnegative().optional(),
    config: z.record(z.string(), z.unknown()),
    hints: z.array(z.string()),
    outcomes: z.record(z.string(), z.string()),
  }),
  z.object({
    op: z.literal("choice"),
    id: z.string(),
    options: z.array(z.object({ textKey: z.string(), goto: z.string() })).min(1),
  }),
  z.object({
    op: z.literal("accuse"),
    id: z.string(),
    unknown: z.string(),
    questionKey: z.string(),
    confidence: z.boolean(),
    allowCantTell: z.boolean().optional(),
    cantTellExpected: z.boolean().optional(),
    wrongTrap: z.string().min(1).optional(),
    unprovedTrap: z.string().min(1).optional(),
    outcomes: z.record(z.string(), z.string()),
  }),
  z.object({
    op: z.literal("feedback"),
    trap: z.string().optional(),
    actor: z.string(),
    textKey: z.string(),
  }),
  z.object({ op: z.literal("card.award"), unitId: z.string() }),
  z.object({ op: z.literal("carry"), textKey: z.string() }),
  z.object({ op: z.literal("set"), name: z.string(), expr: z.string() }),
  z.object({ op: z.literal("if"), condition: z.string(), goto: z.string() }),
  z.object({ op: z.literal("goto"), to: z.string() }),
  z.object({ op: z.literal("call"), to: z.string() }),
  z.object({ op: z.literal("return") }),
  z.object({ op: z.literal("end") }),
  z.object({
    op: z.literal("checkpoint"),
    kind: z.enum(["cant_tell_yet", "mastery"]),
    unknownId: z.string().optional(),
  }),
]);
export type Instruction = z.output<typeof InstructionSchema>;

export const CompiledClueSchema = z.object({
  id: z.string(),
  textKey: z.string(),
  source: ClueSourceSchema,
  by: z.string().optional(),
  logic: z.string().optional(),
  reveals: z.array(z.string()).optional(),
  truthful: z.boolean().default(true),
});
export type CompiledClue = z.output<typeof CompiledClueSchema>;

export const EntityAttributesSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean()])
);

export const CompiledWorldSchema = z.object({
  collections: z.record(z.string(), z.record(z.string(), EntityAttributesSchema)),
  shown: z.array(z.string()),
  unknowns: z.record(z.string(), z.object({ one_of: z.string() })),
  truth: z.record(z.string(), z.string()),
  clues: z.record(z.string(), CompiledClueSchema),
  order: z.array(z.string()).optional(),
});
export type CompiledWorld = z.output<typeof CompiledWorldSchema>;

export const ProofSpecSchema = z.object({
  answer: z.string(),
  sets: z.array(z.array(z.string())),
});
export type ProofSpec = z.output<typeof ProofSpecSchema>;

export const SourceMapEntrySchema = z.object({
  file: z.string(),
  line: z.number().int().positive(),
  beat: BeatSchema,
});
export type SourceMapEntry = z.output<typeof SourceMapEntrySchema>;

export const CaseProgramV1Schema = z.object({
  formatVersion: z.literal("0.1"),
  header: z.object({
    id: z.string(),
    version: z.string(),
    titleKey: z.string(),
    casebook: z.string(),
    order: z.number().int().positive(),
    rank: RankSchema,
    setting: z.string(),
    units: z.array(z.string()),
    assesses: z.array(z.string()),
    minutes: z.number().positive(),
    language: z.string(),
    languageBound: z.boolean(),
    kind: z.enum(["story", "check", "side"]).optional(),
    watsonPromptKey: z.string().min(1).optional(),
  }),
  requires: z.object({
    engine: z.string(),
    components: z.record(z.string(), z.number().int().positive()),
    tools: z.array(ToolIdSchema),
  }),
  resources: z.object({
    cast: z.array(z.string()),
    scenes: z.array(z.string()),
    art: z.array(z.string()),
    audio: z.array(z.string()),
  }),
  world: CompiledWorldSchema.optional(),
  proofs: z.record(z.string(), ProofSpecSchema),
  entry: z.number().int().nonnegative(),
  labels: z.record(z.string(), z.number().int().nonnegative()),
  program: z.array(InstructionSchema),
  strings: z.record(z.string(), z.string()),
  sourceMap: z.record(z.string(), SourceMapEntrySchema),
});
export type CaseProgramV1 = z.output<typeof CaseProgramV1Schema>;

export const VMSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  profileId: z.string(),
  caseId: z.string(),
  caseVersion: z.string(),
  pc: z.number().int().nonnegative(),
  callStack: z.array(z.number().int().nonnegative()),
  vars: z.record(z.string(), PrimitiveVarSchema),
  lastResult: InteractionResultSchema.nullable(),
  stage: z.object({
    sceneId: z.string().nullable(),
    actors: z.record(z.string(), z.object({ slot: StageSlotSchema, pose: z.string() })),
  }),
  tools: z.object({
    unlocked: z.array(ToolIdSchema),
    clues: z.array(z.string()),
    notes: z.array(z.object({ id: z.string(), textKey: z.string(), fixed: z.boolean().optional() })),
  }),
  interactionState: z
    .object({
      stepId: z.string(),
      attempts: z.number().int().nonnegative(),
      hintsUsed: z.number().int().min(0).max(3),
      draft: z.unknown(),
      workedIndices: z.array(z.number().int().nonnegative()),
      wrongIndices: z.array(z.number().int().nonnegative()).default([]),
      activeHintKey: z.string().nullable().default(null),
      activeHintWorkedNote: z.string().nullable().default(null),
      startedAtMs: z.number().nonnegative().optional(),
      watsonIntercepted: z.boolean().default(false),
    })
    .nullable(),
  reputationStars: z.number().int().nonnegative(),
  completed: z.boolean(),
  safeReturnPc: z.number().int().nonnegative(),
  earnedCards: z.array(z.string()).default([]),
  carryPrompts: z.array(z.string()).default([]),
  lastInteractionPc: z.number().int().nonnegative().nullable().default(null),
  activeFeedback: z
    .object({
      actor: z.string(),
      textKey: z.string(),
      trap: z.string().optional(),
    })
    .nullable()
    .default(null),
});
export type VMSnapshot = z.output<typeof VMSnapshotSchema>;

export const PlayEventSchema = z.object({
  eventId: z.string(),
  profileId: z.string(),
  caseId: z.string(),
  caseVersion: z.string(),
  setting: z.string(),
  stepId: z.string(),
  pc: z.number().int().nonnegative(),
  assesses: z.array(z.string()),
  traps: z.array(z.string()),
  status: InteractionStatusSchema,
  proofStatus: ProofStatusSchema.optional(),
  hintsUsed: z.number().int().nonnegative(),
  attempts: z.number().int().nonnegative(),
  confidence: ConfidenceLevelSchema.optional(),
  durationMs: z.number().nonnegative(),
  timestamp: z.string(),
  eventKind: z
    .enum([
      "interaction",
      "accuse",
      "watson_coplay",
      "checkpoint",
      "hint",
      "choice",
      "demo",
      "engine_error",
    ])
    .optional(),
  answer: z.unknown().optional(),
  attachedClues: z.array(z.string()).optional(),
  watsonRating: z.enum(["clear", "needs_work"]).optional(),
  isCheckPack: z.boolean().optional(),
});
export type PlayEvent = z.output<typeof PlayEventSchema>;

export const PackManifestSchema = z.object({
  formatVersion: z.literal("0.1"),
  packId: z.string(),
  title: z.string(),
  description: z.string().min(1).optional(),
  rank: RankSchema,
  setting: z.string(),
  kind: z.enum(["story", "check", "side"]).optional(),
  cases: z.array(
    z.object({
      id: z.string(),
      order: z.number().int().positive(),
      file: z.string(),
      version: z.string().min(1).optional(),
      sha256: z.string().regex(/^[0-9a-f]{64}$/),
      title: z.string().min(1).optional(),
      summary: z.string().min(1).optional(),
      units: z.array(z.string().min(1)).optional(),
      assesses: z.array(z.string().min(1)).optional(),
      minutes: z.number().positive().optional(),
      setting: z.string().min(1).optional(),
    })
  ),
  upcoming: z.array(UpcomingCaseEntrySchema).optional(),
});
export type PackManifest = z.output<typeof PackManifestSchema>;

export const PackCatalogEntrySchema = z.object({
  packId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1).optional(),
  rank: RankSchema,
  setting: z.string().min(1),
  kind: z.enum(["story", "check", "side"]).default("story"),
  manifestUrl: z.string().min(1),
  baseUrl: z.string().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  caseCount: z.number().int().nonnegative(),
});
export type PackCatalogEntry = z.output<typeof PackCatalogEntrySchema>;

export const PackCatalogSchema = z.object({
  formatVersion: z.literal("0.1"),
  registriesSha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  packs: z.array(PackCatalogEntrySchema),
});
export type PackCatalog = z.output<typeof PackCatalogSchema>;

export const PlayerSettingsSchema = z.object({
  readAloud: z.boolean().default(true),
  textSize: z.enum(["s", "m", "l"]).default("m"),
  sessionReminderMinutes: z
    .union([z.literal(0), z.number().int().min(5).max(120)])
    .optional(),
  watsonCoPlay: z.boolean().default(true),
  unlockAllCases: z.boolean().default(false),
});
export type PlayerSettings = z.output<typeof PlayerSettingsSchema>;

export const MasteryStatusSchema = z.enum([
  "not_started",
  "practising",
  "mastered",
  "due_for_review",
]);
export type MasteryStatus = z.output<typeof MasteryStatusSchema>;

export const UnitMasterySchema = z.object({
  unitId: z.string().min(1),
  status: MasteryStatusSchema,
  cleanSolveCount: z.number().int().nonnegative(),
  distinctSettings: z.array(z.string().min(1)),
  hasProvedChain: z.boolean(),
  spanDays: z.number().nonnegative(),
  latestSolveAt: z.string().min(1).nullable(),
  missingCriteria: z.array(z.string().min(1)),
});
export type UnitMastery = z.output<typeof UnitMasterySchema>;

export const ParentPinRecordSchema = z.object({
  saltHex: z.string().min(8),
  hashHex: z.string().regex(/^[0-9a-f]{64}$/),
  updatedAt: z.string().min(1),
});
export type ParentPinRecord = z.output<typeof ParentPinRecordSchema>;

export const ProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  avatar: z.string().min(1),
  rank: RankSchema,
  createdAt: z.string().min(1),
  settings: PlayerSettingsSchema,
});
export type Profile = z.output<typeof ProfileSchema>;

export const EarnedCardRecordSchema = z.object({
  profileId: z.string().min(1),
  unitId: z.string().min(1),
  earnedAt: z.string().min(1),
  caseId: z.string().min(1),
});
export type EarnedCardRecord = z.output<typeof EarnedCardRecordSchema>;

export const CarryItemRecordSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  caseId: z.string().min(1),
  textKey: z.string().min(1),
  text: z.string().min(1).optional(),
  shownAt: z.string().min(1),
  discussed: z.boolean(),
});
export type CarryItemRecord = z.output<typeof CarryItemRecordSchema>;

export const StorageMetaRecordSchema = z.object({
  key: z.string().min(1),
  value: z.unknown(),
});
export type StorageMetaRecord = z.output<typeof StorageMetaRecordSchema>;

export const PlaytestNoteRecordSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  caseId: z.string().min(1),
  caseVersion: z.string().min(1),
  note: z.string().min(1),
  anchorEventId: z.string().min(1).optional(),
  eventCount: z.number().int().nonnegative().optional(),
  createdAt: z.string().min(1),
});
export type PlaytestNoteRecord = z.output<typeof PlaytestNoteRecordSchema>;

export const StorageExportBundleSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  profiles: z.array(ProfileSchema),
  snapshots: z.array(VMSnapshotSchema),
  events: z.array(PlayEventSchema),
  cards: z.array(EarnedCardRecordSchema),
  carryQueue: z.array(CarryItemRecordSchema),
  meta: z.array(StorageMetaRecordSchema),
  playtestNotes: z.array(PlaytestNoteRecordSchema).optional(),
});
export type StorageExportBundle = z.output<typeof StorageExportBundleSchema>;

export const RuntimeRegistriesSchema = z.object({
  curriculum: CurriculumRegistrySchema,
  cast: CastRegistrySchema,
  settings: SettingsRegistrySchema,
});
export type RuntimeRegistries = z.output<typeof RuntimeRegistriesSchema>;
