import {
  CaseProgramV1Schema,
  noopLogger,
  type CaseProgramV1,
  type LoggerPort,
} from "@dc/core";
import type { Diagnostic } from "./diagnostics.js";
import { buildCompiledWorld, canonicalStringify, emitCaseProgram } from "./emit/emitter.js";
import { parseCasefile } from "./parser/casefileParser.js";
import { analyzeCaseCfg, collectAccuseClueSets } from "./passes/cfgAnalyzer.js";
import { linkCasefile, type Registries } from "./passes/linker.js";
import { lintReadability } from "./passes/readabilityLint.js";
import { EpistemicBacktrackingSolver, type SolverPort } from "./solver/epistemicSolver.js";

export interface CompileInput {
  source: string;
  file: string;
  registries: Registries;
  solver?: SolverPort;
  logger?: LoggerPort;
}

export interface CompileResult {
  ok: boolean;
  program: CaseProgramV1 | null;
  json: string | null;
  diagnostics: Diagnostic[];
}

/**
 * Pure end-to-end compilation pipeline (Parse -> Link -> Epistemic Solve -> Emit).
 */
export function compileCasefile(input: CompileInput): CompileResult {
  const logger = input.logger ?? noopLogger;
  const solver = input.solver ?? new EpistemicBacktrackingSolver();
  const diagnostics: Diagnostic[] = [];

  // Pass 0: Parse
  const parsed = parseCasefile(input.source, input.file);
  diagnostics.push(...parsed.diagnostics);
  if (parsed.diagnostics.some((d) => d.severity === "error")) {
    logger.warn("compiler", `Parse failed for ${input.file}`, { errors: diagnostics.length });
    return { ok: false, program: null, json: null, diagnostics };
  }

  // Pass 1 & 2: Collect symbols, link registries, validate schemas & traps
  const linkedRes = linkCasefile(parsed.ast, input.registries);
  diagnostics.push(...linkedRes.diagnostics);
  if (!linkedRes.linked || linkedRes.diagnostics.some((d) => d.severity === "error")) {
    logger.warn("compiler", `Link failed for ${input.file}`, { errors: diagnostics.length });
    return { ok: false, program: null, json: null, diagnostics };
  }

  // Pass 3: Epistemic solver & minimal proof-set enumeration (using CFG may-revealed clues)
  const noopTextKey = () => "s.solver.temp";
  const compiledWorld = buildCompiledWorld(linkedRes.linked, noopTextKey);
  let proofs: CaseProgramV1["proofs"] = {};

  if (compiledWorld && linkedRes.linked.accusations.length > 0) {
    const draftProgram = emitCaseProgram(linkedRes.linked, {}, input.registries);
    const { mayByAccuseId } = collectAccuseClueSets(draftProgram);
    const cfgAccusations = linkedRes.linked.accusations.map((acc) => ({
      ...acc,
      revealedCluesBefore: mayByAccuseId.get(acc.id) ?? acc.revealedCluesBefore,
    }));
    const solveOut = solver.solve({
      file: input.file,
      world: compiledWorld,
      accusations: cfgAccusations,
    });
    diagnostics.push(...solveOut.diagnostics);
    if (solveOut.diagnostics.some((d) => d.severity === "error")) {
      logger.warn("compiler", `Epistemic solver rejected ${input.file}`, {
        evaluations: solveOut.evaluationsUsed,
      });
      return { ok: false, program: null, json: null, diagnostics };
    }
    proofs = solveOut.proofs;
    logger.info("compiler", `Epistemic solver succeeded for ${input.file}`, {
      evaluations: solveOut.evaluationsUsed,
      proofTargets: Object.keys(proofs),
    });
  }

  // Pass 5: Deterministic emit + schema self-check
  const program = emitCaseProgram(linkedRes.linked, proofs, input.registries);
  const schemaCheck = CaseProgramV1Schema.safeParse(program);
  if (!schemaCheck.success) {
    for (const issue of schemaCheck.error.issues) {
      diagnostics.push({
        code: "CC-17",
        severity: "error",
        file: input.file,
        line: 1,
        column: 1,
        message: `Internal CaseProgram schema mismatch at '${issue.path.join(".")}': ${issue.message}`,
      });
    }
    logger.error("compiler", `Emitted CaseProgram failed schema validation for ${input.file}`);
    return { ok: false, program: null, json: null, diagnostics };
  }

  const cfgDiagnostics = analyzeCaseCfg(schemaCheck.data, input.file);
  diagnostics.push(...cfgDiagnostics);

  const lintDiagnostics = lintReadability(schemaCheck.data, input.file);
  diagnostics.push(...lintDiagnostics);

  if (diagnostics.some((d) => d.severity === "error")) {
    logger.warn("compiler", `Post-emit CFG/fair-play check failed for ${input.file}`, {
      errors: diagnostics.filter((d) => d.severity === "error").length,
    });
    return { ok: false, program: null, json: null, diagnostics };
  }

  const json = canonicalStringify(schemaCheck.data);
  logger.info("compiler", `Compiled ${input.file} cleanly`, {
    instructions: schemaCheck.data.program.length,
    strings: Object.keys(schemaCheck.data.strings).length,
  });

  return {
    ok: true,
    program: schemaCheck.data,
    json,
    diagnostics,
  };
}
