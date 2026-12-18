import type { CaseProgramV1 } from "@dc/core";
import type { Diagnostic } from "../diagnostics.js";
import { BudgetExceededError, findConsistentCandidates } from "../solver/epistemicSolver.js";

function buildProgramGraph(
  program: CaseProgramV1,
  excludeRetryBackEdges = false
): {
  successors: number[][];
  predecessors: number[][];
} {
  const n = program.program.length;
  const successors: number[][] = Array.from({ length: n }, () => []);
  const predecessors: number[][] = Array.from({ length: n }, () => []);
  const labels = program.labels;

  const addEdge = (from: number, to: number | undefined): void => {
    if (to === undefined || to < 0 || to >= n) return;
    const row = successors[from]!;
    if (!row.includes(to)) {
      row.push(to);
      predecessors[to]!.push(from);
    }
  };

  const resolveLabel = (name: string): number | undefined => labels[name];

  for (let pc = 0; pc < n; pc += 1) {
    const instr = program.program[pc]!;
    switch (instr.op) {
      case "end":
        break;
      case "goto":
        if (!(excludeRetryBackEdges && instr.to.startsWith("__retry_"))) {
          addEdge(pc, resolveLabel(instr.to));
        }
        break;
      case "call":
        addEdge(pc, resolveLabel(instr.to));
        break;
      case "return":
        // Resolved below by tracing call sites into callee bodies
        break;
      case "if":
        addEdge(pc, pc + 1);
        addEdge(pc, resolveLabel(instr.goto));
        break;
      case "choice":
        for (const opt of instr.options) {
          addEdge(pc, resolveLabel(opt.goto));
        }
        break;
      case "interact":
      case "accuse": {
        const targets = Object.values(instr.outcomes);
        if (targets.length === 0) {
          addEdge(pc, pc + 1);
        } else {
          for (const lbl of targets) {
            addEdge(pc, resolveLabel(lbl));
          }
        }
        break;
      }
      default:
        addEdge(pc, pc + 1);
        break;
    }
  }

  // Link every subroutine return inside a called target back to its call return site (callPc + 1)
  const callsWithReturnedInner = new Set<number>();
  let edgeAdded = true;
  while (edgeAdded) {
    edgeAdded = false;
    for (let callPc = 0; callPc < n; callPc += 1) {
      const instr = program.program[callPc]!;
      if (instr.op !== "call") continue;
      const targetPc = resolveLabel(instr.to);
      if (targetPc === undefined || callPc + 1 >= n) continue;

      const subVisited = new Set<number>([targetPc]);
      const queue = [targetPc];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        const subInstr = program.program[cur]!;
        if (subInstr.op === "return") {
          if (!(successors[cur] ?? []).includes(callPc + 1)) {
            addEdge(cur, callPc + 1);
            edgeAdded = true;
          }
          continue;
        }
        if (subInstr.op === "call") {
          // Continue past nested call once its callee has linked a return back to cur + 1
          if (callsWithReturnedInner.has(cur) && cur + 1 < n && !subVisited.has(cur + 1)) {
            subVisited.add(cur + 1);
            queue.push(cur + 1);
          }
          continue;
        }
        for (const nxt of successors[cur] ?? []) {
          if (!subVisited.has(nxt)) {
            subVisited.add(nxt);
            queue.push(nxt);
          }
        }
      }
    }
    for (let pc = 0; pc < n; pc += 1) {
      if (
        program.program[pc]?.op === "call" &&
        pc + 1 < n &&
        (predecessors[pc + 1] ?? []).some((p) => program.program[p]?.op === "return")
      ) {
        callsWithReturnedInner.add(pc);
      }
    }
  }

  return { successors, predecessors };
}

function setsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const val of a) {
    if (!b.has(val)) return false;
  }
  return true;
}

function computeReachable(
  program: CaseProgramV1,
  successors: number[][]
): Set<number> {
  const n = program.program.length;
  const reachable = new Set<number>();
  if (program.entry >= 0 && program.entry < n) {
    const queue = [program.entry];
    reachable.add(program.entry);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nxt of successors[cur] ?? []) {
        if (!reachable.has(nxt)) {
          reachable.add(nxt);
          queue.push(nxt);
        }
      }
    }
  }
  return reachable;
}

