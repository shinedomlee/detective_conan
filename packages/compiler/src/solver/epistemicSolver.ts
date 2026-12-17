import {
  UNREVEALED_SENTINEL,
  collectClueNumericLiterals,
  collectReferencedAttributes,
  evaluateClueLogic,
  parseClueLogic,
  type ClueExprAst,
  type ClueValue,
  type CompiledWorld,
  type ProofSpec,
} from "@dc/core";
import type { Diagnostic } from "../diagnostics.js";

export { UNREVEALED_SENTINEL };
export const DEFAULT_MAX_EVALUATIONS = 20_000;

export interface AccusationTarget {
  unknown: string;
  line: number;
  revealedCluesBefore: string[];
  cantTellExpected?: boolean | undefined;
}

export interface SolverInput {
  file: string;
  world: CompiledWorld;
  accusations: AccusationTarget[];
  maxEvaluations?: number;
}

export interface SolverOutput {
  proofs: Record<string, ProofSpec>;
  diagnostics: Diagnostic[];
  evaluationsUsed: number;
}

export interface SolverPort {
  solve(input: SolverInput): SolverOutput;
}

interface ParsedClue {
  id: string;
  ast: ClueExprAst | null;
  truthful: boolean;
  reveals: string[];
  refs: Set<string>;
}

interface UnrevealedCell {
  key: string;
  collection: string;
  entity: string;
  attr: string;
  domain: ClueValue[];
}

function isTimeLiteralString(val: ClueValue): boolean {
  return typeof val === "string" && /^\d{1,2}:\d{2}$/.test(val);
}

function toNumericIfTimeOrNum(val: ClueValue): number | null {
  if (typeof val === "number") return val;
  if (isTimeLiteralString(val)) {
    const [hh, mm] = String(val).split(":");
    return Number(hh) * 60 + Number(mm);
  }
  return null;
}

function buildAttributeDomains(
  world: CompiledWorld,
  clueNumericLiterals: number[]
): Map<string, ClueValue[]> {
  const rawValues = new Map<string, Set<ClueValue>>();

  for (const [colName, rows] of Object.entries(world.collections)) {
    for (const attrs of Object.values(rows)) {
      for (const [attr, val] of Object.entries(attrs)) {
        const key = `${colName}.${attr}`;
        let set = rawValues.get(key);
        if (!set) {
          set = new Set<ClueValue>();
          rawValues.set(key, set);
        }
        set.add(val);
      }
    }
  }

  const out = new Map<string, ClueValue[]>();
  for (const [key, set] of rawValues.entries()) {
    const vals = [...set];
    if (vals.length > 0 && vals.every((v) => typeof v === "boolean")) {
      out.set(key, [true, false]);
      continue;
    }

    const nums = vals.map(toNumericIfTimeOrNum);
    if (vals.length > 0 && nums.every((n): n is number => n !== null)) {
      const sorted = [...new Set([...nums, ...clueNumericLiterals])].sort((a, b) => a - b);
      const pts: number[] = [];
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      if (first !== undefined && last !== undefined) {
        pts.push(first - 1);
        for (let i = 0; i < sorted.length; i++) {
          const cur = sorted[i]!;
          pts.push(cur);
          const nxt = sorted[i + 1];
          if (nxt !== undefined && nxt - cur > 1e-6) {
            pts.push((cur + nxt) / 2);
          }
        }
        pts.push(last + 1);
      } else {
        pts.push(0, 1);
      }
      out.set(key, pts);
      continue;
    }

    out.set(key, [...vals, UNREVEALED_SENTINEL]);
  }
  return out;
}

