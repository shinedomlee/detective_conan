export const UNREVEALED_SENTINEL = "__UNREVEALED_OTHER__";

export type ClueValue = string | number | boolean;

export type ClueTermAst =
  | { kind: "literal"; value: ClueValue; isTime?: boolean }
  | { kind: "ident"; name: string }
  | { kind: "attr"; target: string; attr: string }
  | { kind: "count"; collection: string; where: ClueExprAst };

export type ClueExprAst =
  | { kind: "implies"; left: ClueExprAst; right: ClueExprAst }
  | { kind: "or"; left: ClueExprAst; right: ClueExprAst }
  | { kind: "and"; left: ClueExprAst; right: ClueExprAst }
  | { kind: "not"; expr: ClueExprAst }
  | { kind: "cmp"; op: "=" | "!=" | "<" | "<=" | ">" | ">="; left: ClueTermAst; right: ClueTermAst }
  | { kind: "in_list"; left: ClueTermAst; items: ClueTermAst[] }
  | { kind: "in_range"; left: ClueTermAst; start: number; end: number }
  | { kind: "order"; op: "before" | "after"; left: ClueTermAst; right: ClueTermAst };

export class ClueLogicError extends Error {
  constructor(
    message: string,
    public readonly pos: number
  ) {
    super(`${message} (at offset ${pos})`);
    this.name = "ClueLogicError";
  }
}

interface Token {
  type: "ident" | "string" | "number" | "time" | "op" | "punct" | "eof";
  value: string;
  pos: number;
}

const KEYWORDS = new Set(["implies", "or", "and", "not", "in", "before", "after", "count", "where", "true", "false"]);

function parseTimeMinutes(raw: string): number {
  const parts = raw.split(":");
  const hh = Number(parts[0]);
  const mm = Number(parts[1]);
  return hh * 60 + mm;
}

export function tokenizeClueLogic(input: string): Token[] {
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
      if (!closed) {
        throw new ClueLogicError("Unterminated string literal", start);
      }
      tokens.push({ type: "string", value: buf, pos: start });
      continue;
    }

    if (input.startsWith("..", i)) {
      tokens.push({ type: "punct", value: "..", pos: i });
      i += 2;
      continue;
    }

    if (input.startsWith("!=", i) || input.startsWith("<=", i) || input.startsWith(">=", i)) {
      tokens.push({ type: "op", value: input.slice(i, i + 2), pos: i });
      i += 2;
      continue;
    }

    if (ch === "=" || ch === "<" || ch === ">") {
      tokens.push({ type: "op", value: ch, pos: i });
      i++;
      continue;
    }

    if ("()[],.".includes(ch)) {
      tokens.push({ type: "punct", value: ch, pos: i });
      i++;
      continue;
    }

    if (/\d/.test(ch)) {
      const start = i;
      const timeMatch = /^\d{1,2}:\d{2}/.exec(input.slice(i));
      if (timeMatch) {
        const rawTime = timeMatch[0];
        const [hStr, mStr] = rawTime.split(":");
        const hh = Number(hStr);
        const mm = Number(mStr);
        if (hh > 23 || mm > 59) {
          throw new ClueLogicError(`Invalid time literal '${rawTime}'`, start);
        }
        tokens.push({ type: "time", value: rawTime, pos: start });
        i += rawTime.length;
        continue;
      }
      const numMatch = /^\d+(?:\.\d+)?/.exec(input.slice(i));
      if (numMatch) {
        tokens.push({ type: "number", value: numMatch[0], pos: start });
        i += numMatch[0].length;
        continue;
      }
    }

    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      const identMatch = /^[A-Za-z_][A-Za-z0-9_-]*/.exec(input.slice(i));
      const word = identMatch?.[0] ?? ch;
      tokens.push({ type: "ident", value: word, pos: start });
      i += word.length;
      continue;
    }

    throw new ClueLogicError(`Unexpected character '${ch}'`, i);
  }

  tokens.push({ type: "eof", value: "", pos: input.length });
  return tokens;
}

class ClueLogicParser {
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

