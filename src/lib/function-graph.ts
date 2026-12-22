/**
 * Reads the ```graph blocks the AI writes, and the formulas in them. Formulas come from the
 * model, so they are parsed into a tree and evaluated here, never run as code.
 */

export const MAX_FUNCTIONS = 4;
const MAX_FORMULA_LENGTH = 200;
const MAX_SPAN = 1e6;

export type Formula = (x: number) => number;

export type GraphSpec = {
  title?: string;
  functions: { label: string; evaluate: Formula }[];
  x: [number, number];
  y?: [number, number];
};

/** Parses a graph block, or returns null if any part of it cannot be used. */
export function parseGraph(text: string): GraphSpec | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const spec = raw as Record<string, unknown>;

  const list = Array.isArray(spec.functions) ? spec.functions : [spec.functions];
  if (list.length === 0 || list.length > MAX_FUNCTIONS) return null;
  const functions: GraphSpec["functions"] = [];
  for (const item of list) {
    if (typeof item !== "string") return null;
    const label = item.trim();
    const evaluate = parseFormula(label);
    if (!evaluate) return null;
    functions.push({ label: withoutLeftSide(label), evaluate });
  }

  const x = spec.x === undefined ? ([-10, 10] as [number, number]) : range(spec.x);
  if (x === null) return null;
  const y = spec.y === undefined ? undefined : range(spec.y);
  if (y === null) return null;
  const title = typeof spec.title === "string" ? spec.title.slice(0, 120) : undefined;
  return { title, functions, x, ...(y && { y }) };
}

function range(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [low, high] = value;
  if (typeof low !== "number" || typeof high !== "number") return null;
  if (!Number.isFinite(low) || !Number.isFinite(high) || low >= high) return null;
  if (high - low > MAX_SPAN || Math.abs(low) > MAX_SPAN || Math.abs(high) > MAX_SPAN) return null;
  return [low, high];
}

/** "y = x^2" and "f(x) = x^2" become "x^2". */
function withoutLeftSide(formula: string) {
  return formula.replace(/^\s*(?:y|[a-zA-Z]\s*\(\s*x\s*\))\s*=\s*/, "");
}

// A small recursive-descent parser. Grammar:
//   sum     = product (("+" | "-") product)*
//   product = unary (("*" | "/" | implicit) unary)*
//   unary   = ("-" | "+") unary | power
//   power   = atom ("^" unary)?
//   atom    = number | "x" | constant | name "(" sum ")" | "(" sum ")" | "|" sum "|"

type Node = (x: number) => number;

const FUNCTIONS: Record<string, (value: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  log10: Math.log10,
  log2: Math.log2,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
};
const CONSTANTS: Record<string, number> = { pi: Math.PI, π: Math.PI, e: Math.E };

type Token =
  | { kind: "number"; value: number }
  | { kind: "name"; value: string }
  | { kind: "op"; value: string };

function tokenize(text: string): Token[] | null {
  const tokens: Token[] = [];
  const source = text
    .replace(/\s+/g, "")
    .replace(/[×·]/g, "*")
    .replace(/[−–]/g, "-")
    .replace(/÷/g, "/")
    .replace(/\*\*/g, "^");
  let i = 0;
  while (i < source.length) {
    const rest = source.slice(i);
    const number = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(rest);
    if (number) {
      tokens.push({ kind: "number", value: Number(number[0]) });
      i += number[0].length;
      continue;
    }
    const name = /^(?:[a-z]+\d*|π)/i.exec(rest);
    if (name) {
      tokens.push(...splitName(name[0].toLowerCase()));
      i += name[0].length;
      continue;
    }
    if ("+-*/^()|".includes(source[i])) {
      tokens.push({ kind: "op", value: source[i] });
      i += 1;
      continue;
    }
    return null;
  }
  return tokens;
}

/** "xsin" or "2pix" style runs are split into known names, longest first. */
function splitName(name: string): Token[] {
  const known = [...Object.keys(FUNCTIONS), ...Object.keys(CONSTANTS), "x"].sort(
    (a, b) => b.length - a.length,
  );
  const tokens: Token[] = [];
  let rest = name;
  while (rest) {
    const match = known.find((word) => rest.startsWith(word));
    if (!match) return [{ kind: "name", value: name }]; // Unknown: fails in the parser.
    tokens.push({ kind: "name", value: match });
    rest = rest.slice(match.length);
  }
  return tokens;
}

/** Turns a formula in x into a function, or returns null if it is not a formula we can read. */
export function parseFormula(formula: string): Formula | null {
  if (formula.length > MAX_FORMULA_LENGTH) return null;
  const parsed = tokenize(withoutLeftSide(formula));
  if (!parsed || parsed.length === 0) return null;
  const tokens: Token[] = parsed;
  let position = 0;
  let depth = 0;
  const peek = () => tokens[position];
  const isOp = (value: string) => peek()?.kind === "op" && peek().value === value;

  function sum(): Node {
    let left = product();
    while (isOp("+") || isOp("-")) {
      const op = tokens[position++].value;
      const right = product();
      const a = left;
      left = op === "+" ? (x) => a(x) + right(x) : (x) => a(x) - right(x);
    }
    return left;
  }
  function startsAtom() {
    const token = peek();
    if (!token) return false;
    return token.kind !== "op" || token.value === "(";
  }
  function product(): Node {
    let left = unary();
    for (;;) {
      if (isOp("*") || isOp("/")) {
        const op = tokens[position++].value;
        const right = unary();
        const a = left;
        left = op === "*" ? (x) => a(x) * right(x) : (x) => a(x) / right(x);
      } else if (startsAtom()) {
        // Implicit multiplication: 2x, 3(x + 1), x sin(x).
        const right = power();
        const a = left;
        left = (x) => a(x) * right(x);
      } else return left;
    }
  }
  function unary(): Node {
    if (isOp("-")) {
      position++;
      const inner = unary();
      return (x) => -inner(x);
    }
    if (isOp("+")) {
      position++;
      return unary();
    }
    return power();
  }
  function power(): Node {
    const base = atom();
    if (!isOp("^")) return base;
    position++;
    const exponent = unary();
    return (x) => Math.pow(base(x), exponent(x));
  }
  function atom(): Node {
    const token = tokens[position++];
    if (!token) throw new Error("end");
    if (++depth > 100) throw new Error("deep");
    try {
      if (token.kind === "number") return () => token.value;
      if (token.kind === "name") {
        if (token.value === "x") return (x) => x;
        if (Object.hasOwn(CONSTANTS, token.value)) {
          const value = CONSTANTS[token.value];
          return () => value;
        }
        if (!Object.hasOwn(FUNCTIONS, token.value)) throw new Error("unknown name");
        const fn = FUNCTIONS[token.value];
        // sin x and sin^2 x are not supported; brackets are required.
        if (!isOp("(")) throw new Error("brackets");
        position++;
        const inner = sum();
        if (!isOp(")")) throw new Error("bracket");
        position++;
        return (x) => fn(inner(x));
      }
      if (token.value === "(" || token.value === "|") {
        const close = token.value === "(" ? ")" : "|";
        const inner = sum();
        if (!isOp(close)) throw new Error("bracket");
        position++;
        return close === "|" ? (x) => Math.abs(inner(x)) : inner;
      }
      throw new Error("unexpected");
    } finally {
      depth--;
    }
  }

  try {
    const result = sum();
    return position === tokens.length ? result : null;
  } catch {
    return null;
  }
}
