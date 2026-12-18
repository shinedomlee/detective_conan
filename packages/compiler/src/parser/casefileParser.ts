import { LineCounter, parseDocument } from "yaml";
import { z } from "zod";
import {
  BeatSchema,
  ClueSourceSchema,
  RankSchema,
  StageSlotSchema,
  ToolIdSchema,
  type Beat,
  type ClueSource,
  type StageSlot,
  type ToolId,
} from "@dc/core";
import type { Diagnostic } from "../diagnostics.js";

const WorldSectionSchema = z
  .object({
    shown: z.array(z.string().min(1)).default([]),
    unknown: z.record(z.string(), z.object({ one_of: z.string().min(1) })).default({}),
    truth: z.record(z.string(), z.string().min(1)).default({}),
    order: z.array(z.string().min(1)).optional(),
  })
  .catchall(z.record(z.string(), z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))));

const ClueFrontmatterSchema = z.object({
  text: z.string().min(1),
  source: ClueSourceSchema,
  by: z.string().min(1).optional(),
  logic: z.string().min(1).optional(),
  reveals: z.array(z.string().min(1)).optional(),
  truthful: z.boolean().optional(),
});

export const CasefileFrontmatterSchema = z.object({
  id: z.string().min(1),
  version: z.string().min(1).default("1.0.0"),
  title: z.string().min(1),
  casebook: z.string().min(1),
  order: z.number().int().positive(),
  rank: RankSchema,
  setting: z.string().min(1),
  kind: z.enum(["story", "check", "side"]).default("story"),
  watsonPrompt: z.string().min(1).optional(),
  units: z.array(z.string().min(1)).min(1),
  assesses: z.array(z.string().min(1)).min(1),
  minutes: z.number().positive(),
  cast: z.array(z.string().min(1)).min(1),
  tools: z.array(ToolIdSchema).default(["notebook", "clueBoard", "casebook"]),
  language: z.string().min(1).default("en"),
  languageBound: z.boolean().optional(),
  world: WorldSectionSchema.optional(),
  clues: z.record(z.string(), ClueFrontmatterSchema).optional(),
});

export type CasefileFrontmatter = z.output<typeof CasefileFrontmatterSchema>;
export type ClueFrontmatter = z.output<typeof ClueFrontmatterSchema>;

export interface SourceSpan {
  file: string;
  line: number;
  column: number;
}

export interface OutcomeBranchAst {
  kind: "correct" | "wrong" | "trap";
  trapTag?: string | undefined;
  span: SourceSpan;
  body: BodyNodeAst[];
}

export type BodyNodeAst =
  | { kind: "label"; name: string; span: SourceSpan }
  | { kind: "scene"; sceneId: string; music?: string | undefined; span: SourceSpan }
  | { kind: "enter"; actor: string; slot: StageSlot; pose?: string | undefined; span: SourceSpan }
  | { kind: "exit"; actor: string; span: SourceSpan }
  | { kind: "pose"; actor: string; pose: string; span: SourceSpan }
  | { kind: "wait"; ms?: number | undefined; span: SourceSpan }
  | { kind: "give"; tool: ToolId; span: SourceSpan }
  | { kind: "clue"; clueId: string; span: SourceSpan }
  | { kind: "note"; id: string; text: string; fixed: boolean; span: SourceSpan }
  | { kind: "demo"; interactId: string; itemNumber: number; span: SourceSpan }
  | { kind: "card"; unitId: string; span: SourceSpan }
  | { kind: "carry"; text: string; span: SourceSpan }
  | { kind: "checkpoint"; checkpointKind: "cant_tell_yet" | "mastery"; unknownId?: string | undefined; span: SourceSpan }
  | { kind: "set"; name: string; expr: string; span: SourceSpan }
  | { kind: "if_goto"; condition: string; target: string; span: SourceSpan }
  | { kind: "goto"; target: string; span: SourceSpan }
  | { kind: "call"; target: string; span: SourceSpan }
  | { kind: "return"; span: SourceSpan }
  | { kind: "end_case"; span: SourceSpan }
  | { kind: "say"; actor: string; text: string; span: SourceSpan }
  | { kind: "narrate"; text: string; span: SourceSpan }
  | {
      kind: "interact";
      component: string;
      id: string;
      rawConfig: Record<string, unknown>;
      outcomes: OutcomeBranchAst[];
      span: SourceSpan;
    }
  | {
      kind: "accuse";
      unknown: string;
      rawConfig: Record<string, unknown>;
      outcomes: OutcomeBranchAst[];
      span: SourceSpan;
    }
  | {
      kind: "choice";
      id: string;
      rawConfig: Record<string, unknown>;
      span: SourceSpan;
    };

