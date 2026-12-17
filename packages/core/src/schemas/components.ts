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

/**
 * Returns canonical Venn region IDs for 2 or 3 circles (sorted subset IDs joined with '+' plus 'neither').
 */
export function getVennRegionIds(circleIds: readonly string[]): string[] {
  const n = circleIds.length;
  const subsets: string[][] = [];
  for (let mask = 1; mask < 1 << n; mask += 1) {
    const picked: string[] = [];
    for (let i = 0; i < n; i += 1) {
      if ((mask & (1 << i)) !== 0) {
        const id = circleIds[i];
        if (id) picked.push(id);
      }
    }
    picked.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    subsets.push(picked);
  }
  subsets.sort((a, b) => {
    if (a.length !== b.length) return a.length - b.length;
    const aj = a.join("+");
    const bj = b.join("+");
    return aj < bj ? -1 : aj > bj ? 1 : 0;
  });
  return [...subsets.map((s) => s.join("+")), "neither"];
}

function collectUniqueIds(
  entries: ReadonlyArray<{ id: string }>,
  basePath: Array<string | number>,
  label: string,
  ctx: z.RefinementCtx
): Set<string> {
  const seen = new Set<string>();
  entries.forEach((entry, idx) => {
    if (seen.has(entry.id)) {
      ctx.addIssue({
        code: "custom",
        path: [...basePath, idx, "id"],
        message: `Duplicate ${label} id '${entry.id}'`,
      });
    }
    seen.add(entry.id);
  });
  return seen;
}

function validateTrapsForAnswer(
  traps: Record<string, string> | undefined,
  validOptions: ReadonlySet<string>,
  correctAnswer: string,
  pathPrefix: Array<string | number>,
  itemLabel: string,
  ctx: z.RefinementCtx
): void {
  if (!traps) return;
  for (const [picked, trapId] of Object.entries(traps)) {
    if (!validOptions.has(picked)) {
      ctx.addIssue({
        code: "custom",
        path: [...pathPrefix, "traps", picked],
        message: `${itemLabel} trap key '${picked}' is not a valid option`,
      });
    }
    if (picked === correctAnswer) {
      ctx.addIssue({
        code: "custom",
        path: [...pathPrefix, "traps", picked],
        message: `${itemLabel} cannot define a trap on its correct answer '${picked}'`,
      });
    }
    if (!trapId) {
      ctx.addIssue({
        code: "custom",
        path: [...pathPrefix, "traps", picked],
        message: `${itemLabel} trap tag for '${picked}' cannot be empty`,
      });
    }
  }
}

export const VennCircleSchema = z.strictObject({
  id: z
    .string()
    .min(1)
    .regex(/^(?!neither$)[^+]+$/, "Venn circle id cannot be 'neither' or contain '+'"),
  label: z.string().min(1),
});

export const VennItemSchema = z.strictObject({
  text: z.string().min(1),
  answer: z.string().min(1),
  locked: z.boolean().optional(),
  traps: z.record(z.string(), z.string()).optional(),
});

export const VennConfigSchema = z
  .strictObject({
    prompt: z.string().min(1).optional(),
    circles: z.array(VennCircleSchema).min(2).max(3),
    items: z.array(VennItemSchema).min(1),
  })
  .superRefine((data, ctx) => {
    const circleIds = collectUniqueIds(data.circles, ["circles"], "circle", ctx);
    const regions = new Set(getVennRegionIds([...circleIds]));
    data.items.forEach((item, idx) => {
      if (!regions.has(item.answer)) {
        ctx.addIssue({
          code: "custom",
          path: ["items", idx, "answer"],
          message: `Venn item ${idx + 1} answer '${item.answer}' is not a valid region (${[...regions].join(", ")})`,
        });
      }
      validateTrapsForAnswer(item.traps, regions, item.answer, ["items", idx], `Venn item ${idx + 1}`, ctx);
    });
  });

export type VennConfig = z.output<typeof VennConfigSchema>;