function collectCellsForClue(
  clue: ParsedClue,
  revealedSet: Set<string>,
  world: CompiledWorld,
  assignment: Record<string, string>,
  domains: Map<string, ClueValue[]>
): UnrevealedCell[] {
  if (!clue.ast) return [];
  const cells = new Map<string, UnrevealedCell>();

  function addCell(collection: string, entity: string, attr: string): void {
    const attrKey = `${collection}.${attr}`;
    if (revealedSet.has(attrKey)) return;
    const cellKey = `${collection}.${entity}.${attr}`;
    if (cells.has(cellKey)) return;
    const domain = domains.get(attrKey) ?? [UNREVEALED_SENTINEL];
    cells.set(cellKey, { key: cellKey, collection, entity, attr, domain });
  }

  function visitAst(ast: ClueExprAst, boundCollection?: string): void {
    switch (ast.kind) {
      case "implies":
      case "or":
      case "and":
        visitAst(ast.left, boundCollection);
        visitAst(ast.right, boundCollection);
        break;
      case "not":
        visitAst(ast.expr, boundCollection);
        break;
      case "cmp":
      case "order":
        visitTerm(ast.left, boundCollection);
        visitTerm(ast.right, boundCollection);
        break;
      case "in_list":
        visitTerm(ast.left, boundCollection);
        ast.items.forEach((it) => visitTerm(it, boundCollection));
        break;
      case "in_range":
        visitTerm(ast.left, boundCollection);
        break;
    }
  }

  function visitTerm(term: Extract<ClueExprAst, { kind: "cmp" }>["left"], boundCollection?: string): void {
    if (term.kind === "attr") {
      const unknownDef = world.unknowns[term.target];
      if (unknownDef) {
        const entity = assignment[term.target];
        if (entity) {
          addCell(unknownDef.one_of, entity, term.attr);
        }
        return;
      }
      for (const [colName, rows] of Object.entries(world.collections)) {
        if (Object.prototype.hasOwnProperty.call(rows, term.target)) {
          addCell(colName, term.target, term.attr);
        }
      }
    } else if (term.kind === "ident" && boundCollection) {
      if (clue.refs.has(`${boundCollection}.${term.name}`)) {
        const rows = world.collections[boundCollection];
        if (rows) {
          for (const entityId of Object.keys(rows)) {
            addCell(boundCollection, entityId, term.name);
          }
        }
      }
    } else if (term.kind === "count") {
      visitAst(term.where, term.collection);
    }
  }

  visitAst(clue.ast);
  return [...cells.values()];
}

function cloneCollections(
  collections: CompiledWorld["collections"]
): Record<string, Record<string, Record<string, ClueValue>>> {
  const copy: Record<string, Record<string, Record<string, ClueValue>>> = {};
  for (const [colName, rows] of Object.entries(collections)) {
    const rowCopy: Record<string, Record<string, ClueValue>> = {};
    for (const [entityId, attrs] of Object.entries(rows)) {
      rowCopy[entityId] = { ...attrs };
    }
    copy[colName] = rowCopy;
  }
  return copy;
}

function enumerateUnknownAssignments(world: CompiledWorld): Array<Record<string, string>> {
  const unknownEntries = Object.entries(world.unknowns).sort(([a], [b]) => a.localeCompare(b));
  let results: Array<Record<string, string>> = [{}];

  for (const [uName, uDef] of unknownEntries) {
    const candidates = Object.keys(world.collections[uDef.one_of] ?? {}).sort();
    const next: Array<Record<string, string>> = [];
    for (const partial of results) {
      for (const cand of candidates) {
        next.push({ ...partial, [uName]: cand });
      }
    }
    results = next;
  }

  return results;
}

export class BudgetExceededError extends Error {
  constructor(limit: number) {
    super(`Epistemic solver exceeded budget of ${limit} evaluations`);
    this.name = "BudgetExceededError";
  }
}

interface WorldEvaluator {
  diagnostics: Diagnostic[];
  parsedClues: Map<string, ParsedClue>;
  truthfulIds: string[];
  getEvaluationsUsed(): number;
  evaluateSoundness(): void;
  consistentTargetValues(clueIds: string[], targetUnknown: string): Set<string>;
  isSubsetSufficient(clueIds: string[], targetUnknown: string, expectedTruth: string): boolean;
}