  private expect(type: Token["type"], value?: string): Token {
    const tok = this.peek();
    if (tok.type !== type || (value !== undefined && tok.value !== value)) {
      const expected = value !== undefined ? `'${value}'` : type;
      throw new ClueLogicError(`Expected ${expected}, got '${tok.value || tok.type}'`, tok.pos);
    }
    this.idx++;
    return tok;
  }

  parse(): ClueExprAst {
    const expr = this.parseImplies();
    const tail = this.peek();
    if (tail.type !== "eof") {
      throw new ClueLogicError(`Unexpected token '${tail.value}'`, tail.pos);
    }
    return expr;
  }

  private parseImplies(): ClueExprAst {
    const left = this.parseOr();
    if (this.peek().type === "ident" && this.peek().value === "implies") {
      this.consume();
      const right = this.parseImplies();
      return { kind: "implies", left, right };
    }
    return left;
  }

  private parseOr(): ClueExprAst {
    let left = this.parseAnd();
    while (this.peek().type === "ident" && this.peek().value === "or") {
      this.consume();
      const right = this.parseAnd();
      left = { kind: "or", left, right };
    }
    return left;
  }

  private parseAnd(): ClueExprAst {
    let left = this.parseNot();
    while (this.peek().type === "ident" && this.peek().value === "and") {
      this.consume();
      const right = this.parseNot();
      left = { kind: "and", left, right };
    }
    return left;
  }

  private parseNot(): ClueExprAst {
    if (this.peek().type === "ident" && this.peek().value === "not") {
      this.consume();
      return { kind: "not", expr: this.parseNot() };
    }
    return this.parseAtom();
  }

  private parseAtom(): ClueExprAst {
    if (this.peek().type === "punct" && this.peek().value === "(") {
      this.consume();
      const inner = this.parseImplies();
      this.expect("punct", ")");
      return inner;
    }

    const left = this.parseTerm();
    const next = this.peek();

    if (next.type === "op") {
      const op = this.consume().value as "=" | "!=" | "<" | "<=" | ">" | ">=";
      const right = this.parseTerm();
      return { kind: "cmp", op, left, right };
    }

    if (next.type === "ident" && next.value === "in") {
      this.consume();
      if (this.peek().type === "punct" && this.peek().value === "[") {
        this.consume();
        const items: ClueTermAst[] = [];
        if (!(this.peek().type === "punct" && this.peek().value === "]")) {
          items.push(this.parseTerm());
          while (this.peek().type === "punct" && this.peek().value === ",") {
            this.consume();
            items.push(this.parseTerm());
          }
        }
        this.expect("punct", "]");
        return { kind: "in_list", left, items };
      }

      const startTok = this.expect("time");
      this.expect("punct", "..");
      const endTok = this.expect("time");
      return {
        kind: "in_range",
        left,
        start: parseTimeMinutes(startTok.value),
        end: parseTimeMinutes(endTok.value),
      };
    }

    if (next.type === "ident" && (next.value === "before" || next.value === "after")) {
      const op = this.consume().value as "before" | "after";
      const right = this.parseTerm();
      return { kind: "order", op, left, right };
    }

    throw new ClueLogicError(`Expected comparison, 'in', 'before', or 'after', got '${next.value || next.type}'`, next.pos);
  }

  private parseTerm(): ClueTermAst {
    const tok = this.peek();
    if (tok.type === "string") {
      this.consume();
      return { kind: "literal", value: tok.value };
    }
    if (tok.type === "number") {
      this.consume();
      return { kind: "literal", value: Number(tok.value) };
    }
    if (tok.type === "time") {
      this.consume();
      return { kind: "literal", value: parseTimeMinutes(tok.value), isTime: true };
    }
    if (tok.type === "ident" && (tok.value === "true" || tok.value === "false")) {
      this.consume();
      return { kind: "literal", value: tok.value === "true" };
    }
    if (tok.type === "ident" && tok.value === "count") {
      this.consume();
      this.expect("punct", "(");
      const col = this.expect("ident");
      this.expect("ident", "where");
      const where = this.parseImplies();
      this.expect("punct", ")");
      return { kind: "count", collection: col.value, where };
    }
    if (tok.type === "ident") {
      if (KEYWORDS.has(tok.value)) {
        throw new ClueLogicError(`Unexpected keyword '${tok.value}' in term`, tok.pos);
      }
      this.consume();
      if (this.peek().type === "punct" && this.peek().value === ".") {
        this.consume();
        const attr = this.expect("ident");
        return { kind: "attr", target: tok.value, attr: attr.value };
      }
      return { kind: "ident", name: tok.value };
    }

    throw new ClueLogicError(`Unexpected token '${tok.value || tok.type}' in term`, tok.pos);
  }
}

