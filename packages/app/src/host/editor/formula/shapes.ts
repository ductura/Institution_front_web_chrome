/**
 * ED-FORMULA-PROZOR: the shapes a formula is built from, as text with named places.
 *
 * A shape is a pattern such as `\frac{‹num›}{‹den›}` made from its options (matrix size, kind of bracket...).
 * `buildShape` writes it, `findShapes` reads the shapes back out of any formula, so the dialog can offer
 * named fields for a formula typed by hand or saved earlier. The LaTeX text stays the only stored form.
 */
import { HOLE } from "./templates.ts";

export type ShapeOptions = Readonly<Record<string, string | number | boolean>>;
export type ShapeValues = Readonly<Record<string, string>>;

export const SHAPE_IDS = [
  "fraction", "derivative", "root", "script", "brackets", "accent", "func", "log", "limit", "binomial", "text",
  "sum", "integral", "matrix", "cases", "aligned", "calculation", "reaction", "substance", "quantity",
] as const;
export type ShapeId = (typeof SHAPE_IDS)[number];

type ShapeRule = {
  /** The pattern for these options; a place is written ‹key›. The last character is always fixed text. */
  pattern: (opts: ShapeOptions) => string;
  /** Options worth trying at the start of `rest`, best first; empty when the shape cannot start there. */
  detect: (rest: string) => ShapeOptions[];
};

export const MAX_SIDE = 6;
export const MAX_STEPS = 8;
const n = (value: unknown, max: number) => Math.min(max, Math.max(1, Number(value) || 1));
const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1);
const either = (rest: string, pattern: RegExp, make: (m: RegExpExecArray) => ShapeOptions[]): ShapeOptions[] => {
  const m = pattern.exec(rest);
  return m ? make(m) : [];
};

const limited = (kind: string, limits: boolean): ShapeOptions[] => limits ? [{ kind, limits }, { kind, limits, bare: true }] : [{ kind, limits }];

/** Rows and columns of the environment that starts `rest`, counted at its own level only. */
function envSize(rest: string, env: string): { rows: number; cols: number } | null {
  const open = `\\begin{${env}}`;
  if (!rest.startsWith(open)) return null;
  let depth = 0; let rows = 1; let cols = 1; let most = 1;
  for (let i = open.length; i < rest.length;) {
    if (depth === 0 && rest.startsWith(`\\end{${env}}`, i)) return { rows, cols: Math.max(most, cols) };
    const token = tokenAt(rest, i);
    depth += depthOf(token);
    if (depth === 0 && token === "&") cols += 1;
    if (depth === 0 && token === "\\\\") { rows += 1; most = Math.max(most, cols); cols = 1; }
    i += token.length;
  }
  return null;
}

/** The rows of an environment's body, split at the `\\\\` of its own level. */
export function rowsOf(body: string): string[] {
  const rows = [""];
  let depth = 0;
  for (let i = 0; i < body.length;) {
    const token = tokenAt(body, i);
    depth += depthOf(token);
    if (depth === 0 && token === "\\\\") rows.push("");
    else rows[rows.length - 1] += token;
    i += token.length;
  }
  return rows;
}

export const BRACKETS = { round: ["(", ")"], square: ["[", "]"], curly: ["\\{", "\\}"], bars: ["|", "|"], norm: ["\\|", "\\|"] } as const;
export const ACCENTS = ["bar", "vec", "hat", "tilde", "dot", "ddot", "overline"] as const;
export const FUNCTIONS = ["sin", "cos", "tan", "cot", "arcsin", "arccos", "arctan", "ln", "exp"] as const;
export const MATRIX_ENVS = ["pmatrix", "bmatrix", "vmatrix", "Bmatrix", "matrix"] as const;
export const ARROWS = ["->", "<=>", "<-"] as const;