function createWorldEvaluator(
  world: CompiledWorld,
  file: string,
  maxEvaluations: number
): WorldEvaluator {
  const diagnostics: Diagnostic[] = [];
  let evaluationsUsed = 0;

  function countEval(): void {
    evaluationsUsed++;
    if (evaluationsUsed > maxEvaluations) {
      throw new BudgetExceededError(maxEvaluations);
    }
  }

  const parsedClues = new Map<string, ParsedClue>();
  const clueNumericLiterals: number[] = [];
  for (const [id, clue] of Object.entries(world.clues)) {
    let ast: ClueExprAst | null = null;
    let refs = new Set<string>();
    if (clue.logic) {
      try {
        ast = parseClueLogic(clue.logic);
        refs = collectReferencedAttributes(ast, world.unknowns, world.collections);
        clueNumericLiterals.push(...collectClueNumericLiterals(ast));
      } catch (err) {
        diagnostics.push({
          code: "CC-01",
          severity: "error",
          file,
          line: 1,
          column: 1,
          message: `Clue '${id}' logic failed to parse: ${(err as Error).message}`,
        });
      }
    }
    parsedClues.set(id, {
      id,
      ast,
      truthful: clue.truthful !== false,
      reveals: clue.reveals ?? [],
      refs,
    });
  }

  const domains = buildAttributeDomains(world, clueNumericLiterals);
  const allAssignments = enumerateUnknownAssignments(world);
  const compMemo = new Map<string, boolean>();
  const truthfulIds = [...parsedClues.values()]
    .filter((c) => c.truthful)
    .map((c) => c.id)
    .sort();

  function evaluateSoundness(): void {
    for (const clue of parsedClues.values()) {
      if (!clue.ast) continue;
      countEval();
      const evalWorld = {
        collections: world.collections,
        unknowns: world.unknowns,
        assignment: world.truth,
        order: world.order,
      };
      const result = evaluateClueLogic(clue.ast, evalWorld);
      if (clue.truthful && !result) {
        diagnostics.push({
          code: "CC-06",
          severity: "error",
          file,
          line: 1,
          column: 1,
          message: `Truthful clue '${clue.id}' evaluates to false under world.truth.`,
        });
      } else if (!clue.truthful && result) {
        diagnostics.push({
          code: "CC-10",
          severity: "error",
          file,
          line: 1,
          column: 1,
          message: `Clue '${clue.id}' is marked untruthful (truthful: false) but evaluates to true under world.truth.`,
        });
      }
    }
  }

  function isAssignmentConsistent(
    clueSubset: ParsedClue[],
    revealedSet: Set<string>,
    assignment: Record<string, string>
  ): boolean {
    const logicClues = clueSubset.filter((c) => c.ast !== null);
    if (logicClues.length === 0) {
      countEval();
      return true;
    }

    const revealedClues: ParsedClue[] = [];
    const unrevealedItems: Array<{ clue: ParsedClue; cells: UnrevealedCell[] }> = [];

    for (const clue of logicClues) {
      const cells = collectCellsForClue(clue, revealedSet, world, assignment, domains);
      if (cells.length === 0) {
        revealedClues.push(clue);
      } else {
        unrevealedItems.push({ clue, cells });
      }
    }

    if (revealedClues.length > 0) {
      countEval();
      const evalWorld = {
        collections: world.collections,
        unknowns: world.unknowns,
        assignment,
        order: world.order,
      };
      for (const clue of revealedClues) {
        if (clue.ast && !evaluateClueLogic(clue.ast, evalWorld)) {
          return false;
        }
      }
    }

    if (unrevealedItems.length === 0) {
      return true;
    }

    const n = unrevealedItems.length;
    const visited = new Array<boolean>(n).fill(false);
    const cellToClues = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      for (const cell of unrevealedItems[i]!.cells) {
        let arr = cellToClues.get(cell.key);
        if (!arr) {
          arr = [];
          cellToClues.set(cell.key, arr);
        }
        arr.push(i);
      }
    }

    const workingCols = cloneCollections(world.collections);
    const assignmentKey = Object.entries(assignment)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join(",");

    for (let start = 0; start < n; start++) {
      if (visited[start]) continue;
      const queue = [start];
      visited[start] = true;
      const compIndices: number[] = [];
      const compCellsMap = new Map<string, UnrevealedCell>();

      while (queue.length > 0) {
        const curIdx = queue.shift()!;
        compIndices.push(curIdx);
        for (const cell of unrevealedItems[curIdx]!.cells) {
          compCellsMap.set(cell.key, cell);
          for (const neighbor of cellToClues.get(cell.key) ?? []) {
            if (!visited[neighbor]) {
              visited[neighbor] = true;
              queue.push(neighbor);
            }
          }
        }
      }

      const compClues = compIndices.map((idx) => unrevealedItems[idx]!.clue);
      const compCells = [...compCellsMap.values()];
      const compAttrSet = new Set<string>();
      for (const c of compClues) {
        for (const ref of c.refs) {
          if (revealedSet.has(ref)) compAttrSet.add(ref);
        }
      }
      const memoKey = `${assignmentKey}|${[...compAttrSet].sort().join(",")}|${compClues
        .map((c) => c.id)
        .sort()
        .join(",")}`;
      const cached = compMemo.get(memoKey);
      if (cached !== undefined) {
        if (!cached) return false;
        continue;
      }

      const solveComponent = (cellIdx: number): boolean => {
        if (cellIdx >= compCells.length) {
          countEval();
          const evalWorld = {
            collections: workingCols,
            unknowns: world.unknowns,
            assignment,
            order: world.order,
          };
          for (const clue of compClues) {
            if (clue.ast && !evaluateClueLogic(clue.ast, evalWorld)) {
              return false;
            }
          }
          return true;
        }

        const cell = compCells[cellIdx]!;
        const row = workingCols[cell.collection]?.[cell.entity];
        if (!row) return solveComponent(cellIdx + 1);
        const orig = row[cell.attr];
        for (const val of cell.domain) {
          row[cell.attr] = val;
          if (solveComponent(cellIdx + 1)) {
            return true;
          }
        }
        if (orig !== undefined) row[cell.attr] = orig;
        else delete row[cell.attr];
        return false;
      };

      const compOk = solveComponent(0);
      compMemo.set(memoKey, compOk);
      if (!compOk) {
        return false;
      }
    }

    return true;
  }

  function buildClueContext(clueIds: string[]): {
    clueObjs: ParsedClue[];
    revealedSet: Set<string>;
  } {
    const clueObjs = clueIds
      .map((id) => parsedClues.get(id))
      .filter((c): c is ParsedClue => Boolean(c && c.truthful));
    const revealedSet = new Set<string>(world.shown);
    for (const c of clueObjs) {
      for (const rev of c.reveals) revealedSet.add(rev);
    }
    return { clueObjs, revealedSet };
  }

  function consistentTargetValues(clueIds: string[], targetUnknown: string): Set<string> {
    const { clueObjs, revealedSet } = buildClueContext(clueIds);
    const validTargets = new Set<string>();
    for (const assignment of allAssignments) {
      const cand = assignment[targetUnknown];
      if (cand && validTargets.has(cand)) continue;
      if (isAssignmentConsistent(clueObjs, revealedSet, assignment)) {
        if (cand) validTargets.add(cand);
      }
    }
    return validTargets;
  }

  function isSubsetSufficient(
    clueIds: string[],
    targetUnknown: string,
    expectedTruth: string
  ): boolean {
    const { clueObjs, revealedSet } = buildClueContext(clueIds);
    let truthSupported = false;

    for (const assignment of allAssignments) {
      if (assignment[targetUnknown] !== expectedTruth) continue;
      if (isAssignmentConsistent(clueObjs, revealedSet, assignment)) {
        truthSupported = true;
        break;
      }
    }
    if (!truthSupported) return false;

    const rejectedWrong = new Set<string>();
    for (const assignment of allAssignments) {
      const cand = assignment[targetUnknown];
      if (!cand || cand === expectedTruth || rejectedWrong.has(cand)) continue;
      if (isAssignmentConsistent(clueObjs, revealedSet, assignment)) {
        return false;
      }
      rejectedWrong.add(cand);
    }
    return true;
  }

  return {
    diagnostics,
    parsedClues,
    truthfulIds,
    getEvaluationsUsed: () => evaluationsUsed,
    evaluateSoundness,
    consistentTargetValues,
    isSubsetSufficient,
  };
}

