import type { CaseProgramV1 } from "@dc/core";
import { formatDiagnostic, type Diagnostic } from "../diagnostics.js";

/**
 * Generates a plain-language Markdown solver & structure report (`CC-14`).
 */
export function formatSolverReport(
  program: CaseProgramV1,
  diagnostics: readonly Diagnostic[] = []
): string {
  const title = program.strings[program.header.titleKey] ?? program.header.id;
  const lines: string[] = [
    `# Solver Report: ${title} (${program.header.id})`,
    "",
    `- **Rank:** ${program.header.rank} | **Casebook:** ${program.header.casebook} (#${program.header.order}) | **Setting:** ${program.header.setting}`,
    `- **Units:** ${program.header.units.join(", ")} | **Assesses:** ${program.header.assesses.join(", ")}`,
    `- **Components:** ${Object.entries(program.requires.components).map(([k, v]) => `${k}@${v}`).join(", ") || "none"}`,
    `- **Program Size:** ${program.program.length} instructions, ${Object.keys(program.strings).length} strings`,
    "",
    "## Unknowns, Truth & Minimal Proof Sets",
  ];

  const proofEntries = Object.entries(program.proofs).sort(([a], [b]) => a.localeCompare(b));
  if (proofEntries.length === 0) {
    lines.push("- No proof targets compiled.");
  } else {
    for (const [unknownId, spec] of proofEntries) {
      const setsStr =
        spec.sets.length > 0
          ? spec.sets.map((s) => `{${s.join(" + ")}}`).join(" OR ")
          : "(none — check CC-06)";
      lines.push(`- **${unknownId}** -> Truth: \`${spec.answer}\` | Minimal Proof Sets: ${setsStr}`);
    }
  }

  const checkpoints = program.program
    .map((instr, pc) => ({ instr, pc }))
    .filter(
      (x) =>
        x.instr.op === "checkpoint" ||
        (x.instr.op === "accuse" && x.instr.allowCantTell)
    );
  lines.push("", "## Checkpoints & Ambiguity Gates");
  if (checkpoints.length === 0) {
    lines.push("- None");
  } else {
    for (const { instr, pc } of checkpoints) {
      const line = program.sourceMap[String(pc)]?.line ?? 1;
      if (instr.op === "checkpoint") {
        lines.push(`- PC ${pc} (line ${line}): \`@checkpoint ${instr.kind}\`${instr.unknownId ? ` (${instr.unknownId})` : ""}`);
      } else if (instr.op === "accuse") {
        lines.push(`- PC ${pc} (line ${line}): \`accuse ${instr.unknown}\` (allowCantTell: true)`);
      }
    }
  }

  const warns = diagnostics.filter((d) => d.severity === "warning");
  const errs = diagnostics.filter((d) => d.severity === "error");
  lines.push("", `## Diagnostics (${errs.length} errors, ${warns.length} warnings)`);
  if (diagnostics.length === 0) {
    lines.push("- Clean compile (0 diagnostics).");
  } else {
    for (const d of diagnostics) {
      lines.push(`- ${formatDiagnostic(d)}`);
    }
  }

  return lines.join("\n") + "\n";
}
