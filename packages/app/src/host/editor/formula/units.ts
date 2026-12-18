/**
 * FORM-JEDINICE-PRORACUN-WEB: SI units and calculation steps in formulas.
 *
 * Authors write `\SI{9.81}{m/s^2}`, `\num{1234.5}` or `\unit{kg.m/s^2}` in a formula. `normalizeUnits`
 * turns those into plain amsmath/KaTeX TeX: the number with a decimal comma, a thin space between number
 * and unit, the unit upright (`\mathrm`). The same function feeds the on-screen KaTeX render and the
 * LaTeX export, so both show the same thing and the `.tex` file needs no extra package. A macro that
 * cannot be read (bad unit characters, bad number) is left as typed, so KaTeX shows the source.
 *
 * `calcSteps` builds the multi-line calculation: one `align*` row per step, aligned at the equals sign,
 * each row numbered with `\tag{n}`.
 */

const THIN = "\\,";
const NUMBER = /^[+-]?\d+(?:[.,]\d+)?(?:[eE][+-]?\d+)?$/;
// A unit factor: letters (incl. µ Ω °), optionally ^n or ^{n} with n an integer.
const FACTOR = /^([A-Za-zµμΩ°%]+)(?:\^(?:(-?\d+)|\{(-?\d+)\}))?$/;

function brace(src: string, at: number): { body: string; end: number } | null {
  if (src[at] !== "{") return null;
  let depth = 0;
  for (let i = at; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return { body: src.slice(at + 1, i), end: i + 1 };
  }
  return null;
}

/** `1234.5` → `1\,234{,}5`; groups of three only from five digits up (ISO 80000-1). Null when not a number. */
export function formatNumber(raw: string): string | null {
  const text = raw.trim();
  if (!NUMBER.test(text)) return null;
  const [mantissa = "", exp] = text.split(/[eE]/);
  const sign = /^[+-]/.test(mantissa) ? (mantissa.startsWith("-") ? "-" : "+") : "";
  const [intPart = "", frac] = mantissa.replace(/^[+-]/, "").split(/[.,]/);
  const grouped = intPart.length >= 5 ? intPart.replace(/\B(?=(\d{3})+(?!\d))/g, THIN) : intPart;
  const out = `${sign === "-" ? "-" : sign}${grouped}${frac === undefined ? "" : `{,}${frac}`}`;
  return exp === undefined ? out : `${out}\\cdot 10^{${Number(exp)}}`;
}

/** `m/s^2` → `\mathrm{m\,s^{-2}}`; `.`, `*` and spaces multiply, one `/` divides what follows. Null when unreadable. */
export function formatUnit(raw: string): string | null {
  const text = raw.trim();
  if (text === "") return null;
  const halves = text.split("/");
  if (halves.length > 2) return null;
  const parts: string[] = [];
  for (const [half, chunk] of halves.entries()) {
    const factors = chunk.split(/[.*\s]+/).filter((f) => f !== "");
    if (factors.length === 0) return null;
    for (const factor of factors) {
      const m = FACTOR.exec(factor);
      if (!m) return null;
      const name = m[1] === "%" ? "\\%" : m[1] === "°" ? "^{\\circ}" : m[1]!.replace(/µ|μ/g, "\\upmu ").replace(/Ω/g, "\\Omega ");
      const power = Number(m[2] ?? m[3] ?? 1) * (half === 1 ? -1 : 1);
      parts.push(power === 1 ? name : `${name}^{${power}}`);
    }
  }
  return `\\mathrm{${parts.join(THIN)}}`;
}

/** The macros that make a quantity; the number-unit pair is `\SI{value}{unit}`. */
export function normalizeUnits(tex: string): string {
  let out = "";
  for (let i = 0; i < tex.length; ) {
    const m = /^\\(SI|num|unit)(?![A-Za-z])/.exec(tex.slice(i));
    if (!m) { out += tex[i]; i += 1; continue; }
    const name = m[1]!;
    const first = brace(tex, i + m[0].length);
    const second = name === "SI" && first ? brace(tex, first.end) : null;
    let rendered: string | null = null;
    if (first && name === "num") { const n = formatNumber(first.body); rendered = n && `{${n}}`; }
    else if (first && name === "unit") rendered = formatUnit(first.body);
    else if (first && second) {
      const n = formatNumber(first.body);
      const u = formatUnit(second.body);
      // `°` and `%` stand right after the number (no space) in the SI brochure; `\%` only with the usual thin space.
      rendered = n && u ? `{${n}}${THIN}${u}` : null;
    }
    if (rendered === null) { out += m[0]; i += m[0].length; continue; }
    out += rendered;
    i = (second ?? first)!.end;
  }
  return out;
}

/**
 * A multi-line calculation, aligned at the `=` of each row and numbered by step. A row without an `=`
 * continues the line above, so it starts with the alignment mark. `rows` are the TeX of each step as
 * typed (`F = m a`, `= 2 \cdot 3`). Empty rows are dropped; null when nothing is left.
 */
export function calcSteps(rows: readonly string[]): string | null {
  const steps = rows.map((r) => r.trim()).filter((r) => r !== "");
  if (steps.length === 0) return null;
  const aligned = steps.map((step, i) => {
    const at = step.indexOf("=");
    const body = at === -1 ? `&${step}` : `${step.slice(0, at).trim()}${at === 0 ? "" : " "}&= ${step.slice(at + 1).trim()}`;
    return `${body} \\tag{${i + 1}}`;
  });
  return `\\begin{align*}\n${aligned.join(" \\\\\n")}\n\\end{align*}`;
}

/** True when the formula is already a multi-line environment (so it cannot sit inside `equation`). */
export const isMultiline = (tex: string): boolean => /^\s*\\begin\{(?:align|alignat|gather|multline|flalign)\*?\}/.test(tex);