/**
 * Evaluates which values for `unknownId` remain consistent under the given revealed clues (CC-09).
 */
export function findConsistentCandidates(
  world: CompiledWorld,
  revealedClues: readonly string[],
  unknownId: string,
  maxEvaluations = DEFAULT_MAX_EVALUATIONS
): Set<string> {
  const evaluator = createWorldEvaluator(world, "<cfg>", maxEvaluations);
  return evaluator.consistentTargetValues([...revealedClues], unknownId);
}

export class EpistemicBacktrackingSolver implements SolverPort {
  solve(input: SolverInput): SolverOutput {
    const { file, world, accusations } = input;
    const maxEvaluations = input.maxEvaluations ?? DEFAULT_MAX_EVALUATIONS;
    const proofs: Record<string, ProofSpec> = {};
    const evaluator = createWorldEvaluator(world, file, maxEvaluations);
    const { diagnostics, parsedClues, truthfulIds, consistentTargetValues, isSubsetSufficient } =
      evaluator;

    // Step 1: Soundness check under full world truth (CC-06, CC-10)
    try {
      evaluator.evaluateSoundness();
    } catch (err) {
      if (err instanceof BudgetExceededError) {
        diagnostics.push({
          code: "CC-06",
          severity: "error",
          file,
          line: 1,
          column: 1,
          message: err.message,
        });
        return { proofs, diagnostics, evaluationsUsed: evaluator.getEvaluationsUsed() };
      }
      throw err;
    }

    if (diagnostics.length > 0) {
      return { proofs, diagnostics, evaluationsUsed: evaluator.getEvaluationsUsed() };
    }

    try {
      // Step 2: Check uniqueness (or >=1 when cantTellExpected) on every accusation (CC-06, CC-09)
      for (const acc of accusations) {
        const truthVal = world.truth[acc.unknown];
        if (!truthVal) {
          diagnostics.push({
            code: "CC-06",
            severity: "error",
            file,
            line: acc.line,
            column: 1,
            message: `Accusation target '${acc.unknown}' has no entry in world.truth.`,
          });
          continue;
        }
        const surviving = consistentTargetValues(acc.revealedCluesBefore, acc.unknown);
        if (surviving.size === 0 || !surviving.has(truthVal)) {
          diagnostics.push({
            code: "CC-06",
            severity: "error",
            file,
            line: acc.line,
            column: 1,
            message: `Truth '${truthVal}' is inconsistent with clues revealed before accusation '${acc.unknown}'.`,
          });
        } else if (!acc.cantTellExpected && surviving.size > 1) {
          diagnostics.push({
            code: "CC-06",
            severity: "error",
            file,
            line: acc.line,
            column: 1,
            message: `Accusation '${acc.unknown}' is ambiguous under clues revealed before it (${acc.revealedCluesBefore.join(", ") || "none"}); surviving candidates: [${[...surviving].sort().join(", ")}].`,
            suggestion: "Ensure all required clues (including attribute-revealing clues) are granted before the accusation.",
          });
        }
      }

      // Step 3: Minimal proof-set enumeration via BFS over revealed truthful clues (CC-07)
      const uniqueTargets = [...new Set(accusations.map((a) => a.unknown))].sort();
      for (const targetUnknown of uniqueTargets) {
        const truthVal = world.truth[targetUnknown];
        if (!truthVal) continue;
        const expectedTruth: string = truthVal;

        const targetAccs = accusations.filter((a) => a.unknown === targetUnknown);
        const provingAccs = targetAccs.filter((a) => !a.cantTellExpected);
        if (provingAccs.length === 0) {
          proofs[targetUnknown] = { answer: expectedTruth, sets: [] };
          continue;
        }
        const allowedSet = new Set<string>();
        for (const a of provingAccs) {
          for (const cid of a.revealedCluesBefore) {
            allowedSet.add(cid);
          }
        }
        const candidateClues = truthfulIds.filter((id) => allowedSet.has(id));

        const proofSets: string[][] = [];

        function isSupersetOfFound(subset: Set<string>): boolean {
          return proofSets.some((p) => p.every((id) => subset.has(id)));
        }

        const currentSet = new Set<string>();

        function hasIrrelevantRevealClue(subsetIds: string[]): boolean {
          const usedRefs = new Set<string>();
          for (const cid of subsetIds) {
            const c = parsedClues.get(cid);
            if (c?.ast) {
              for (const r of c.refs) usedRefs.add(r);
            }
          }
          for (const cid of subsetIds) {
            const c = parsedClues.get(cid);
            if (c && !c.ast) {
              const touchesAny = c.reveals.some((rev) => usedRefs.has(rev));
              if (!touchesAny) return true;
            }
          }
          return false;
        }

        function searchCardinality(size: number, startIdx: number, current: string[]): void {
          if (current.length === size) {
            if (hasIrrelevantRevealClue(current)) return;
            if (isSubsetSufficient(current, targetUnknown, expectedTruth)) {
              proofSets.push([...current].sort());
            }
            return;
          }
          for (let i = startIdx; i <= candidateClues.length - (size - current.length); i++) {
            const nextId = candidateClues[i];
            if (!nextId) continue;
            current.push(nextId);
            currentSet.add(nextId);
            // Prefix pruning: skip immediately if current prefix already contains a smaller proof set
            if (!isSupersetOfFound(currentSet)) {
              searchCardinality(size, i + 1, current);
            }
            currentSet.delete(nextId);
            current.pop();
          }
        }

        for (let m = 1; m <= candidateClues.length; m++) {
          searchCardinality(m, 0, []);
        }

        proofSets.sort((a, b) => a.join(",").localeCompare(b.join(",")));
        proofs[targetUnknown] = {
          answer: expectedTruth,
          sets: proofSets,
        };
      }
    } catch (err) {
      if (err instanceof BudgetExceededError) {
        diagnostics.push({
          code: "CC-06",
          severity: "error",
          file,
          line: 1,
          column: 1,
          message: err.message,
          suggestion: "Reduce unrevealed attribute branching or supply a SAT/CSP SolverPort implementation.",
        });
      } else {
        throw err;
      }
    }

    return { proofs, diagnostics, evaluationsUsed: evaluator.getEvaluationsUsed() };
  }
}
