import { readFileSync } from "node:fs";

// A small CSS reader for the student card tests: no postcss (it is not a direct dependency), only what the tests
// need. Comments are stripped; a rule is a selector list, its declarations and the @media query it sits in.
export type Rule = { media: string | null; selectors: string[]; decls: Record<string, string> };

export const readCss = (url: URL): string => readFileSync(url, "utf8");

const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** Splits at `sep` outside parentheses, brackets and quotes. */
function splitTop(source: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let from = 0;
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === sep && depth === 0) {
      parts.push(source.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(source.slice(from));
  return parts;
}

function declarations(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of splitTop(body, ";")) {
    const at = part.indexOf(":");
    if (at === -1) continue;
    const name = part.slice(0, at).trim().toLowerCase();
    if (name) out[name] = norm(part.slice(at + 1));
  }
  return out;
}

/** Every style rule of the file in source order; @media blocks are flattened with their query, @keyframes are skipped. */
export function parseCss(source: string): Rule[] {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  const walk = (from: number, to: number, media: string | null) => {
    let i = from;
    while (i < to) {
      const open = text.indexOf("{", i);
      if (open === -1 || open >= to) return;
      const head = text.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      while (j < to && depth > 0) {
        if (text[j] === "{") depth++;
        else if (text[j] === "}") depth--;
        j++;
      }
      if (depth !== 0) throw new Error(`unbalanced braces after "${head}"`);
      if (head.startsWith("@media")) walk(open + 1, j - 1, norm(head.slice(6)));
      else if (!head.startsWith("@")) {
        rules.push({ media, selectors: splitTop(head, ",").map(norm), decls: declarations(text.slice(open + 1, j - 1)) });
      }
      i = j;
    }
  };
  walk(0, text.length, null);
  return rules;
}

export const REDUCED_TRANSPARENCY = "(prefers-reduced-transparency: reduce)";

/**
 * The declarations that apply to exactly `selector` (a selector list entry, compared whole), merged in source order.
 * `media` null: the rules outside any @media; REDUCED_TRANSPARENCY: those plus the ones of that query.
 */
export function computed(rules: Rule[], selector: string, media: string | null = null): Record<string, string> {
  const want = norm(selector);
  const out: Record<string, string> = {};
  for (const rule of rules) {
    if (!rule.selectors.includes(want)) continue;
    if (rule.media !== null && rule.media !== media) continue;
    Object.assign(out, rule.decls);
  }
  return out;
}

/** The queries of the @media blocks that hold a rule for `selector` (layout queries are fine, the surface is not theirs). */
export function mediaOf(rules: Rule[], selector: string): string[] {
  const want = norm(selector);
  return rules.filter((r) => r.media !== null && r.selectors.includes(want)).map((r) => r.media!);
}

/** Rules of any selector that targets `selector` in a state (`:hover`, `:focus…`, `:active`). */
export function stateRules(rules: Rule[], selector: string): Rule[] {
  const want = norm(selector);
  return rules.filter((r) => r.selectors.some((s) => s.startsWith(`${want}:`) && /^:(hover|focus|active)/.test(s.slice(want.length))));
}

// --- colour ---
export const rgb = (hex: string): number[] => {
  if (!/^#[0-9a-f]{6}$/.test(hex)) throw new Error(`not a #rrggbb colour: ${hex}`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
};
export const over = (top: number[], alpha: number, under: number[]): number[] => top.map((c, i) => c * alpha + under[i]! * (1 - alpha));
export function contrast(a: number[], b: number[]): number {
  const lum = (c: number[]) => {
    const [r, g, bl] = c.map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}