export const SegmentItemSchema = z
  .strictObject({
    tokens: z.array(z.string().min(1)).min(2),
    splitAfter: z.number().int().nonnegative(),
    leftLabel: z.string().min(1).optional(),
    rightLabel: z.string().min(1).optional(),
    locked: z.boolean().optional(),
    traps: z.record(z.string(), z.string()).optional(),
  })
  .superRefine((item, ctx) => {
    if (item.splitAfter >= item.tokens.length - 1) {
      ctx.addIssue({
        code: "custom",
        path: ["splitAfter"],
        message: `splitAfter ${item.splitAfter} must be between 0 and ${item.tokens.length - 2}`,
      });
    }
    const validBoundaries = new Set(
      Array.from({ length: Math.max(0, item.tokens.length - 1) }, (_, idx) => String(idx))
    );
    validateTrapsForAnswer(item.traps, validBoundaries, String(item.splitAfter), [], "Segment item", ctx);
  });

export const SegmentConfigSchema = z.strictObject({
  prompt: z.string().min(1).optional(),
  items: z.array(SegmentItemSchema).min(1),
});

export type SegmentConfig = z.output<typeof SegmentConfigSchema>;

export const TimelineEventSchema = z.strictObject({
  id: z.string().min(1),
  text: z.string().min(1),
  position: z.number().int().nonnegative(),
  locked: z.boolean().optional(),
  traps: z.record(z.string(), z.string()).optional(),
});

export const TimelineWindowSchema = z.strictObject({
  startIndex: z.number().int().nonnegative(),
  endIndex: z.number().int().nonnegative(),
  label: z.string().min(1),
});

export const TimelineConfigSchema = z
  .strictObject({
    prompt: z.string().min(1).optional(),
    slots: z.array(z.string().min(1)).min(2).optional(),
    window: TimelineWindowSchema.optional(),
    events: z.array(TimelineEventSchema).min(2),
  })
  .superRefine((data, ctx) => {
    collectUniqueIds(data.events, ["events"], "timeline event", ctx);
    const len = data.events.length;
    if (data.slots && data.slots.length !== len) {
      ctx.addIssue({
        code: "custom",
        path: ["slots"],
        message: `Timeline slots length (${data.slots.length}) must match events length (${len})`,
      });
    }
    if (data.window && (data.window.startIndex > data.window.endIndex || data.window.endIndex >= len)) {
      ctx.addIssue({
        code: "custom",
        path: ["window"],
        message: `Timeline window [${data.window.startIndex}, ${data.window.endIndex}] out of range 0..${len - 1}`,
      });
    }
    const usedPos = new Set<number>();
    const validPositions = new Set(Array.from({ length: len }, (_, i) => String(i)));
    data.events.forEach((evt, idx) => {
      if (evt.position >= len) {
        ctx.addIssue({
          code: "custom",
          path: ["events", idx, "position"],
          message: `Timeline event position ${evt.position} exceeds max index ${len - 1}`,
        });
      } else if (usedPos.has(evt.position)) {
        ctx.addIssue({
          code: "custom",
          path: ["events", idx, "position"],
          message: `Duplicate timeline event position ${evt.position}`,
        });
      }
      usedPos.add(evt.position);
      validateTrapsForAnswer(
        evt.traps,
        validPositions,
        String(evt.position),
        ["events", idx],
        `Timeline event '${evt.id}'`,
        ctx
      );
    });
  });

export type TimelineConfig = z.output<typeof TimelineConfigSchema>;

export const GridAxisSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
});

export const GridGivenSchema = z.strictObject({
  row: z.string().min(1),
  col: z.string().min(1),
  value: z.enum(["tick", "cross"]),
});

