export type VmValue = string | number | boolean | readonly string[];

export type VmTermAst =
  | { kind: "literal"; value: string | number | boolean }
  | { kind: "path"; segments: string[] };

export type VmConditionAst =
  | { kind: "or"; left: VmConditionAst; right: VmConditionAst }
  | { kind: "and"; left: VmConditionAst; right: VmConditionAst }
  | { kind: "not"; expr: VmConditionAst }
  | { kind: "cmp"; op: "==" | "!=" | "<" | "<=" | ">" | ">="; left: VmTermAst; right: VmTermAst }
  | { kind: "in"; left: VmTermAst; right: VmTermAst }
  | { kind: "truthy"; term: VmTermAst };

export class VmConditionError extends Error {
  constructor(
    message: string,
    public readonly pos: number
  ) {
    super(`${message} (at offset ${pos})`);
    this.name = "VmConditionError";
  }
}

interface Token {
  type: "ident" | "string" | "number" | "op" | "punct" | "eof";
  value: string;
  pos: number;
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i] ?? "";
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === "'" || ch === '"') {
      const quote = ch;
      const start = i;
      i++;
      let buf = "";
      let closed = false;
      while (i < input.length) {
        const cur = input[i] ?? "";
        if (cur === "\\" && i + 1 < input.length) {
          buf += input[i + 1] ?? "";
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
      if (!closed) throw new VmConditionError("Unterminated string", start);
      tokens.push({ type: "string", value: buf, pos: start });
      continue;
    }

    if (
      input.startsWith("==", i) ||
      input.startsWith("!=", i) ||
      input.startsWith("<=", i) ||
      input.startsWith(">=", i)
    ) {
      tokens.push({ type: "op", value: input.slice(i, i + 2), pos: i });
      i += 2;
      continue;
    }

    if (ch === "<" || ch === ">") {
      tokens.push({ type: "op", value: ch, pos: i });
      i++;
      continue;
    }

    if ("().".includes(ch)) {
      tokens.push({ type: "punct", value: ch, pos: i });
      i++;
      continue;
    }

    if (/\d/.test(ch)) {
      const start = i;
      const match = /^\d+(?:\.\d+)?/.exec(input.slice(i));
      const raw = match?.[0] ?? ch;
      tokens.push({ type: "number", value: raw, pos: start });
      i += raw.length;
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      const match = /^[A-Za-z_][A-Za-z0-9_-]*/.exec(input.slice(i));
      const word = match?.[0] ?? ch;
      tokens.push({ type: "ident", value: word, pos: start });
      i += word.length;
      continue;
    }

    throw new VmConditionError(`Disallowed token '${ch}'`, i);
  }

  tokens.push({ type: "eof", value: "", pos: input.length });
  return tokens;
}