function computeClueDataflow(
  program: CaseProgramV1,
  reachable: ReadonlySet<number>,
  predecessors: number[][]
): { mustIn: Array<Set<string>>; mayIn: Array<Set<string>> } {
  const n = program.program.length;
  const allClueIds = new Set<string>(Object.keys(program.world?.clues ?? {}));
  for (const instr of program.program) {
    if (instr.op === "clue.add") allClueIds.add(instr.clueId);
  }

  const mustIn: Array<Set<string>> = Array.from({ length: n }, (_, pc) =>
    pc === program.entry ? new Set<string>() : new Set<string>(allClueIds)
  );
  const mustOut: Array<Set<string>> = Array.from({ length: n }, (_, pc) =>
    pc === program.entry ? new Set<string>() : new Set<string>(allClueIds)
  );

  const transferClue = (inSet: ReadonlySet<string>, pc: number): Set<string> => {
    const instr = program.program[pc]!;
    if (instr.op !== "clue.add") return new Set(inSet);
    const out = new Set(inSet);
    out.add(instr.clueId);
    return out;
  };

  let changed = true;
  while (changed) {
    changed = false;
    for (const pc of reachable) {
      let nextIn: Set<string>;
      if (pc === program.entry) {
        nextIn = new Set<string>();
      } else {
        const preds = (predecessors[pc] ?? []).filter((p) => reachable.has(p));
        if (preds.length === 0) {
          nextIn = new Set<string>();
        } else {
          const firstPredOut = mustOut[preds[0]!]!;
          nextIn = new Set<string>();
          for (const cid of firstPredOut) {
            if (preds.every((p) => mustOut[p]!.has(cid))) {
              nextIn.add(cid);
            }
          }
        }
      }
      const nextOut = transferClue(nextIn, pc);
      if (!setsEqual(nextIn, mustIn[pc]!) || !setsEqual(nextOut, mustOut[pc]!)) {
        mustIn[pc] = nextIn;
        mustOut[pc] = nextOut;
        changed = true;
      }
    }
  }

  const mayIn: Array<Set<string>> = Array.from({ length: n }, () => new Set<string>());
  const mayOut: Array<Set<string>> = Array.from({ length: n }, () => new Set<string>());
  changed = true;
  while (changed) {
    changed = false;
    for (const pc of reachable) {
      const nextIn = new Set<string>();
      for (const pred of predecessors[pc] ?? []) {
        if (!reachable.has(pred)) continue;
        for (const cid of mayOut[pred]!) nextIn.add(cid);
      }
      const nextOut = transferClue(nextIn, pc);
      if (!setsEqual(nextIn, mayIn[pc]!) || !setsEqual(nextOut, mayOut[pc]!)) {
        mayIn[pc] = nextIn;
        mayOut[pc] = nextOut;
        changed = true;
      }
    }
  }

  return { mustIn, mayIn };
}

/**
 * Extracts per-accusation CFG may-revealed and must-revealed clue sets for the epistemic solver.
 */
export function collectAccuseClueSets(program: CaseProgramV1): {
  mayByAccuseId: Map<string, string[]>;
  mustByAccuseId: Map<string, string[]>;
} {
  const mayByAccuseId = new Map<string, string[]>();
  const mustByAccuseId = new Map<string, string[]>();
  if (program.program.length === 0) return { mayByAccuseId, mustByAccuseId };

  const { successors, predecessors } = buildProgramGraph(program, true);
  const reachable = computeReachable(program, successors);
  const { mustIn, mayIn } = computeClueDataflow(program, reachable, predecessors);

  for (let pc = 0; pc < program.program.length; pc += 1) {
    const instr = program.program[pc]!;
    if (instr.op !== "accuse" || !reachable.has(pc)) continue;
    mayByAccuseId.set(instr.id, [...(mayIn[pc] ?? [])].sort());
    mustByAccuseId.set(instr.id, [...(mustIn[pc] ?? [])].sort());
  }

  return { mayByAccuseId, mustByAccuseId };
}

/**
 * Verifies control-flow reachability, termination, fair-play clue availability,
 * and "can't tell yet" ambiguity checkpoints (`CC-08`, `CC-09`, `CC-11`).
 */