export const GridConfigSchema = z
  .strictObject({
    prompt: z.string().min(1).optional(),
    rows: z.array(GridAxisSchema).min(2),
    cols: z.array(GridAxisSchema).min(2),
    solution: z.record(z.string(), z.string()),
    givens: z.array(GridGivenSchema).optional(),
    traps: z.record(z.string(), z.string()).optional(),
  })
  .superRefine((data, ctx) => {
    const rowIds = collectUniqueIds(data.rows, ["rows"], "grid row", ctx);
    const colIds = collectUniqueIds(data.cols, ["cols"], "grid column", ctx);

    for (const rId of rowIds) {
      const assignedCol = data.solution[rId];
      if (!assignedCol || !colIds.has(assignedCol)) {
        ctx.addIssue({
          code: "custom",
          path: ["solution", rId],
          message: `Grid solution for row '${rId}' must map to a declared column`,
        });
      }
    }
    for (const rKey of Object.keys(data.solution)) {
      if (!rowIds.has(rKey)) {
        ctx.addIssue({
          code: "custom",
          path: ["solution", rKey],
          message: `Grid solution references unknown row '${rKey}'`,
        });
      }
    }
    for (const [idx, given] of (data.givens ?? []).entries()) {
      if (!rowIds.has(given.row) || !colIds.has(given.col)) {
        ctx.addIssue({
          code: "custom",
          path: ["givens", idx],
          message: `Grid given (${given.row}, ${given.col}) references unknown row/column`,
        });
      } else if (
        (given.value === "tick" && data.solution[given.row] !== given.col) ||
        (given.value === "cross" && data.solution[given.row] === given.col)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["givens", idx],
          message: `Grid given (${given.row}, ${given.col} = ${given.value}) contradicts solution`,
        });
      }
    }
    for (const [key, trapId] of Object.entries(data.traps ?? {})) {
      const [rowId, colId, ...extra] = key.split(":");
      if (!rowId || !colId || extra.length > 0 || !rowIds.has(rowId) || !colIds.has(colId)) {
        ctx.addIssue({
          code: "custom",
          path: ["traps", key],
          message: `Grid trap key '${key}' must follow '<rowId>:<colId>' for declared rows/cols`,
        });
      } else if (data.solution[rowId] === colId) {
        ctx.addIssue({
          code: "custom",
          path: ["traps", key],
          message: `Grid trap key '${key}' cannot target a valid solution cell`,
        });
      } else if (!trapId) {
        ctx.addIssue({
          code: "custom",
          path: ["traps", key],
          message: `Grid trap tag for '${key}' cannot be empty`,
        });
      }
    }
  });

export type GridConfig = z.output<typeof GridConfigSchema>;

export const SupposeStatementSchema = z.strictObject({
  id: z.string().min(1),
  speaker: z.string().min(1),
  text: z.string().min(1),
  clashesWith: z.array(z.string().min(1)).default([]),
});

export const SupposeConfigSchema = z
  .strictObject({
    prompt: z.string().min(1).optional(),
    statements: z.array(SupposeStatementSchema).min(2),
    answer: z.string().min(1),
    traps: z.record(z.string(), z.string()).optional(),
  })
  .superRefine((data, ctx) => {
    const stmtIds = collectUniqueIds(data.statements, ["statements"], "statement", ctx);
    if (!stmtIds.has(data.answer)) {
      ctx.addIssue({
        code: "custom",
        path: ["answer"],
        message: `Suppose answer '${data.answer}' does not match any statement id`,
      });
    }
    data.statements.forEach((stmt, idx) => {
      stmt.clashesWith.forEach((targetId, cIdx) => {
        if (!stmtIds.has(targetId) || targetId === stmt.id) {
          ctx.addIssue({
            code: "custom",
            path: ["statements", idx, "clashesWith", cIdx],
            message: `Statement '${stmt.id}' clashesWith invalid target '${targetId}'`,
          });
        }
      });
    });
    validateTrapsForAnswer(data.traps, stmtIds, data.answer, [], "Suppose", ctx);
  });

export type SupposeConfig = z.output<typeof SupposeConfigSchema>;

export const EliminateConfigSchema = z.strictObject({
  cards: z.string().min(1),
  prompt: z.string().min(1).optional(),
  expectedSurvivors: z.array(z.string().min(1)).optional(),
});

export type EliminateConfig = z.output<typeof EliminateConfigSchema>;

export const AccuseConfigSchema = z
  .strictObject({
    unknown: z.string().min(1),
    question: z.string().min(1),
    confidence: z.boolean().default(true),
    allowCantTell: z.boolean().default(false),
    cantTellExpected: z.boolean().default(false),
  })
  .refine((data) => !data.cantTellExpected || data.allowCantTell, {
    path: ["allowCantTell"],
    message: "Accuse with 'cantTellExpected: true' must also set 'allowCantTell: true'",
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
  cantTellExpected: z.boolean().default(false),
});
export type CompiledAccuseConfig = z.output<typeof CompiledAccuseConfigSchema>;