export interface SceneAst {
  title: string;
  beat: Beat;
  span: SourceSpan;
  nodes: BodyNodeAst[];
}

export interface CasefileAst {
  file: string;
  frontmatter: CasefileFrontmatter | null;
  scenes: SceneAst[];
}

export interface ParseCasefileResult {
  ast: CasefileAst;
  diagnostics: Diagnostic[];
}

function splitQuotedArgs(rest: string): { args: string[]; unterminatedQuote: boolean } {
  const args: string[] = [];
  let i = 0;
  let unterminatedQuote = false;
  while (i < rest.length) {
    while (i < rest.length && /\s/.test(rest[i] ?? "")) i++;
    if (i >= rest.length) break;
    const ch = rest[i] ?? "";
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      let buf = "";
      let closed = false;
      while (i < rest.length) {
        const cur = rest[i] ?? "";
        if (cur === "\\" && i + 1 < rest.length) {
          buf += rest[i + 1] ?? "";
          i += 2;
          continue;
        }
        if (cur === quote) {
          closed = true;
          i++;
          break;
        }
        buf += cur;
        i++;
      }
      if (!closed) {
        unterminatedQuote = true;
      }
      args.push(buf);
    } else {
      let buf = "";
      while (i < rest.length && !/\s/.test(rest[i] ?? "")) {
        buf += rest[i] ?? "";
        i++;
      }
      args.push(buf);
    }
  }
  return { args, unterminatedQuote };
}

function parseYamlChunk(
  yamlText: string,
  file: string,
  baseLine: number,
  diagnostics: Diagnostic[]
): { value: unknown; doc: ReturnType<typeof parseDocument>; lineCounter: LineCounter } | null {
  const lineCounter = new LineCounter();
  const doc = parseDocument(yamlText, { lineCounter });
  for (const err of doc.errors) {
    const pos = err.pos[0] >= 0 ? lineCounter.linePos(err.pos[0]) : { line: 1, col: 1 };
    diagnostics.push({
      code: "CC-01",
      severity: "error",
      file,
      line: baseLine + pos.line - 1,
      column: pos.col,
      message: `YAML syntax error: ${err.message.split("\n")[0] ?? err.message}`,
      suggestion: "Check YAML indentation, colons, and quoting.",
    });
  }
  if (doc.errors.length > 0) return null;
  return { value: doc.toJS(), doc, lineCounter };
}

/**
 * Parses a Casefile (.case.md) into an AST with exact source spans,
 * collecting all syntax diagnostics rather than failing on the first error (CC-01).
 */