class VmConditionParser {
  private idx = 0;

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.idx] ?? { type: "eof", value: "", pos: 0 };
  }

  private consume(): Token {
    const tok = this.peek();
    this.idx++;
    return tok;
  }

  parse(): VmConditionAst {
    const expr = this.parseOr();
    const tail = this.peek();
    if (tail.type !== "eof") {
      throw new VmConditionError(`Unexpected token '${tail.value}'`, tail.pos);
    }
    return expr;
  }

  private parseOr(): VmConditionAst {
    let left = this.parseAnd();
    while (this.peek().type === "ident" && this.peek().value === "or") {
      this.consume();
      left = { kind: "or", left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): VmConditionAst {
    let left = this.parseNot();
    while (this.peek().type === "ident" && this.peek().value === "and") {
      this.consume();
      left = { kind: "and", left, right: this.parseNot() };
    }
    return left;
  }

  private parseNot(): VmConditionAst {
    if (this.peek().type === "ident" && this.peek().value === "not") {
      this.consume();
      return { kind: "not", expr: this.parseNot() };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): VmConditionAst {
    if (this.peek().type === "punct" && this.peek().value === "(") {
      this.consume();
      const inner = this.parseOr();
      const close = this.peek();
      if (close.type !== "punct" || close.value !== ")") {
        throw new VmConditionError("Expected ')'", close.pos);
      }
      this.consume();
      return inner;
    }

    const left = this.parseTerm();
    const next = this.peek();
    if (next.type === "op") {
      const op = this.consume().value as "==" | "!=" | "<" | "<=" | ">" | ">=";
      return { kind: "cmp", op, left, right: this.parseTerm() };
    }
    if (next.type === "ident" && next.value === "in") {
      this.consume();
      return { kind: "in", left, right: this.parseTerm() };
    }
    return { kind: "truthy", term: left };
  }

  private parseTerm(): VmTermAst {
    const tok = this.peek();
    if (tok.type === "string") {
      this.consume();
      return { kind: "literal", value: tok.value };
    }
    if (tok.type === "number") {
      this.consume();
      return { kind: "literal", value: Number(tok.value) };
    }
    if (tok.type === "ident" && (tok.value === "true" || tok.value === "false")) {
      this.consume();
      return { kind: "literal", value: tok.value === "true" };
    }
    if (tok.type === "ident") {
      const segments = [this.consume().value];
      while (this.peek().type === "punct" && this.peek().value === ".") {
        this.consume();
        const seg = this.peek();
        if (seg.type !== "ident") {
          throw new VmConditionError("Expected property name after '.'", seg.pos);
        }
        segments.push(this.consume().value);
      }
      return { kind: "path", segments };
    }
    throw new VmConditionError(`Unexpected token '${tok.value || tok.type}'`, tok.pos);
  }
}

export function parseVmCondition(input: string): VmConditionAst {
  return new VmConditionParser(tokenize(input)).parse();
}

export interface VmConditionContext {
  vars: Record<string, string | number | boolean>;
  last?: {
    status: string;
    traps: readonly string[];
    attempts: number;
    hintsUsed: number;
  } | null;
}

function resolveVmTerm(term: VmTermAst, ctx: VmConditionContext): VmValue | undefined {
  if (term.kind === "literal") return term.value;
  const [head, ...rest] = term.segments;
  if (!head) return undefined;
  if (head === "last") {
    if (!ctx.last) return undefined;
    if (rest.length === 0) return undefined;
    const key = rest[0];
    if (key === "status") return ctx.last.status;
    if (key === "traps") return ctx.last.traps;
    if (key === "attempts") return ctx.last.attempts;
    if (key === "hintsUsed") return ctx.last.hintsUsed;
    return undefined;
  }
  if (rest.length === 0) {
    return ctx.vars[head];
  }
  return undefined;
}

export function evaluateVmCondition(ast: VmConditionAst, ctx: VmConditionContext): boolean {
  switch (ast.kind) {
    case "or":
      return evaluateVmCondition(ast.left, ctx) || evaluateVmCondition(ast.right, ctx);
    case "and":
      return evaluateVmCondition(ast.left, ctx) && evaluateVmCondition(ast.right, ctx);
    case "not":
      return !evaluateVmCondition(ast.expr, ctx);
    case "truthy":
      return Boolean(resolveVmTerm(ast.term, ctx));
    case "in": {
      const needle = resolveVmTerm(ast.left, ctx);
      const haystack = resolveVmTerm(ast.right, ctx);
      if (typeof needle === "string" && Array.isArray(haystack)) {
        return haystack.includes(needle);
      }
      return false;
    }
    case "cmp": {
      const l = resolveVmTerm(ast.left, ctx);
      const r = resolveVmTerm(ast.right, ctx);
      if (l === undefined || r === undefined) return false;
      switch (ast.op) {
        case "==":
          return l === r;
        case "!=":
          return l !== r;
        case "<":
          return typeof l === "number" && typeof r === "number" ? l < r : false;
        case "<=":
          return typeof l === "number" && typeof r === "number" ? l <= r : false;
        case ">":
          return typeof l === "number" && typeof r === "number" ? l > r : false;
        case ">=":
          return typeof l === "number" && typeof r === "number" ? l >= r : false;
      }
    }
  }
}

/**
 * Evaluates a VM `@set` expression safely (literal or dotted path) without `eval`.
 */
export function evaluateVmValue(
  expr: string,
  ctx: VmConditionContext
): string | number | boolean | undefined {
  const tokens = tokenize(expr);
  let pos = 0;
  const peek = (): Token => tokens[pos] ?? { type: "eof", value: "", pos: expr.length };
  const consume = (): Token => {
    const t = peek();
    pos++;
    return t;
  };

  const first = peek();
  if (first.type === "eof") {
    throw new VmConditionError("Empty value expression", 0);
  }
  if (first.type === "punct" && first.value === "(") {
    return evaluateVmCondition(parseVmCondition(expr), ctx);
  }

  let term: VmTermAst;
  if (first.type === "string") {
    consume();
    term = { kind: "literal", value: first.value };
  } else if (first.type === "number") {
    consume();
    term = { kind: "literal", value: Number(first.value) };
  } else if (first.type === "ident" && (first.value === "true" || first.value === "false")) {
    consume();
    term = { kind: "literal", value: first.value === "true" };
  } else if (first.type === "ident") {
    const segments = [consume().value];
    while (peek().type === "punct" && peek().value === ".") {
      consume();
      const seg = peek();
      if (seg.type !== "ident") {
        throw new VmConditionError("Expected property name after '.'", seg.pos);
      }
      segments.push(consume().value);
    }
    term = { kind: "path", segments };
  } else {
    throw new VmConditionError(`Unexpected token '${first.value || first.type}'`, first.pos);
  }

  const tail = peek();
  if (tail.type !== "eof") {
    // Fall back to boolean condition evaluation for boolean expressions in `@set`
    return evaluateVmCondition(parseVmCondition(expr), ctx);
  }

  const resolved = resolveVmTerm(term, ctx);
  return Array.isArray(resolved) ? undefined : (resolved as string | number | boolean | undefined);
}
