import { z } from "zod";

export const RankSchema = z.enum(["R1", "R2", "R3", "R4"]);
export type Rank = z.output<typeof RankSchema>;

export const PillarIdSchema = z.enum(["F", "D", "E", "I", "C"]);
export type PillarId = z.output<typeof PillarIdSchema>;

export const PillarDefSchema = z.object({
  id: PillarIdSchema,
  name: z.string().min(1),
  guide: z.string().min(1),
});

export const UnitCardSchema = z.object({
  rule: z.string().min(1),
  example: z.string().min(1),
});

export const ObjectiveDefSchema = z.object({
  rank: RankSchema,
  text: z.string().min(1),
});

export const TrapDefSchema = z.object({
  name: z.string().min(1),
  defaultFeedback: z.string().min(1),
});

export const PatternDefSchema = z.object({
  name: z.string().min(1),
  component: z.string().regex(/^[a-z0-9-]+@\d+$/),
  defaults: z.record(z.string(), z.unknown()).optional(),
  defaultTraps: z.record(z.string(), z.record(z.string(), z.string())).optional(),
});

export const UnitDefSchema = z.object({
  pillar: PillarIdSchema,
  kidName: z.string().min(1),
  formalName: z.string().min(1),
  opensAt: RankSchema,
  card: UnitCardSchema,
  objectives: z.record(z.string(), ObjectiveDefSchema),
  traps: z.record(z.string(), TrapDefSchema),
  patterns: z.record(z.string(), PatternDefSchema),
});

export const CurriculumRegistrySchema = z
  .object({
    schemaVersion: z.literal(1),
    pillars: z.array(PillarDefSchema).min(1),
    units: z.record(z.string(), UnitDefSchema),
  })
  .superRefine((data, ctx) => {
    const pillarIds = new Set(data.pillars.map((p) => p.id));
    for (const [unitId, unit] of Object.entries(data.units)) {
      if (!pillarIds.has(unit.pillar)) {
        ctx.addIssue({
          code: "custom",
          path: ["units", unitId, "pillar"],
          message: `Unit ${unitId} references unknown pillar '${unit.pillar}'`,
        });
      }
      for (const [objId, obj] of Object.entries(unit.objectives)) {
        if (!objId.startsWith(`${unitId}.`)) {
          ctx.addIssue({
            code: "custom",
            path: ["units", unitId, "objectives", objId],
            message: `Objective '${objId}' must start with '${unitId}.'`,
          });
        }
        const rankMatch = /\.R([1-4])\./.exec(objId);
        if (rankMatch && `R${rankMatch[1]}` !== obj.rank) {
          ctx.addIssue({
            code: "custom",
            path: ["units", unitId, "objectives", objId, "rank"],
            message: `Objective '${objId}' has rank '${obj.rank}' conflicting with ID rank 'R${rankMatch[1]}'`,
          });
        }
      }
      for (const trapId of Object.keys(unit.traps)) {
        if (!trapId.startsWith(`${unitId}-T`)) {
          ctx.addIssue({
            code: "custom",
            path: ["units", unitId, "traps", trapId],
            message: `Trap '${trapId}' must start with '${unitId}-T'`,
          });
        }
      }
      for (const [patId, pat] of Object.entries(unit.patterns)) {
        if (!patId.startsWith(`${unitId}-P`)) {
          ctx.addIssue({
            code: "custom",
            path: ["units", unitId, "patterns", patId],
            message: `Pattern '${patId}' must start with '${unitId}-P'`,
          });
        }
        if (pat.defaultTraps) {
          for (const [expected, inner] of Object.entries(pat.defaultTraps)) {
            for (const [picked, trapId] of Object.entries(inner)) {
              if (!unit.traps[trapId]) {
                ctx.addIssue({
                  code: "custom",
                  path: ["units", unitId, "patterns", patId, "defaultTraps", expected, picked],
                  message: `Pattern '${patId}' defaultTraps references unknown trap '${trapId}'`,
                });
              }
            }
          }
        }
      }
    }
  });

export type CurriculumRegistry = z.output<typeof CurriculumRegistrySchema>;

export const CastActorSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.string().min(1),
  poses: z.array(z.string().min(1)).min(1),
  voiceHint: z.string().min(1).optional(),
});

export const CastRegistrySchema = z.object({
  schemaVersion: z.literal(1),
  actors: z.record(z.string(), CastActorSchema),
});
export type CastRegistry = z.output<typeof CastRegistrySchema>;

export const SettingDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  scenes: z.array(z.string().min(1)).min(1),
});

export const SettingsRegistrySchema = z.object({
  schemaVersion: z.literal(1),
  settings: z.record(z.string(), SettingDefSchema),
});
export type SettingsRegistry = z.output<typeof SettingsRegistrySchema>;

export const UpcomingCaseEntrySchema = z.object({
  id: z.string().min(1),
  order: z.number().int().positive(),
  title: z.string().min(1),
  summary: z.string().min(1),
  units: z.array(z.string().min(1)).min(1),
  minutes: z.number().positive().optional(),
});
export type UpcomingCaseEntry = z.output<typeof UpcomingCaseEntrySchema>;

export const CasebookManifestSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1).optional(),
  rank: RankSchema,
  setting: z.string().min(1),
  kind: z.enum(["story", "check", "side"]).optional(),
  cases: z.array(
    z.object({
      id: z.string().min(1),
      order: z.number().int().positive(),
      file: z.string().min(1),
      summary: z.string().min(1).optional(),
    })
  ),
  upcoming: z.array(UpcomingCaseEntrySchema).optional(),
});
export type CasebookManifest = z.output<typeof CasebookManifestSchema>;