const RULES: Record<ShapeId, ShapeRule> = {
  derivative: {
    pattern: (o) => {
      const d = o.partial ? "\\partial" : "\\mathrm{d}";
      const p = Number(o.order) > 1 ? `^{${o.order}}` : "";
      return `\\frac{${d}${p} ‹fn›}{${d} ‹var›${p}}`;
    },
    detect: (rest) => either(rest, /^\\frac\s*\{\s*(\\partial(?![A-Za-z])|\\mathrm\{d\})\s*(?:\^\{([23])\})?/, (m) =>
      [{ partial: m[1]!.startsWith("\\partial"), order: Number(m[2] ?? 1) }]),
  },
  fraction: { pattern: () => "\\frac{‹num›}{‹den›}", detect: (rest) => /^\\frac(?![A-Za-z])/.test(rest) ? [{}] : [] },
  root: {
    pattern: (o) => o.degree ? "\\sqrt[‹deg›]{‹body›}" : "\\sqrt{‹body›}",
    detect: (rest) => /^\\sqrt\s*\[/.test(rest) ? [{ degree: true }] : /^\\sqrt\s*\{/.test(rest) ? [{ degree: false }] : [],
  },
  script: {
    pattern: (o) => `{‹base›}${o.sub ? "_{‹sub›}" : ""}${o.sup || !o.sub ? "^{‹sup›}" : ""}`,
    detect: (rest) => rest.startsWith("{") ? [{ sub: true, sup: true }, { sub: true, sup: false }, { sub: false, sup: true }] : [],
  },
  brackets: {
    pattern: (o) => { const [l, r] = BRACKETS[o.kind as keyof typeof BRACKETS] ?? BRACKETS.round; return `\\left${l} ‹body› \\right${r}`; },
    detect: (rest) => rest.startsWith("\\left") ? Object.keys(BRACKETS).map((kind) => ({ kind })) : [],
  },
  accent: {
    pattern: (o) => `\\${o.kind}{‹body›}`,
    detect: (rest) => either(rest, /^\\(bar|vec|hat|tilde|dot|ddot|overline)\s*\{/, (m) => [{ kind: m[1]! }]),
  },
  func: {
    pattern: (o) => `\\${o.fn}\\left( ‹arg› \\right)`,
    detect: (rest) => either(rest, /^\\(sin|cos|tan|cot|arcsin|arccos|arctan|ln|exp)\s*\\left/, (m) => [{ fn: m[1]! }]),
  },
  log: { pattern: () => "\\log_{‹base›}\\left( ‹arg› \\right)", detect: (rest) => rest.startsWith("\\log") ? [{}] : [] },
  limit: { pattern: () => "\\lim_{‹var› \\to ‹to›} {‹body›}", detect: (rest) => /^\\lim(?![A-Za-z])/.test(rest) ? [{}] : [] },
  binomial: { pattern: () => "\\binom{‹top›}{‹bottom›}", detect: (rest) => rest.startsWith("\\binom") ? [{}] : [] },
  text: { pattern: () => "\\text{‹body›}", detect: (rest) => /^\\text\s*\{/.test(rest) ? [{}] : [] },
  sum: {
    // `bare`: a hand-written sum whose body is not in braces; only its limits get fields.
    pattern: (o) => `\\${o.kind}${o.limits ? "_{‹from›}^{‹to›}" : ""}${o.bare ? "" : " {‹body›}"}`,
    detect: (rest) => either(rest, /^\\(sum|prod)(?![A-Za-z])\s*(_?)/, (m) => limited(m[1]!, !!m[2])),
  },
  integral: {
    pattern: (o) => `\\${o.kind}${o.limits ? "_{‹from›}^{‹to›}" : ""}${o.bare ? "" : " {‹body›}\\,\\mathrm{d}{‹var›}"}`,
    detect: (rest) => either(rest, /^\\(int|iint|iiint|oint)(?![A-Za-z])\s*(_?)/, (m) => limited(m[1]!, !!m[2])),
  },
  matrix: {
    pattern: (o) => {
      const cols = range(n(o.cols, MAX_SIDE));
      return `\\begin{${o.env}} ${range(n(o.rows, MAX_SIDE)).map((r) => cols.map((c) => `‹${r}x${c}›`).join(" & ")).join(" \\\\ ")} \\end{${o.env}}`;
    },
    detect: (rest) => either(rest, /^\\begin\{([pbvB]?matrix)\}/, (m) => {
      const size = envSize(rest, m[1]!);
      return size && size.rows <= MAX_SIDE && size.cols <= MAX_SIDE ? [{ env: m[1]!, ...size }] : [];
    }),
  },
  cases: {
    pattern: (o) => `\\begin{cases} ${range(n(o.rows, MAX_SIDE)).map((r) => o.conditions ? `‹e${r}› & ‹c${r}›` : `‹e${r}›`).join(" \\\\ ")} \\end{cases}`,
    detect: (rest) => {
      const size = envSize(rest, "cases");
      return size && size.rows <= MAX_SIDE && size.cols <= 2 ? [{ rows: size.rows, conditions: size.cols === 2 }] : [];
    },
  },
  aligned: {
    // `text`: a line of words stands between each two rows.
    pattern: (o) => `\\begin{align} ${range(n(o.rows, MAX_SIDE)).map((r) =>
      `‹l${r}› &= ‹r${r}›${o.text && r < n(o.rows, MAX_SIDE) ? ` \\\\ \\text{‹t${r}›} \\notag` : ""}`).join(" \\\\ ")} \\end{align}`,
    detect: (rest) => {
      const size = envSize(rest, "align");
      if (!size || size.cols > 2) return [];
      const worded = size.rows % 2 === 1 && rest.includes("\\notag") ? [{ rows: (size.rows + 1) / 2, text: true }] : [];
      return [...worded, { rows: size.rows, text: false }].filter((o) => o.rows <= MAX_SIDE);
    },
  },
  calculation: {
    pattern: (o) => `\\begin{align*} ${range(n(o.rows, MAX_STEPS)).map((r) =>
      `${r === 1 ? "‹left› " : ""}&= ‹s${r}›${o.numbers ? ` \\tag{${r}}` : ""}`).join(" \\\\ ")} \\end{align*}`,
    detect: (rest) => {
      const size = envSize(rest, "align*");
      return size && size.rows <= MAX_STEPS ? [{ rows: size.rows, numbers: true }, { rows: size.rows, numbers: false }] : [];
    },
  },
  reaction: {
    pattern: (o) => `\\ce{‹from› ${o.arrow}${o.over ? "[‹over›]" : ""} ‹to›}`,
    // An arrow the fields do not offer (<->, <-->, -->, <=>>, <<=>, two texts on one arrow) would be cut in half: no fields then.
    detect: (rest) => either(rest, /^\\ce\s*\{(?![^{}]*(?:<-+>|-->|<--|<=>>|<<=>|\]\s*\[))[^{}]*?(<=>|->|<-)(\s*\[)?/, (m) => [{ arrow: m[1]!, over: !!m[2] }]),
  },
  substance: { pattern: () => "\\ce{‹body›}", detect: (rest) => /^\\ce\s*\{/.test(rest) ? [{}] : [] },
  quantity: { pattern: () => "\\SI{‹number›}{‹unit›}", detect: (rest) => rest.startsWith("\\SI") ? [{}] : [] },
};

/** Tried in this order at each place, so the narrower shape wins (a derivative is also a fraction). */
const ORDER: readonly ShapeId[] = ["derivative", ...SHAPE_IDS.filter((id) => id !== "derivative")];

/** The pattern as fixed texts with the keys between them: texts.length === keys.length + 1. */
function partsOf(id: ShapeId, opts: ShapeOptions): { texts: string[]; keys: string[] } {
  const split = RULES[id].pattern(opts).split(/‹([^›]+)›/);
  return { texts: split.filter((_, i) => i % 2 === 0), keys: split.filter((_, i) => i % 2 === 1) };
}

export const shapeKeys = (id: ShapeId, opts: ShapeOptions): string[] => partsOf(id, opts).keys;

export type BuiltShape = { tex: string; spans: Record<string, [number, number]> };

/** The shape as LaTeX; an empty place is written as a blank, unless its key is in `open`. `spans` say where each value stands. */
export function buildShape(id: ShapeId, opts: ShapeOptions, values: ShapeValues, open: readonly string[] = []): BuiltShape {
  const { texts, keys } = partsOf(id, opts);
  const spans: BuiltShape["spans"] = {};
  let tex = texts[0]!;
  keys.forEach((key, i) => {
    const value = values[key]?.trim() ? values[key]! : open.includes(key) ? "" : HOLE;
    spans[key] = [tex.length, tex.length + value.length];
    tex += value + texts[i + 1]!;
  });
  return { tex, spans };
}

function tokenAt(tex: string, at: number): string {
  if (tex[at] !== "\\") return tex[at]!;
  const word = /^\\(?:(?:begin|end)\s*\{[^{}]*\}|[A-Za-z]+|[\s\S]?)/.exec(tex.slice(at, at + 60));
  return word ? word[0] : tex[at]!;
}

function depthOf(token: string): number {
  if (token === "{" || token === "\\left" || token.startsWith("\\begin")) return 1;
  if (token === "}" || token === "\\right" || token.startsWith("\\end")) return -1;
  return 0;
}

/** Where the fixed `text` ends when it stands at `at`, whatever the spacing; -1 when it does not stand there. */
function readFixed(tex: string, at: number, text: string): number {
  let i = at;
  for (const ch of text) {
    if (/\s/.test(ch)) continue;
    while (i < tex.length && tex[i] !== ch && /\s/.test(tex[i]!)) i += 1;
    if (tex[i] !== ch) return -1;
    i += 1;
  }
  return i;
}

/** `open`: the places left empty on purpose in the text (`{}^{2}`, a bare matrix cell); they stay empty, not blanks to fill in. */
export type FoundShape = {
  id: ShapeId; opts: ShapeOptions; at: number; end: number; values: Record<string, string>; spans: Record<string, [number, number]>; open?: string[];
};

function readShape(tex: string, at: number, id: ShapeId, opts: ShapeOptions): FoundShape | null {
  const { texts, keys } = partsOf(id, opts);
  let i = readFixed(tex, at, texts[0]!);
  if (i === -1) return null;
  const values: FoundShape["values"] = {};
  const spans: FoundShape["spans"] = {};
  const open: string[] = [];
  for (const [k, key] of keys.entries()) {
    const start = i;
    let depth = 0;
    let end = -1;
    while (i <= tex.length) {
      if (depth === 0) { end = readFixed(tex, i, texts[k + 1]!); if (end !== -1) break; }
      if (i === tex.length) return null;
      const token = tokenAt(tex, i);
      depth += depthOf(token);
      if (depth < 0) return null;
      i += token.length;
    }
    if (end === -1) return null;
    const raw = tex.slice(start, i);
    const lead = raw.length - raw.trimStart().length;
    const value = raw.trim();
    values[key] = value === HOLE ? "" : value;
    if (value === "") open.push(key);
    spans[key] = [start + lead, start + lead + value.length];
    i = end;
  }
  return { id, opts, at, end: i, values, spans, ...(open.length ? { open } : {}) };
}

/** What a group right behind it belongs to: a command that takes one, a closed group or bracket, a power or an index. */
const TAKES_GROUP = /(?:\\(?:math[a-z]+|text[a-z]*|operatorname|boldsymbol|bm|[dt]?frac|[dt]?binom|sqrt|bar|vec|hat|tilde|d{1,3}ot|check|breve|acute|grave|wide[a-z]+|over[a-z]+|under[a-z]+|stackrel|boxed|[hv]?phantom|cancel|tag|ce|SI|x[a-z]*arrow|left|right|[bB]igg?[lr]?)|[}\]^_])\s*$/;

/** Every shape in the formula, outer before inner, in reading order. */
export function findShapes(tex: string): FoundShape[] {
  const found: FoundShape[] = [];
  let lastEnd = -1;
  const scan = (from: number, to: number) => {
    for (let i = from; i < to;) {
      const token = tokenAt(tex, i);
      const hit = token[0] === "\\" || token === "{" ? shapeAt(i, to) : null;
      if (!hit) { i += token.length; continue; }
      found.push(hit);
      for (const [a, b] of Object.values(hit.spans)) scan(a, b);
      i = hit.end;
      lastEnd = i;
    }
  };
  const shapeAt = (at: number, to: number): FoundShape | null => {
    // A group that belongs to the command or sign before it is not a base of its own.
    const afterShape = lastEnd !== -1 && tex.slice(lastEnd, at).trim() === "";
    if (tex[at] === "{" && !afterShape && TAKES_GROUP.test(tex.slice(0, at))) return null;
    const rest = tex.slice(at, to);
    for (const id of ORDER) {
      for (const opts of RULES[id].detect(rest)) {
        const hit = readShape(tex, at, id, opts);
        if (hit && hit.end <= to) return hit;
      }
    }
    return null;
  };
  scan(0, tex.length);
  return found;
}

/** The innermost shape that holds the caret; null between shapes. */
export function shapeAtCaret(shapes: readonly FoundShape[], caret: number): FoundShape | null {
  return shapes.filter((s) => s.at < caret && caret < s.end || s.at === caret)
    .reduce<FoundShape | null>((best, s) => !best || s.end - s.at <= best.end - best.at ? s : best, null);
}
