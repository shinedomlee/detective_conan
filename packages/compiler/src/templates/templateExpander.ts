import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { compileCasefile, type CompileResult } from "../compile.js";
import type { Diagnostic } from "../diagnostics.js";
import type { Registries } from "../passes/linker.js";

const SLUG_REGEX = /^[A-Za-z0-9_-]+$/;

const SideCaseTemplateSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: z.string().regex(SLUG_REGEX, "Template id must match [A-Za-z0-9_-]+"),
  description: z.string().optional(),
  template: z.string().min(1),
  instances: z
    .array(
      z.strictObject({
        id: z.string().regex(SLUG_REGEX, "Instance id must match [A-Za-z0-9_-]+"),
        params: z
          .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
          .refine((p) => !Object.prototype.hasOwnProperty.call(p, "id"), {
            message: "Instance 'params' cannot override reserved key 'id'",
          }),
      })
    )
    .min(1),
});

export interface ExpandedTemplateInstance {
  id: string;
  source: string;
  result: CompileResult;
}

export interface ExpandTemplateResult {
  ok: boolean;
  templateId: string;
  instances: ExpandedTemplateInstance[];
  diagnostics: Diagnostic[];
}

/**
 * Expands a parameterized YAML side-case template into concrete `.case.md` variants
 * and compiles + verifies every generated instance (`CC-16`, `AU-06`).
 */
export function expandSideCaseTemplate(
  templateYaml: string,
  registries: Registries,
  fileName = "template.yaml"
): ExpandTemplateResult {
  const diagnostics: Diagnostic[] = [];
  let raw: unknown;
  try {
    raw = parseYaml(templateYaml);
  } catch (err) {
    diagnostics.push({
      code: "CC-16",
      severity: "error",
      file: fileName,
      line: 1,
      column: 1,
      message: `Template YAML failed to parse: ${(err as Error).message}`,
    });
    return { ok: false, templateId: "unknown", instances: [], diagnostics };
  }

  const parsed = SideCaseTemplateSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      diagnostics.push({
        code: "CC-16",
        severity: "error",
        file: fileName,
        line: 1,
        column: 1,
        message: `Invalid side-case template at '${issue.path.join(".") || "root"}': ${issue.message}`,
      });
    }
    return { ok: false, templateId: "unknown", instances: [], diagnostics };
  }

  const tpl = parsed.data;
  const seenIds = new Set<string>();
  const instances: ExpandedTemplateInstance[] = [];

  for (const inst of tpl.instances) {
    if (seenIds.has(inst.id)) {
      diagnostics.push({
        code: "CC-16",
        severity: "error",
        file: fileName,
        line: 1,
        column: 1,
        message: `Duplicate side-case template instance id '${inst.id}'.`,
      });
      continue;
    }
    seenIds.add(inst.id);

    const vars: Record<string, string | number | boolean> = {
      ...inst.params,
      id: inst.id,
    };

    const missingKeys = new Set<string>();
    const source = tpl.template.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (_match, key: string) => {
      if (Object.prototype.hasOwnProperty.call(vars, key)) {
        return String(vars[key]);
      }
      missingKeys.add(key);
      return `{{${key}}}`;
    });

    if (missingKeys.size > 0) {
      const diag: Diagnostic = {
        code: "CC-16",
        severity: "error",
        file: `${inst.id}.case.md`,
        line: 1,
        column: 1,
        message: `Instance '${inst.id}' missing template parameters: ${[...missingKeys].sort().join(", ")}.`,
      };
      diagnostics.push(diag);
      instances.push({
        id: inst.id,
        source,
        result: { ok: false, program: null, json: null, diagnostics: [diag] },
      });
      continue;
    }

    const compileRes = compileCasefile({
      source,
      file: `${inst.id}.case.md`,
      registries,
    });
    if (compileRes.program && compileRes.program.header.id !== inst.id) {
      const diag: Diagnostic = {
        code: "CC-16",
        severity: "error",
        file: `${inst.id}.case.md`,
        line: 1,
        column: 1,
        message: `Expanded case header id '${compileRes.program.header.id}' does not match instance id '${inst.id}'.`,
      };
      diagnostics.push(diag, ...compileRes.diagnostics);
      instances.push({
        id: inst.id,
        source,
        result: { ok: false, program: null, json: null, diagnostics: [diag, ...compileRes.diagnostics] },
      });
      continue;
    }
    diagnostics.push(...compileRes.diagnostics);
    instances.push({
      id: inst.id,
      source,
      result: compileRes,
    });
  }

  const ok =
    diagnostics.every((d) => d.severity !== "error") &&
    instances.length === tpl.instances.length &&
    instances.every((i) => i.result.ok);

  return {
    ok,
    templateId: tpl.id,
    instances,
    diagnostics,
  };
}
