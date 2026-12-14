import { z } from "zod";

export const ClassifyBinSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  icon: z.string().min(1).optional(),
});

export const ClassifyItemSchema = z.strictObject({
  text: z.string().min(1),
  answer: z.string().min(1),
  locked: z.boolean().optional(),
  traps: z.record(z.string(), z.string()).optional(),
});

export const ClassifyConfigSchema = z
  .strictObject({
    variant: z.enum(["bins", "stamps"]).default("bins"),
    bins: z.array(ClassifyBinSchema).min(2),
    items: z.array(ClassifyItemSchema).min(1),
  })
  .superRefine((data, ctx) => {
    const binIds = new Set<string>();
    data.bins.forEach((bin, idx) => {
      if (binIds.has(bin.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["bins", idx, "id"],
          message: `Duplicate bin id '${bin.id}'`,
        });
      }
      binIds.add(bin.id);
    });

    data.items.forEach((item, idx) => {
      if (!binIds.has(item.answer)) {
        ctx.addIssue({
          code: "custom",
          path: ["items", idx, "answer"],
          message: `Item ${idx + 1} answer '${item.answer}' does not match any bin`,
        });
      }
      if (item.traps) {
        for (const [picked, trapId] of Object.entries(item.traps)) {
          if (!binIds.has(picked)) {
            ctx.addIssue({
              code: "custom",
              path: ["items", idx, "traps", picked],
              message: `Item ${idx + 1} trap key '${picked}' does not match any bin`,
            });
          }
          if (picked === item.answer) {
            ctx.addIssue({
              code: "custom",
              path: ["items", idx, "traps", picked],
              message: `Item ${idx + 1} cannot define a trap on its correct answer '${picked}'`,
            });
          }
          if (!trapId) {
            ctx.addIssue({
              code: "custom",
              path: ["items", idx, "traps", picked],
              message: `Item ${idx + 1} trap tag for '${picked}' cannot be empty`,
            });
          }
        }
      }
    });
  });

export type ClassifyConfig = z.output<typeof ClassifyConfigSchema>;

export const EliminateConfigSchema = z.strictObject({
  cards: z.string().min(1),
  prompt: z.string().min(1).optional(),
  expectedSurvivors: z.array(z.string().min(1)).optional(),
});

export type EliminateConfig = z.output<typeof EliminateConfigSchema>;

export const AccuseConfigSchema = z.strictObject({
  unknown: z.string().min(1),
  question: z.string().min(1),
  confidence: z.boolean().default(true),
  allowCantTell: z.boolean().default(false),
});

export type AccuseConfig = z.output<typeof AccuseConfigSchema>;

export const CompiledClassifyBinSchema = z.strictObject({
  id: z.string().min(1),
  labelKey: z.string().min(1),
  icon: z.string().min(1).optional(),
});

export const CompiledClassifyItemSchema = z.strictObject({
  textKey: z.string().min(1),
  answer: z.string().min(1),
  locked: z.boolean().optional(),
  traps: z.record(z.string(), z.string()).optional(),
});

export const CompiledClassifyConfigSchema = z.strictObject({
  variant: z.enum(["bins", "stamps"]).default("bins"),
  bins: z.array(CompiledClassifyBinSchema).min(2),
  items: z.array(CompiledClassifyItemSchema).min(1),
});
export type CompiledClassifyConfig = z.output<typeof CompiledClassifyConfigSchema>;

export const CompiledEliminateConfigSchema = z.strictObject({
  cards: z.string().min(1),
  promptKey: z.string().min(1).optional(),
  expectedSurvivors: z.array(z.string().min(1)).optional(),
});
export type CompiledEliminateConfig = z.output<typeof CompiledEliminateConfigSchema>;

export const CompiledAccuseConfigSchema = z.strictObject({
  unknown: z.string().min(1),
  questionKey: z.string().min(1),
  confidence: z.boolean().default(true),
  allowCantTell: z.boolean().default(false),
});
export type CompiledAccuseConfig = z.output<typeof CompiledAccuseConfigSchema>;

export const COMPONENT_SCHEMAS = {
  "classify@1": ClassifyConfigSchema,
  "eliminate@1": EliminateConfigSchema,
  "accuse@1": AccuseConfigSchema,
} as const satisfies Record<string, z.ZodType>;

export type ComponentId = keyof typeof COMPONENT_SCHEMAS;

export function isKnownComponentId(id: string): id is ComponentId {
  return Object.prototype.hasOwnProperty.call(COMPONENT_SCHEMAS, id);
}

/**
 * Exports Draft 2020-12 JSON Schemas for all registered components (PC-01).
 */
export function exportComponentJsonSchemas(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [id, schema] of Object.entries(COMPONENT_SCHEMAS)) {
    out[id] = z.toJSONSchema(schema, { target: "draft-2020-12" });
  }
  return out;
}