export function parseClueLogic(input: string): ClueExprAst {
  const tokens = tokenizeClueLogic(input);
  return new ClueLogicParser(tokens).parse();
}

export interface ClueEvaluationWorld {
  collections: Record<string, Record<string, Record<string, ClueValue>>>;
  unknowns: Record<string, { one_of: string }>;
  assignment: Record<string, string>;
  order?: string[] | undefined;
}

/**
 * Shared recursive AST walker to keep reference extraction, symbol validation,
 * and literal collection DRY.
 */
function walkClueAst(
  ast: ClueExprAst,
  onTerm: (term: ClueTermAst, boundCollection?: string) => void,
  onExpr?: (expr: ClueExprAst, boundCollection?: string) => void,
  boundCollection?: string
): void {
  onExpr?.(ast, boundCollection);
  switch (ast.kind) {
    case "implies":
    case "or":
    case "and":
      walkClueAst(ast.left, onTerm, onExpr, boundCollection);
      walkClueAst(ast.right, onTerm, onExpr, boundCollection);
      break;
    case "not":
      walkClueAst(ast.expr, onTerm, onExpr, boundCollection);
      break;
    case "cmp":
    case "order":
      onTerm(ast.left, boundCollection);
      onTerm(ast.right, boundCollection);
      if (ast.left.kind === "count") {
        walkClueAst(ast.left.where, onTerm, onExpr, ast.left.collection);
      }
      if (ast.right.kind === "count") {
        walkClueAst(ast.right.where, onTerm, onExpr, ast.right.collection);
      }
      break;
    case "in_list":
      onTerm(ast.left, boundCollection);
      if (ast.left.kind === "count") {
        walkClueAst(ast.left.where, onTerm, onExpr, ast.left.collection);
      }
      for (const it of ast.items) {
        onTerm(it, boundCollection);
        if (it.kind === "count") {
          walkClueAst(it.where, onTerm, onExpr, it.collection);
        }
      }
      break;
    case "in_range":
      onTerm(ast.left, boundCollection);
      if (ast.left.kind === "count") {
        walkClueAst(ast.left.where, onTerm, onExpr, ast.left.collection);
      }
      break;
  }
}

/**
 * Extracts all (collection, attr) pairs touched when evaluating a Clue Logic AST.
 */
export function collectReferencedAttributes(
  ast: ClueExprAst,
  unknowns: Record<string, { one_of: string }>,
  collections: Record<string, Record<string, Record<string, ClueValue>>>
): Set<string> {
  const refs = new Set<string>();

  walkClueAst(ast, (term, boundCollection) => {
    if (term.kind === "attr") {
      const unknownDef = unknowns[term.target];
      if (unknownDef) {
        refs.add(`${unknownDef.one_of}.${term.attr}`);
        return;
      }
      for (const [colName, rows] of Object.entries(collections)) {
        if (Object.prototype.hasOwnProperty.call(rows, term.target)) {
          refs.add(`${colName}.${term.attr}`);
        }
      }
    } else if (term.kind === "ident" && boundCollection) {
      const rows = collections[boundCollection];
      if (rows) {
        const hasAttr = Object.values(rows).some((row) =>
          Object.prototype.hasOwnProperty.call(row, term.name)
        );
        if (hasAttr) {
          refs.add(`${boundCollection}.${term.name}`);
        }
      }
    }
  });

  return refs;
}

/**
 * Validates that every unknown, collection, entity, and attribute referenced
 * in a Clue Logic AST exists in the case world model (CC-03).
 */
