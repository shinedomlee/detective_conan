export type DiagnosticSeverity = "error" | "warning";

export interface Diagnostic {
  code: string;
  severity: DiagnosticSeverity;
  file: string;
  line: number;
  column: number;
  message: string;
  suggestion?: string | undefined;
}

export function formatDiagnostic(d: Diagnostic): string {
  const loc = `${d.file}:${d.line}:${d.column}`;
  const base = `[${d.severity.toUpperCase()} ${d.code}] ${loc} - ${d.message}`;
  return d.suggestion ? `${base} (Fix: ${d.suggestion})` : base;
}