export function analyzeCaseCfg(program: CaseProgramV1, file: string): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const n = program.program.length;
  if (n === 0) return diagnostics;

  const { successors, predecessors } = buildProgramGraph(program);

  // 1. Forward reachability from entry (`CC-11`)
  const reachable = computeReachable(program, successors);

  const SIGNIFICANT_UNREACHABLE_OPS = new Set([
    "scene.set",
    "say",
    "narrate",
    "interact",
    "accuse",
    "clue.add",
    "card.award",
    "carry",
    "checkpoint",
    "choice",
  ]);
  const reportedDeadLines = new Set<number>();
  for (let pc = 0; pc < n; pc += 1) {
    if (reachable.has(pc)) continue;
    const instr = program.program[pc]!;
    if (!SIGNIFICANT_UNREACHABLE_OPS.has(instr.op)) continue;
    const line = program.sourceMap[String(pc)]?.line ?? 1;
    if (reportedDeadLines.has(line)) continue;
    reportedDeadLines.add(line);
    diagnostics.push({
      code: "CC-11",
      severity: "error",
      file,
      line,
      column: 1,
      message: `Unreachable instruction '${instr.op}' cannot be reached from case entry.`,
      suggestion: "Remove dead script after '@goto' or ensure a choice/branch jumps to its label.",
    });
  }

  // 2. Reverse reachability from reachable `end` instructions (`CC-11` termination)
  const canReachEnd = new Set<number>();
  const endQueue: number[] = [];
  for (const pc of reachable) {
    if (program.program[pc]?.op === "end") {
      canReachEnd.add(pc);
      endQueue.push(pc);
    }
  }
  while (endQueue.length > 0) {
    const cur = endQueue.shift()!;
    for (const prev of predecessors[cur] ?? []) {
      if (reachable.has(prev) && !canReachEnd.has(prev)) {
        canReachEnd.add(prev);
        endQueue.push(prev);
      }
    }
  }

  const reportedNonTermLines = new Set<number>();
  for (const pc of reachable) {
    if (canReachEnd.has(pc)) continue;
    const instr = program.program[pc]!;
    const line = program.sourceMap[String(pc)]?.line ?? 1;
    if (reportedNonTermLines.has(line)) continue;
    reportedNonTermLines.add(line);
    diagnostics.push({
      code: "CC-11",
      severity: "error",
      file,
      line,
      column: 1,
      message: `Reachable instruction '${instr.op}' has no path that reaches '@end'.`,
      suggestion: "Check loops and '@goto' targets so every branch can finish the case.",
    });
  }

  // 3. Must-clues fixed point (`CC-08`) & May-clues fixed point (`CC-09`)
  const { mustIn, mayIn } = computeClueDataflow(program, reachable, predecessors);

  // 4. Evaluate CC-08 (fair play on every path) and CC-09 ("can't tell yet" ambiguity)
  for (const pc of reachable) {
    const instr = program.program[pc]!;
    const line = program.sourceMap[String(pc)]?.line ?? 1;

    if (instr.op === "accuse" && !instr.cantTellExpected) {
      const proofSpec = program.proofs[instr.unknown];
      const guaranteedClues = mustIn[pc]!;
      const hasGuaranteedProof =
        Boolean(proofSpec) &&
        proofSpec!.sets.some((set) => set.every((cid) => guaranteedClues.has(cid)));

      if (!hasGuaranteedProof) {
        diagnostics.push({
          code: "CC-08",
          severity: "error",
          file,
          line,
          column: 1,
          message: `Fair-play error on accusation '${instr.unknown}': not all paths reveal a complete proof set beforehand (guaranteed clues: [${[...guaranteedClues].sort().join(", ") || "none"}]).`,
          suggestion: "Ensure required '@clue' lines run on every branch leading to this accusation.",
        });
      }
    }

    if (instr.op === "interact" && instr.component === "choose@1" && instr.mode !== "demo") {
      const validSupportClues = instr.config["validSupportClues"];
      const hasInlineEvidence = Array.isArray(instr.config["evidence"]);
      if (
        !hasInlineEvidence &&
        Array.isArray(validSupportClues) &&
        validSupportClues.length > 0
      ) {
        const guaranteedClues = mustIn[pc]!;
        const hasAnySupport = validSupportClues.some(
          (cid) => typeof cid === "string" && guaranteedClues.has(cid)
        );
        if (!hasAnySupport) {
          diagnostics.push({
            code: "CC-08",
            severity: "error",
            file,
            line,
            column: 1,
            message: `Fair-play error on choose@1 '${instr.id}': none of validSupportClues [${validSupportClues.join(", ")}] is guaranteed to be revealed beforehand.`,
            suggestion: "Reveal at least one valid supporting clue with '@clue' before this interaction or supply inline 'evidence'.",
          });
        }
      }
    }

    const isCantTellCheck =
      (instr.op === "checkpoint" && instr.kind === "cant_tell_yet") ||
      (instr.op === "accuse" && instr.cantTellExpected === true);

    if (isCantTellCheck) {
      if (!program.world) {
        diagnostics.push({
          code: "CC-09",
          severity: "error",
          file,
          line,
          column: 1,
          message: `'Can't tell yet' checkpoint requires a declared 'world' block.`,
        });
        continue;
      }
      const targetUnknown =
        instr.op === "accuse"
          ? instr.unknown
          : (instr.unknownId ?? Object.keys(program.world.unknowns)[0]);
      if (!targetUnknown || !program.world.unknowns[targetUnknown]) {
        diagnostics.push({
          code: "CC-09",
          severity: "error",
          file,
          line,
          column: 1,
          message: `'Can't tell yet' checkpoint references missing or unknown target '${String(targetUnknown ?? "")}'.`,
        });
        continue;
      }
      const possibleClues = [...mayIn[pc]!];
      try {
        const candidates = findConsistentCandidates(program.world, possibleClues, targetUnknown);
        if (candidates.size < 2) {
          diagnostics.push({
            code: "CC-09",
            severity: "error",
            file,
            line,
            column: 1,
            message: `'Can't tell yet' checkpoint for '${targetUnknown}' only has ${candidates.size} surviving candidate(s) ([${[...candidates].sort().join(", ")}]) under possible clues [${possibleClues.sort().join(", ")}].`,
            suggestion: "Move the checkpoint earlier before the narrowing clue, or relax earlier clues.",
          });
        }
      } catch (err) {
        if (err instanceof BudgetExceededError) {
          diagnostics.push({
            code: "CC-09",
            severity: "error",
            file,
            line,
            column: 1,
            message: err.message,
          });
        } else {
          throw err;
        }
      }
    }
  }

  return diagnostics;
}