export function validateClueLogicSymbols(
  ast: ClueExprAst,
  unknowns: Record<string, { one_of: string }>,
  collections: Record<string, Record<string, Record<string, ClueValue>>>,
  order?: readonly string[]
): string[] {
  const errors: string[] = [];
  const allEntityIds = new Set<string>();
  const collectionAttrs = new Map<string, Set<string>>();

  for (const [colName, rows] of Object.entries(collections)) {
    const attrs = new Set<string>();
    for (const [entityId, row] of Object.entries(rows)) {
      allEntityIds.add(entityId);
      for (const attr of Object.keys(row)) {
        attrs.add(attr);
      }
    }
    collectionAttrs.set(colName, attrs);
  }

  const orderSet = new Set(order ?? []);

  function checkIdent(name: string, boundCollection?: string): void {
    if (boundCollection) {
      if (collectionAttrs.get(boundCollection)?.has(name)) return;
    }
    if (unknowns[name] || allEntityIds.has(name) || orderSet.has(name)) return;
    errors.push(
      boundCollection
        ? `Identifier '${name}' is not an attribute of '${boundCollection}', an unknown, or an entity.`
        : `Identifier '${name}' is not a declared unknown, entity, or order event.`
    );
  }

  walkClueAst(
    ast,
    (term, boundCollection) => {
      if (term.kind === "count") {
        if (!collections[term.collection]) {
          errors.push(`Unknown collection '${term.collection}' in count(...).`);
        }
      } else if (term.kind === "attr") {
        const unknownDef = unknowns[term.target];
        if (unknownDef) {
          if (!collectionAttrs.get(unknownDef.one_of)?.has(term.attr)) {
            errors.push(
              `Attribute '${term.attr}' does not exist on collection '${unknownDef.one_of}' for '${term.target}.${term.attr}'.`
            );
          }
          return;
        }
        let foundEntity = false;
        let foundAttr = false;
        for (const rows of Object.values(collections)) {
          const row = rows[term.target];
          if (row) {
            foundEntity = true;
            if (Object.prototype.hasOwnProperty.call(row, term.attr)) {
              foundAttr = true;
            }
          }
        }
        if (!foundEntity) {
          errors.push(`Unknown target '${term.target}' in '${term.target}.${term.attr}'.`);
        } else if (!foundAttr) {
          errors.push(`Attribute '${term.attr}' does not exist on entity '${term.target}'.`);
        }
      } else if (term.kind === "ident") {
        checkIdent(term.name, boundCollection);
      }
    },
    (expr) => {
      if (expr.kind === "order") {
        if (expr.left.kind === "ident" && expr.left.name && order && !orderSet.has(expr.left.name) && !unknowns[expr.left.name] && !allEntityIds.has(expr.left.name)) {
          // checked by term visitor
        }
      }
    }
  );

  return errors;
}

/**
 * Extracts all numeric/time literal values appearing in a Clue Logic AST
 * so numeric/time unrevealed attribute domains include boundary test points.
 */
export function collectClueNumericLiterals(ast: ClueExprAst): number[] {
  const nums = new Set<number>();
  walkClueAst(
    ast,
    (term) => {
      if (term.kind === "literal" && typeof term.value === "number") {
        nums.add(term.value);
      }
    },
    (expr) => {
      if (expr.kind === "in_range") {
        nums.add(expr.start);
        nums.add(expr.end);
      }
    }
  );
  return [...nums];
}

function lookupEntity(
  collections: ClueEvaluationWorld["collections"],
  entityId: string,
  preferredCollection?: string
): Record<string, ClueValue> | undefined {
  if (preferredCollection) {
    const row = collections[preferredCollection]?.[entityId];
    if (row) return row;
  }
  for (const rows of Object.values(collections)) {
    if (Object.prototype.hasOwnProperty.call(rows, entityId)) {
      return rows[entityId];
    }
  }
  return undefined;
}

function normalizeComparable(val: ClueValue | undefined): ClueValue | undefined {
  if (typeof val === "string" && /^\d{1,2}:\d{2}$/.test(val)) {
    return parseTimeMinutes(val);
  }
  return val;
}

