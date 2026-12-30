// TEH-6: compare dimensions, never values. Accept only complete expressions made
// of explicit quantities. A variable or unfamiliar notation silences the whole hint.
import { MAX_FORMULA_TEX_CODE_POINTS } from "./limits.ts";
import { formatNumber } from "./units.ts";

// Exponents of m, kg, s, A, K, mol and cd. Scaling a unit leaves these unchanged.
type Dimension = readonly number[];
const units = new Map<string, Dimension>([
  ["m",   [1, 0, 0, 0, 0, 0, 0]],
  ["g",   [0, 1, 0, 0, 0, 0, 0]],
  ["s",   [0, 0, 1, 0, 0, 0, 0]],
  ["A",   [0, 0, 0, 1, 0, 0, 0]],
  ["K",   [0, 0, 0, 0, 1, 0, 0]],
  ["mol", [0, 0, 0, 0, 0, 1, 0]],
  ["cd",  [0, 0, 0, 0, 0, 0, 1]],
  ["Hz",  [0, 0, -1, 0, 0, 0, 0]],
  ["N",   [1, 1, -2, 0, 0, 0, 0]],
  ["Pa",  [-1, 1, -2, 0, 0, 0, 0]],
  ["J",   [2, 1, -2, 0, 0, 0, 0]],
  ["W",   [2, 1, -3, 0, 0, 0, 0]],
  ["C",   [0, 0, 1, 1, 0, 0, 0]],
  ["V",   [2, 1, -3, -1, 0, 0, 0]],
  ["Ω",   [2, 1, -3, -2, 0, 0, 0]],
]);

const combine = (a: Dimension, b: Dimension, power: number) => a.map((n, i) => n + b[i]! * power);
const differs = (a: Dimension, b: Dimension) => a.some((n, i) => n !== b[i]);

function unitOf(text: string): Dimension | null {
  let result: Dimension = [0, 0, 0, 0, 0, 0, 0];
  const halves = text.trim().split("/");
  if (halves.length > 2) return null;
  for (const [side, part] of halves.entries()) {
    const factors = part.trim().split(/\s*[.*]\s*|\s+/u);
    // Avoid guessing whether a second factor following a slash belongs below it.
    if (side && factors.length !== 1) return null;
    for (const factor of factors) {
      const m = /^([a-zA-ZΩµμ]+)(?:\^(?:\{(-?\d{1,2})\}|(-?\d{1,2})))?$/u.exec(factor);
      if (!m) return null;
      const name = m[1]!;
      const unit = units.get(name) ?? units.get(name.replace(/^(?:da|[QRYZEPTGMkhdcmµμnpfazyrq])/u, ""));
      if (!unit) return null;
      result = combine(result, unit, Number(m[2] ?? m[3] ?? 1) * (side ? -1 : 1));
    }
  }
  return result;
}

export function dimensionHint(tex: string): "sum" | "equality" | null {
  if (tex.length > MAX_FORMULA_TEX_CODE_POINTS) return null;
  let at = 0;
  const take = (token: string) => {
    while (at < tex.length && /\s/u.test(tex[at]!)) at++;
    if (!tex.startsWith(token, at)) return false;
    at += token.length;
    return true;
  };
  // Braces inside a unit are allowed only for an integer power.
  const quantity = /\\(?:SI\{([^{}]*)\}|unit)\{((?:[^{}]|\{-?\d{1,2}\})*)\}/uy;
  function factor(depth: number): Dimension | null {
    if (depth > 8) return null;
    if (take("\\frac")) {
      if (!take("{")) return null;
      const numerator = product(depth + 1);
      if (!numerator || !take("}") || !take("{")) return null;
      const denominator = product(depth + 1);
      return denominator && take("}") ? combine(numerator, denominator, -1) : null;
    }
    quantity.lastIndex = at;
    const match = quantity.exec(tex);
    if (!match || (match[1] !== undefined && formatNumber(match[1]) === null)) return null;
    at = quantity.lastIndex;
    return unitOf(match[2]!);
  }
  function product(depth: number): Dimension | null {
    let result = factor(depth);
    if (result && take("/")) {
      const divisor = factor(depth);
      return divisor ? combine(result, divisor, -1) : null;
    }
    while (result && (take("\\cdot") || take("\\times") || take("*"))) {
      const next = factor(depth);
      if (!next) return null;
      result = combine(result, next, 1);
    }
    return result;
  }
  let sumMismatch = false;
  function sum(): Dimension | null {
    const first = product(0);
    while (first && (take("+") || take("-"))) {
      const next = product(0);
      if (!next) return null;
      if (differs(first, next)) sumMismatch = true;
    }
    return first;
  }
  const left = sum();
  if (!left) return null;
  const right = take("=") ? sum() : left;
  if (!right || at !== tex.length) return null;
  if (sumMismatch) return "sum";
  return differs(left, right) ? "equality" : null;
}