export const CompiledVennCircleSchema = z.strictObject({
  id: z.string().min(1),
  labelKey: z.string().min(1),
});

export const CompiledVennItemSchema = z.strictObject({
  textKey: z.string().min(1),
  answer: z.string().min(1),
  locked: z.boolean().optional(),
  traps: z.record(z.string(), z.string()).optional(),
});

export const CompiledVennConfigSchema = z.strictObject({
  promptKey: z.string().min(1).optional(),
  circles: z.array(CompiledVennCircleSchema).min(2).max(3),
  items: z.array(CompiledVennItemSchema).min(1),
});
export type CompiledVennConfig = z.output<typeof CompiledVennConfigSchema>;

export const CompiledSegmentItemSchema = z.strictObject({
  tokenKeys: z.array(z.string().min(1)).min(2),
  splitAfter: z.number().int().nonnegative(),
  leftLabelKey: z.string().min(1).optional(),
  rightLabelKey: z.string().min(1).optional(),
  locked: z.boolean().optional(),
  traps: z.record(z.string(), z.string()).optional(),
});

export const CompiledSegmentConfigSchema = z.strictObject({
  promptKey: z.string().min(1).optional(),
  items: z.array(CompiledSegmentItemSchema).min(1),
});
export type CompiledSegmentConfig = z.output<typeof CompiledSegmentConfigSchema>;

export const CompiledTimelineEventSchema = z.strictObject({
  id: z.string().min(1),
  textKey: z.string().min(1),
  position: z.number().int().nonnegative(),
  locked: z.boolean().optional(),
  traps: z.record(z.string(), z.string()).optional(),
});

export const CompiledTimelineWindowSchema = z.strictObject({
  startIndex: z.number().int().nonnegative(),
  endIndex: z.number().int().nonnegative(),
  labelKey: z.string().min(1),
});

export const CompiledTimelineConfigSchema = z.strictObject({
  promptKey: z.string().min(1).optional(),
  slotKeys: z.array(z.string().min(1)).min(2).optional(),
  window: CompiledTimelineWindowSchema.optional(),
  events: z.array(CompiledTimelineEventSchema).min(2),
});
export type CompiledTimelineConfig = z.output<typeof CompiledTimelineConfigSchema>;

export const CompiledGridAxisSchema = z.strictObject({
  id: z.string().min(1),
  labelKey: z.string().min(1),
});

export const CompiledGridConfigSchema = z.strictObject({
  promptKey: z.string().min(1).optional(),
  rows: z.array(CompiledGridAxisSchema).min(2),
  cols: z.array(CompiledGridAxisSchema).min(2),
  solution: z.record(z.string(), z.string()),
  givens: z.array(GridGivenSchema).optional(),
  traps: z.record(z.string(), z.string()).optional(),
});
export type CompiledGridConfig = z.output<typeof CompiledGridConfigSchema>;

export const CompiledSupposeStatementSchema = z.strictObject({
  id: z.string().min(1),
  speaker: z.string().min(1),
  textKey: z.string().min(1),
  clashesWith: z.array(z.string().min(1)).default([]),
});

export const CompiledSupposeConfigSchema = z.strictObject({
  promptKey: z.string().min(1).optional(),
  statements: z.array(CompiledSupposeStatementSchema).min(2),
  answer: z.string().min(1),
  traps: z.record(z.string(), z.string()).optional(),
});
export type CompiledSupposeConfig = z.output<typeof CompiledSupposeConfigSchema>;

export const COMPONENT_SCHEMAS = {
  "classify@1": ClassifyConfigSchema,
  "eliminate@1": EliminateConfigSchema,
  "accuse@1": AccuseConfigSchema,
  "venn@1": VennConfigSchema,
  "segment@1": SegmentConfigSchema,
  "timeline@1": TimelineConfigSchema,
  "grid@1": GridConfigSchema,
  "suppose@1": SupposeConfigSchema,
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