function resolveTerm(
  term: ClueTermAst,
  world: ClueEvaluationWorld,
  boundRow?: Record<string, ClueValue>
): ClueValue | undefined {
  switch (term.kind) {
    case "literal":
      return term.value;
    case "ident": {
      if (boundRow && Object.prototype.hasOwnProperty.call(boundRow, term.name)) {
        return boundRow[term.name];
      }
      if (Object.prototype.hasOwnProperty.call(world.assignment, term.name)) {
        return world.assignment[term.name];
      }
      return term.name;
    }
    case "attr": {
      const unknownDef = world.unknowns[term.target];
      if (unknownDef) {
        const assignedEntity = world.assignment[term.target];
        if (!assignedEntity) return undefined;
        return lookupEntity(world.collections, assignedEntity, unknownDef.one_of)?.[term.attr];
      }
      const entityRow = lookupEntity(world.collections, term.target);
      return entityRow?.[term.attr];
    }
    case "count": {
      const rows = world.collections[term.collection];
      if (!rows) return 0;
      let count = 0;
      for (const row of Object.values(rows)) {
        if (evaluateClueLogic(term.where, world, row)) {
          count++;
        }
      }
      return count;
    }
  }
}

export function evaluateClueLogic(
  ast: ClueExprAst,
  world: ClueEvaluationWorld,
  boundRow?: Record<string, ClueValue>
): boolean {
  switch (ast.kind) {
    case "implies":
      return !evaluateClueLogic(ast.left, world, boundRow) || evaluateClueLogic(ast.right, world, boundRow);
    case "or":
      return evaluateClueLogic(ast.left, world, boundRow) || evaluateClueLogic(ast.right, world, boundRow);
    case "and":
      return evaluateClueLogic(ast.left, world, boundRow) && evaluateClueLogic(ast.right, world, boundRow);
    case "not":
      return !evaluateClueLogic(ast.expr, world, boundRow);
    case "cmp": {
      const l = normalizeComparable(resolveTerm(ast.left, world, boundRow));
      const r = normalizeComparable(resolveTerm(ast.right, world, boundRow));
      if (l === undefined || r === undefined) return false;
      switch (ast.op) {
        case "=":
          return l === r;
        case "!=":
          return l !== r;
        case "<":
          if (l === UNREVEALED_SENTINEL || r === UNREVEALED_SENTINEL) return false;
          return typeof l === "number" && typeof r === "number" ? l < r : String(l) < String(r);
        case "<=":
          if (l === UNREVEALED_SENTINEL || r === UNREVEALED_SENTINEL) return false;
          return typeof l === "number" && typeof r === "number" ? l <= r : String(l) <= String(r);
        case ">":
          if (l === UNREVEALED_SENTINEL || r === UNREVEALED_SENTINEL) return false;
          return typeof l === "number" && typeof r === "number" ? l > r : String(l) > String(r);
        case ">=":
          if (l === UNREVEALED_SENTINEL || r === UNREVEALED_SENTINEL) return false;
          return typeof l === "number" && typeof r === "number" ? l >= r : String(l) >= String(r);
      }
      return false;
    }
    case "in_list": {
      const target = normalizeComparable(resolveTerm(ast.left, world, boundRow));
      if (target === undefined) return false;
      return ast.items.some(
        (item) => normalizeComparable(resolveTerm(item, world, boundRow)) === target
      );
    }
    case "in_range": {
      const val = normalizeComparable(resolveTerm(ast.left, world, boundRow));
      if (typeof val !== "number") return false;
      return val >= ast.start && val <= ast.end;
    }
    case "order": {
      const rawLeft = resolveTerm(ast.left, world, boundRow);
      const rawRight = resolveTerm(ast.right, world, boundRow);
      if (rawLeft === undefined || rawRight === undefined) return false;

      if (world.order && typeof rawLeft === "string" && typeof rawRight === "string") {
        const li = world.order.indexOf(rawLeft);
        const ri = world.order.indexOf(rawRight);
        if (li !== -1 && ri !== -1) {
          return ast.op === "before" ? li < ri : li > ri;
        }
      }

      const l = normalizeComparable(rawLeft);
      const r = normalizeComparable(rawRight);
      if (typeof l === "number" && typeof r === "number") {
        return ast.op === "before" ? l < r : l > r;
      }
      return false;
    }
  }
}
