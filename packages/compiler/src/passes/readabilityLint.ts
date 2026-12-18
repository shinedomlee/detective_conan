import type { CaseProgramV1 } from "@dc/core";
import type { Diagnostic } from "../diagnostics.js";

const AMBIGUOUS_ALL_NOT = /\b(?:all|every)\b[^.!?]*(?:\bnot\b|n['’]t\b)/i;
const VAGUE_LOGIC_WORD =
  /\b(?:about|almost|approximately|around|many|maybe|near|nearby|probably|several|soon)\b/i;
const UI_BUTTON_LEAK =
  /\b(?:tap|click|press)\s+(?:["'‘“][^"'’”]+["'’”]|the\s+(?:button|card|option|one)\b)/i;

function indexStringKeysFromValue(value: unknown, line: number, out: Map<string, number>): void {
  if (typeof value === "string") {
    if (value.startsWith("s.") && !out.has(value)) {
      out.set(value, line);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) indexStringKeysFromValue(entry, line, out);
    return;
  }
  if (value && typeof value === "object") {
    for (const v of Object.values(value)) {
      indexStringKeysFromValue(v, line, out);
    }
  }
}

function splitSentences(text: string): string[] {
  return text
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function countWords(sentence: string): number {
  const matches = sentence.match(/[A-Za-z0-9'’-]+/g);
  return matches ? matches.length : 0;
}

/**
 * Non-blocking English clue-language & Rank 1 readability linter (`CC-12`).
 */
export function lintReadability(program: CaseProgramV1, file: string): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  const clueLineByKey = new Map<string, number>();
  const instrLineByKey = new Map<string, number>();
  program.program.forEach((instr, pc) => {
    const line = program.sourceMap[String(pc)]?.line ?? 1;
    indexStringKeysFromValue(instr, line, instrLineByKey);
  });

  if (program.world) {
    for (const [clueId, clue] of Object.entries(program.world.clues)) {
      const text = program.strings[clue.textKey];
      if (!text) continue;
      clueLineByKey.set(clue.textKey, 1);

      if (clue.logic && VAGUE_LOGIC_WORD.test(text)) {
        const hit = VAGUE_LOGIC_WORD.exec(text)?.[0] ?? "";
        diagnostics.push({
          code: "CC-12",
          severity: "warning",
          file,
          line: 1,
          column: 1,
          message: `Clue '${clueId}' has formal logic but uses vague word '${hit}' ("${text}").`,
          suggestion: "Replace vague words in logic-bearing clues with exact attributes or numbers.",
        });
      }
    }
  }

  for (const [key, text] of Object.entries(program.strings)) {
    if (!text || text.startsWith("@")) continue;
    const line = instrLineByKey.get(key) ?? clueLineByKey.get(key) ?? 1;

    if (AMBIGUOUS_ALL_NOT.test(text)) {
      diagnostics.push({
        code: "CC-12",
        severity: "warning",
        file,
        line,
        column: 1,
        message: `Ambiguous quantifier 'all ... not' phrasing: "${text}".`,
        suggestion: "Rewrite clearly as 'none ...' or 'not every ...' / 'some ... do not'.",
      });
    }

    if (UI_BUTTON_LEAK.test(text)) {
      diagnostics.push({
        code: "CC-12",
        severity: "warning",
        file,
        line,
        column: 1,
        message: `Text tells player which UI control to tap: "${text}".`,
        suggestion: "Guide reasoning in story terms without naming clickable UI button labels.",
      });
    }

    if (program.header.rank === "R1") {
      for (const sentence of splitSentences(text)) {
        const words = countWords(sentence);
        if (words > 16) {
          diagnostics.push({
            code: "CC-12",
            severity: "warning",
            file,
            line,
            column: 1,
            message: `Sentence has ${words} words (> 16 recommended at Rank 1): "${sentence}".`,
            suggestion: "Split long Rank 1 sentences so Chris can read each step comfortably.",
          });
        }
      }
    }
  }

  return diagnostics;
}