export function parseCasefile(source: string, file: string): ParseCasefileResult {
  const diagnostics: Diagnostic[] = [];
  const lines = source.replace(/\r\n/g, "\n").split("\n");

  let cursor = 0;
  while (cursor < lines.length && (lines[cursor]?.trim() ?? "") === "") {
    cursor++;
  }

  let frontmatter: CasefileFrontmatter | null = null;

  if ((lines[cursor]?.trim() ?? "") !== "---") {
    diagnostics.push({
      code: "CC-01",
      severity: "error",
      file,
      line: cursor + 1,
      column: 1,
      message: "Casefile must begin with YAML frontmatter delimited by '---'.",
      suggestion: "Add '---' on line 1, header fields, and closing '---'.",
    });
  } else {
    const fmStartLine = cursor + 2; // 1-based line inside YAML
    let fmEnd = -1;
    for (let i = cursor + 1; i < lines.length; i++) {
      if ((lines[i]?.trim() ?? "") === "---") {
        fmEnd = i;
        break;
      }
    }
    if (fmEnd === -1) {
      diagnostics.push({
        code: "CC-01",
        severity: "error",
        file,
        line: cursor + 1,
        column: 1,
        message: "Unterminated YAML frontmatter (missing closing '---').",
        suggestion: "Close frontmatter with '---' before the first scene heading.",
      });
      cursor = lines.length;
    } else {
      const yamlBlock = lines.slice(cursor + 1, fmEnd).join("\n");
      const parsedChunk = parseYamlChunk(yamlBlock, file, fmStartLine, diagnostics);
      if (parsedChunk !== null) {
        const parsedFm = CasefileFrontmatterSchema.safeParse(parsedChunk.value);
        if (!parsedFm.success) {
          for (const issue of parsedFm.error.issues) {
            let errLine = cursor + 1;
            let errCol = 1;
            if (issue.path.length > 0) {
              const node = parsedChunk.doc.getIn(issue.path as (string | number)[], true);
              const range =
                node && typeof node === "object" && "range" in node
                  ? (node as { range?: [number, number, number] }).range
                  : undefined;
              if (range && range[0] >= 0) {
                const lp = parsedChunk.lineCounter.linePos(range[0]);
                errLine = fmStartLine + lp.line - 1;
                errCol = lp.col;
              }
            }
            diagnostics.push({
              code: "CC-01",
              severity: "error",
              file,
              line: errLine,
              column: errCol,
              message: `Invalid frontmatter at '${issue.path.join(".") || "root"}': ${issue.message}`,
              suggestion: "Check required Casefile header fields (id, title, casebook, order, rank, setting, units, assesses, minutes, cast).",
            });
          }
        } else {
          frontmatter = parsedFm.data;
        }
      }
      cursor = fmEnd + 1;
    }
  }

  const scenes: SceneAst[] = [];
  let currentScene: SceneAst | null = null;
  type OutcomeTargetNode = Extract<BodyNodeAst, { kind: "interact" | "accuse" }>;
  const targetRef: { current: OutcomeTargetNode | null } = { current: null };
  let activeOutcomeBranch: OutcomeBranchAst | null = null;

  function appendNode(node: BodyNodeAst): void {
    if (activeOutcomeBranch) {
      activeOutcomeBranch.body.push(node);
      return;
    }
    if (!currentScene) {
      diagnostics.push({
        code: "CC-01",
        severity: "error",
        file,
        line: node.span.line,
        column: node.span.column,
        message: `Statement appears outside any scene heading ('## Title {beat: ...}').`,
        suggestion: "Add a '## Scene Title {beat: hook}' heading before screenplay lines.",
      });
      return;
    }
    currentScene.nodes.push(node);
    if (node.kind === "interact" || node.kind === "accuse") {
      targetRef.current = node;
    } else if (node.kind !== "label") {
      targetRef.current = null;
    }
  }

  while (cursor < lines.length) {
    const rawLine = lines[cursor] ?? "";
    const trimmed = rawLine.trim();
    const lineNum = cursor + 1;
    const span: SourceSpan = { file, line: lineNum, column: 1 };

    if (trimmed === "" || trimmed.startsWith("//") || trimmed.startsWith("<!--")) {
      cursor++;
      continue;
    }

    // Scene heading: ## <Title> {beat: <beat>}
    if (trimmed.startsWith("##")) {
      if (activeOutcomeBranch) {
        diagnostics.push({
          code: "CC-01",
          severity: "error",
          file,
          line: activeOutcomeBranch.span.line,
          column: 1,
          message: "Unclosed @on outcome handler block before next scene.",
          suggestion: "Add '@end' after the outcome handler branches.",
        });
        activeOutcomeBranch = null;
        targetRef.current = null;
      }

      const sceneMatch = /^##\s+(.+?)\s*\{beat:\s*([A-Za-z0-9_-]+)\s*\}\s*$/.exec(trimmed);
      if (!sceneMatch) {
        diagnostics.push({
          code: "CC-01",
          severity: "error",
          file,
          line: lineNum,
          column: 1,
          message: `Malformed scene heading '${trimmed}'. Expected '## <Title> {beat: hook|model|try|prove|name|carry}'.`,
          suggestion: "Add '{beat: hook|model|try|prove|name|carry}' to the scene heading.",
        });
        cursor++;
        continue;
      }

      const title = (sceneMatch[1] ?? "").trim();
      const beatRaw = sceneMatch[2] ?? "";
      const beatParse = BeatSchema.safeParse(beatRaw);
      if (!beatParse.success) {
        diagnostics.push({
          code: "CC-01",
          severity: "error",
          file,
          line: lineNum,
          column: 1,
          message: `Invalid beat '${beatRaw}'. Expected one of: hook, model, try, prove, name, carry.`,
        });
        cursor++;
        continue;
      }

      currentScene = { title, beat: beatParse.data, span, nodes: [] };
      scenes.push(currentScene);
      targetRef.current = null;
      cursor++;
      continue;
    }

    // Label: {#label_name}
    const labelMatch = /^\{#([A-Za-z_][A-Za-z0-9_-]*)\}$/.exec(trimmed);
    if (labelMatch) {
      appendNode({ kind: "label", name: labelMatch[1] ?? "", span });
      cursor++;
      continue;
    }

    // Fenced block: ::: interact|accuse|choice ... :::
    if (trimmed.startsWith(":::")) {
      if (activeOutcomeBranch) {
        diagnostics.push({
          code: "CC-01",
          severity: "error",
          file,
          line: lineNum,
          column: 1,
          message: "Cannot nest ':::' block inside an open '@on' handler without '@end'.",
          suggestion: "Close the previous outcome block with '@end'.",
        });
        activeOutcomeBranch = null;
      }

      const headerArgs = trimmed.slice(3).trim().split(/\s+/);
      const blockKind = headerArgs[0];
      const blockStartLine = lineNum;
      let blockEnd = -1;
      for (let j = cursor + 1; j < lines.length; j++) {
        if ((lines[j]?.trim() ?? "") === ":::") {
          blockEnd = j;
          break;
        }
      }
      if (blockEnd === -1) {
        diagnostics.push({
          code: "CC-01",
          severity: "error",
          file,
          line: blockStartLine,
          column: 1,
          message: `Unterminated ':::' block starting at line ${blockStartLine}.`,
          suggestion: "Add a closing ':::' line.",
        });
        break;
      }

      const yamlBody = lines.slice(cursor + 1, blockEnd).join("\n");
      const parsedChunk =
        yamlBody.trim() === ""
          ? { value: {} }
          : parseYamlChunk(yamlBody, file, blockStartLine + 1, diagnostics);
      const parsedYaml = parsedChunk?.value ?? null;
      const rawConfig =
        parsedYaml !== null && typeof parsedYaml === "object" && !Array.isArray(parsedYaml)
          ? (parsedYaml as Record<string, unknown>)
          : {};

      if (blockKind === "interact" && headerArgs.length === 3) {
        appendNode({
          kind: "interact",
          component: headerArgs[1] ?? "",
          id: headerArgs[2] ?? "",
          rawConfig,
          outcomes: [],
          span,
        });
      } else if (blockKind === "accuse" && headerArgs.length === 2) {
        appendNode({
          kind: "accuse",
          unknown: headerArgs[1] ?? "",
          rawConfig,
          outcomes: [],
          span,
        });
      } else if (blockKind === "choice" && headerArgs.length === 2) {
        appendNode({
          kind: "choice",
          id: headerArgs[1] ?? "",
          rawConfig,
          span,
        });
      } else {
        diagnostics.push({
          code: "CC-01",
          severity: "error",
          file,
          line: blockStartLine,
          column: 1,
          message: `Malformed block header '${trimmed}'. Expected '::: interact <component> <id>', '::: accuse <unknown>', or '::: choice <id>'.`,
        });
      }

      cursor = blockEnd + 1;
      continue;
    }

    // Directives: @...
    if (trimmed.startsWith("@")) {
      if (trimmed === "@end") {
        if (!targetRef.current || !activeOutcomeBranch) {
          diagnostics.push({
            code: "CC-01",
            severity: "error",
            file,
            line: lineNum,
            column: 1,
            message: "Unexpected '@end' with no open '@on' outcome handler.",
          });
        } else {
          activeOutcomeBranch = null;
          targetRef.current = null;
        }
        cursor++;
        continue;
      }

      if (trimmed.startsWith("@on ")) {
        const targetNode = targetRef.current;
        if (!targetNode) {
          diagnostics.push({
            code: "CC-01",
            severity: "error",
            file,
            line: lineNum,
            column: 1,
            message: `'${trimmed}' must immediately follow an 'interact' or 'accuse' block.`,
          });
          cursor++;
          continue;
        }
        const parts = trimmed.split(/\s+/);
        const mode = parts[1];
        if (mode === "correct" && parts.length === 2) {
          const branch: OutcomeBranchAst = { kind: "correct", span, body: [] };
          targetNode.outcomes.push(branch);
          activeOutcomeBranch = branch;
        } else if (mode === "wrong" && parts.length === 2) {
          const branch: OutcomeBranchAst = { kind: "wrong", span, body: [] };
          targetNode.outcomes.push(branch);
          activeOutcomeBranch = branch;
        } else if (mode === "trap" && parts.length === 3) {
          const branch: OutcomeBranchAst = { kind: "trap", trapTag: parts[2] ?? "", span, body: [] };
          targetNode.outcomes.push(branch);
          activeOutcomeBranch = branch;
        } else {
          diagnostics.push({
            code: "CC-01",
            severity: "error",
            file,
            line: lineNum,
            column: 1,
            message: `Invalid '@on' directive '${trimmed}'. Expected '@on correct', '@on wrong', or '@on trap <TAG>'.`,
          });
        }
        cursor++;
        continue;
      }

      const { args, unterminatedQuote } = splitQuotedArgs(trimmed.slice(1));
      if (unterminatedQuote) {
        diagnostics.push({
          code: "CC-01",
          severity: "error",
          file,
          line: lineNum,
          column: 1,
          message: `Unterminated string quote in directive '${trimmed}'.`,
          suggestion: "Close the quoted string before the end of the line.",
        });
        cursor++;
        continue;
      }

      const cmd = args[0] ?? "";
      switch (cmd) {
        case "scene": {
          const sceneId = args[1];
          const extra = args.slice(2);
          const musicArg = extra.find((a) => a.startsWith("music:"));
          const unknownExtras = extra.filter((a) => !a.startsWith("music:"));
          if (!sceneId || unknownExtras.length > 0 || extra.length > 1) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: `Invalid '@scene' directive '${trimmed}'. Expected '@scene <sceneId> [music:<id>]'.` });
          } else {
            appendNode({ kind: "scene", sceneId, music: musicArg ? musicArg.slice(6) : undefined, span });
          }
          break;
        }
        case "enter": {
          const actor = args[1];
          const slotRaw = args[2];
          const slotParse = StageSlotSchema.safeParse(slotRaw);
          const extra = args.slice(3);
          const poseArg = extra.find((a) => a.startsWith("pose:"));
          const invalidExtra = extra.filter((a) => !a.startsWith("pose:"));
          if (!actor || !slotParse.success || invalidExtra.length > 0 || extra.length > 1) {
            diagnostics.push({
              code: "CC-01",
              severity: "error",
              file,
              line: lineNum,
              column: 1,
              message: `Invalid '@enter' directive '${trimmed}'. Expected '@enter <ACTOR> left|centre|right [pose:<p>]'.`,
            });
          } else {
            appendNode({
              kind: "enter",
              actor: actor.toLowerCase(),
              slot: slotParse.data,
              pose: poseArg ? poseArg.slice(5) : undefined,
              span,
            });
          }
          break;
        }
        case "exit": {
          const actor = args[1];
          if (!actor || args.length !== 2) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: "Expected '@exit <ACTOR>'." });
          } else {
            appendNode({ kind: "exit", actor: actor.toLowerCase(), span });
          }
          break;
        }
        case "pose": {
          const actor = args[1];
          const pose = args[2];
          if (!actor || !pose || args.length !== 3) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: "Expected '@pose <ACTOR> <pose>'." });
          } else {
            appendNode({ kind: "pose", actor: actor.toLowerCase(), pose, span });
          }
          break;
        }
        case "wait": {
          const msRaw = args[1];
          if (args.length > 2 || (msRaw !== undefined && Number.isNaN(Number(msRaw)))) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: `Invalid '@wait' directive '${trimmed}'.` });
          } else {
            appendNode({ kind: "wait", ms: msRaw !== undefined ? Number(msRaw) : undefined, span });
          }
          break;
        }
        case "give": {
          const toolParse = ToolIdSchema.safeParse(args[1]);
          if (!toolParse.success || args.length !== 2) {
            diagnostics.push({
              code: "CC-01",
              severity: "error",
              file,
              line: lineNum,
              column: 1,
              message: `Invalid '@give' directive '${trimmed}'. Expected '@give notebook|clueBoard|casebook'.`,
            });
          } else {
            appendNode({ kind: "give", tool: toolParse.data, span });
          }
          break;
        }
        case "clue": {
          const clueId = args[1];
          if (!clueId || args.length !== 2) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: "Expected '@clue <clueId>'." });
          } else {
            appendNode({ kind: "clue", clueId, span });
          }
          break;
        }
        case "note": {
          const id = args[1];
          const text = args[2];
          const flag = args[3];
          if (!id || text === undefined || args.length > 4 || (flag !== undefined && flag !== "fixed")) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: `Expected '@note <id> "<text>" [fixed]'.` });
          } else {
            appendNode({ kind: "note", id, text, fixed: flag === "fixed", span });
          }
          break;
        }
        case "demo": {
          const interactId = args[1];
          const kw = args[2];
          const num = Number(args[3]);
          if (!interactId || kw !== "item" || !Number.isInteger(num) || num < 1 || args.length !== 4) {
            diagnostics.push({
              code: "CC-01",
              severity: "error",
              file,
              line: lineNum,
              column: 1,
              message: `Invalid '@demo' directive '${trimmed}'. Expected '@demo <interactId> item <1-based-index>'.`,
            });
          } else {
            appendNode({ kind: "demo", interactId, itemNumber: num, span });
          }
          break;
        }
        case "card": {
          const unitId = args[1];
          if (!unitId || args.length !== 2) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: "Expected '@card <unitId>'." });
          } else {
            appendNode({ kind: "card", unitId, span });
          }
          break;
        }
        case "carry": {
          const text = args[1];
          if (!text || args.length !== 2) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: `Expected '@carry "<text>"'.` });
          } else {
            appendNode({ kind: "carry", text, span });
          }
          break;
        }
        case "checkpoint": {
          const ck = args[1];
          if (ck === "cant_tell_yet" && args[2] && args.length === 3) {
            appendNode({ kind: "checkpoint", checkpointKind: "cant_tell_yet", unknownId: args[2], span });
          } else if (ck === "mastery" && args.length === 2) {
            appendNode({ kind: "checkpoint", checkpointKind: "mastery", span });
          } else {
            diagnostics.push({
              code: "CC-01",
              severity: "error",
              file,
              line: lineNum,
              column: 1,
              message: `Invalid '@checkpoint' directive '${trimmed}'.`,
            });
          }
          break;
        }
        case "set": {
          const m = /^@set\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/.exec(trimmed);
          if (!m) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: `Expected '@set <var> = <expr>'.` });
          } else {
            appendNode({ kind: "set", name: m[1] ?? "", expr: (m[2] ?? "").trim(), span });
          }
          break;
        }
        case "if": {
          const m = /^@if\s+(.+?)\s+goto\s+([A-Za-z_][A-Za-z0-9_-]*)\s*$/.exec(trimmed);
          if (!m) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: `Expected '@if <expr> goto <label>'.` });
          } else {
            appendNode({ kind: "if_goto", condition: (m[1] ?? "").trim(), target: m[2] ?? "", span });
          }
          break;
        }
        case "goto": {
          const target = args[1];
          if (!target || args.length !== 2) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: "Expected '@goto <label>'." });
          } else {
            appendNode({ kind: "goto", target, span });
          }
          break;
        }
        case "call": {
          const target = args[1];
          if (!target || args.length !== 2) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: "Expected '@call <label>'." });
          } else {
            appendNode({ kind: "call", target, span });
          }
          break;
        }
        case "return":
          if (args.length !== 1) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: "Unexpected arguments to '@return'." });
          } else {
            appendNode({ kind: "return", span });
          }
          break;
        case "end_case":
          if (args.length !== 1) {
            diagnostics.push({ code: "CC-01", severity: "error", file, line: lineNum, column: 1, message: "Unexpected arguments to '@end_case'." });
          } else {
            appendNode({ kind: "end_case", span });
          }
          break;
        default:
          diagnostics.push({
            code: "CC-01",
            severity: "error",
            file,
            line: lineNum,
            column: 1,
            message: `Unknown directive '@${cmd}'.`,
          });
      }
      cursor++;
      continue;
    }

    // Dialogue line: ACTOR_ID: text
    const sayMatch = /^([A-Za-z_][A-Za-z0-9_-]*):\s+(.+)$/.exec(trimmed);
    if (sayMatch) {
      appendNode({
        kind: "say",
        actor: (sayMatch[1] ?? "").toLowerCase(),
        text: (sayMatch[2] ?? "").trim(),
        span,
      });
      cursor++;
      continue;
    }

    // Narration paragraph line
    appendNode({ kind: "narrate", text: trimmed, span });
    cursor++;
  }

  if (activeOutcomeBranch) {
    diagnostics.push({
      code: "CC-01",
      severity: "error",
      file,
      line: activeOutcomeBranch.span.line,
      column: 1,
      message: "Unclosed '@on' outcome handler block at end of file.",
      suggestion: "Add '@end' after the outcome handler.",
    });
  }

  return {
    ast: { file, frontmatter, scenes },
    diagnostics,
  };
}

export function isClueSource(val: string): val is ClueSource {
  return ClueSourceSchema.safeParse(val).success;
}
