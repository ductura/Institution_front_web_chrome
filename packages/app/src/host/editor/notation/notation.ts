// TEH-7: "Popis oznaka". The symbols are read from the work's formulas; what a symbol means is written
// by the student and nothing here guesses it. The list lives in the work itself, in today's format: a
// heading "Popis oznaka" and one paragraph "oznaka: značenje" for each symbol.
import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

import { crossReferenceTargets } from "../../../../../editor-core/src/editor/cross-references.ts";

import { frontStart, insertWorkPartBlocks, workPartPositions } from "../../../../../../src/components/editor/parts/work-parts-document.ts";

import { notationHr as t } from "./messages.hr.ts";

export type NotationRow = { readonly symbol: string; readonly meaning: string };
export type FoundSymbol = { readonly symbol: string; /** "(1)", "(2)" of the numbered formulas. */ readonly formulas: readonly string[] };

const GREEK: Readonly<Record<string, string>> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ",
  iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", varpi: "ϖ", rho: "ρ", varrho: "ϱ", sigma: "σ",
  varsigma: "ς", tau: "τ", upsilon: "υ", phi: "ϕ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
};
const ACCENTS: Readonly<Record<string, string>> = {
  bar: "\u0304", overline: "\u0304", hat: "\u0302", widehat: "\u0302", tilde: "\u0303", widetilde: "\u0303", vec: "\u20d7", dot: "\u0307", ddot: "\u0308",
};
// What stands in their braces is a word, a unit, a number or chemistry, not a symbol.
const SKIPPED = new Set(["text", "textrm", "textbf", "textit", "mbox", "operatorname", "tag", "label", "begin", "end", "num", "unit", "ce", "pu", "color"]);
const DIGITS = "₀₁₂₃₄₅₆₇₈₉";

/** The braced group or single token at `at` (spaces skipped): its inside and where it ends. */
function argument(tex: string, at: number): { body: string; end: number } {
  let i = at;
  while (tex[i] === " ") i += 1;
  if (tex[i] === "{") {
    let depth = 0;
    for (let j = i; j < tex.length; j += 1) {
      if (tex[j] === "\\") j += 1;
      else if (tex[j] === "{") depth += 1;
      else if (tex[j] === "}" && --depth === 0) return { body: tex.slice(i + 1, j), end: j + 1 };
    }
    return { body: tex.slice(i + 1), end: tex.length };
  }
  const command = /^\\[A-Za-z]+/.exec(tex.slice(i))?.[0];
  const body = command ?? tex.slice(i, i + 1);
  return { body, end: i + body.length };
}

/** A subscript as it is written beside the letter: digits low, anything else after "_". */
function subscript(body: string): string {
  const plain = body
    .replace(/\\(?:text|mathrm|textrm)\s*\{([^{}]*)\}/g, "$1")
    .replace(/\\([A-Za-z]+)/g, (_, name: string) => GREEK[name] ?? "")
    .replace(/[\s{}\\]/g, "");
  if (plain === "") return "";
  return /^\d+$/.test(plain) ? [...plain].map((d) => DIGITS[Number(d)]).join("") : `_${plain}`;
}

/** The symbols of one formula, in the order they are written. */
export function symbolsOf(tex: string): string[] {
  const found: string[] = [];
  // The last symbol can still take a subscript; `open` is false after anything else.
  let open = false;
  const add = (symbol: string) => { found.push(symbol); open = true; };
  let i = 0;
  while (i < tex.length) {
    const char = tex[i]!;
    if (char === "\\") {
      const name = /^\\([A-Za-z]+)\*?/.exec(tex.slice(i));
      if (!name) { i += 2; open = false; continue; }
      i += name[0].length;
      const command = name[1]!;
      if (GREEK[command]) add(GREEK[command]!);
      else if (SKIPPED.has(command)) { i = argument(tex, i).end; open = false; }
      else if (command === "SI") { i = argument(tex, argument(tex, i).end).end; open = false; }
      else if (ACCENTS[command]) {
        const inner = argument(tex, i);
        const [first, ...rest] = symbolsOf(inner.body);
        i = inner.end;
        if (first !== undefined) { found.push(...rest); add(`${first}${ACCENTS[command]}`); }
      } else if (command === "mathrm") {
        const inner = argument(tex, i);
        i = inner.end;
        // "Re" is one quantity; a lone upright letter is the differential, a constant or a unit.
        if (/^[A-Za-z]{2,4}$/.test(inner.body)) add(inner.body);
        else open = false;
      } else open = false;
    } else if (char === "_") {
      const inner = argument(tex, i + 1);
      i = inner.end;
      if (open) found[found.length - 1] += subscript(inner.body);
      // The bounds of a sum or an integral hold symbols of their own.
      else found.push(...symbolsOf(inner.body));
      open = false;
    } else {
      if (/\p{L}/u.test(char)) add(char);
      else open = false;
      i += 1;
    }
  }
  return found;
}

/** One spelling for one symbol, so "v_0", "v_{0}" and "v₀" are the same. */
export function normalizeSymbol(symbol: string): string {
  return symbol.trim().replace(/_\{?(\d+)\}?$/, (_, d: string) => [...d].map((x) => DIGITS[Number(x)]).join(""))
    .replace(/_\{([^{}]*)\}$/, "_$1").normalize("NFC");
}

const compare = (a: string, b: string) => a.localeCompare(b, "hr");

/** Every symbol of the work's formulas, block and inline, with the numbers of the formulas it stands in. */
export function findSymbols(doc: Node): FoundSymbol[] {
  const numbers = new Map(crossReferenceTargets(doc).filter((x) => x.group === "equations").map((x) => [x.pos, x.text]));
  const symbols = new Map<string, Set<string>>();
  doc.descendants((node, pos) => {
    if (node.type.name !== "formula" && node.type.name !== "inlineFormula") return true;
    const number = numbers.get(pos);
    for (const symbol of symbolsOf(String(node.attrs.tex))) {
      const key = normalizeSymbol(symbol);
      const set = symbols.get(key) ?? new Set<string>();
      if (number) set.add(number);
      symbols.set(key, set);
    }
    return false;
  });
  return [...symbols].map(([symbol, set]) => ({ symbol, formulas: [...set] })).sort((a, b) => compare(a.symbol, b.symbol));
}

// A symbol of up to three characters, with an optional index; an ordinary "Napomena: …" is not a row.
const ROW = /^([^\s:_]{1,3}[₀-₉]*(?:_[^\s:]{1,12})?):[ \u00a0]+(.*\S)\s*$/u;

type Section = { readonly from: number; readonly to: number; readonly rows: readonly (NotationRow & { readonly node: Node })[] };

/** The list as it stands in the work: the heading and the rows straight under it. Other text is left alone. */
function sectionOf(doc: Node): Section | null {
  let from = -1;
  let to = -1;
  let done = false;
  const rows: (NotationRow & { node: Node })[] = [];
  doc.forEach((node, pos) => {
    if (done) return;
    if (from < 0) {
      if (node.type.name === "heading" && node.textContent.trim() === t.title) { from = pos; to = pos + node.nodeSize; }
      return;
    }
    const match = node.type.name === "paragraph" ? ROW.exec(node.textContent) : null;
    if (!match) { done = true; return; }
    rows.push({ symbol: normalizeSymbol(match[1]!), meaning: match[2]!, node });
    to = pos + node.nodeSize;
  });
  return from < 0 ? null : { from, to, rows };
}

export function readNotation(doc: Node): NotationRow[] {
  return (sectionOf(doc)?.rows ?? []).map(({ symbol, meaning }) => ({ symbol, meaning }));
}

const term = (meaning: string) => meaning.trim().replace(/\.+$/, "").replace(/\s+/g, " ").toLocaleLowerCase("hr");

/** One symbol with two meanings, or one meaning under two symbols. */
export function checkNotation(rows: readonly NotationRow[]): string[] {
  const bySymbol = new Map<string, Map<string, string>>();
  const byTerm = new Map<string, { meaning: string; symbols: Set<string> }>();
  for (const { symbol, meaning } of rows) {
    const key = term(meaning);
    if (key === "") continue;
    bySymbol.set(symbol, (bySymbol.get(symbol) ?? new Map()).set(key, meaning.trim()));
    const held = byTerm.get(key) ?? { meaning: meaning.trim(), symbols: new Set<string>() };
    held.symbols.add(symbol);
    byTerm.set(key, held);
  }
  return [
    ...[...bySymbol].filter(([, m]) => m.size > 1).map(([symbol, m]) => t.twoMeanings(symbol, [...m.values()])),
    ...[...byTerm.values()].filter((x) => x.symbols.size > 1).map((x) => t.twoSymbols(x.meaning, [...x.symbols])),
  ];
}

/** Writes the list into the work in one transaction; rows without a meaning are left out. An empty list removes it. */
export function writeNotation(tr: Transaction, rows: readonly NotationRow[]): boolean {
  const { heading, paragraph } = tr.doc.type.schema.nodes;
  if (!heading || !paragraph) return false;
  const section = sectionOf(tr.doc);
  const kept = [...(section?.rows ?? [])];
  const blocks = rows.filter((row) => row.meaning.trim() !== "").map((row) => {
    const meaning = row.meaning.trim().replace(/\s+/g, " ");
    // An unchanged row keeps its paragraph, with whatever formatting it was given.
    const at = kept.findIndex((old) => old.symbol === row.symbol && old.meaning === meaning);
    return at >= 0 ? kept.splice(at, 1)[0]!.node : paragraph.create(null, tr.doc.type.schema.text(`${row.symbol}: ${meaning}`));
  });
  if (section) {
    const body = section.from + tr.doc.nodeAt(section.from)!.nodeSize;
    if (blocks.length === 0) tr.delete(section.from, section.to);
    else if (body === section.to) return insertWorkPartBlocks(tr, body, blocks);
    else tr.replaceWith(body, section.to, blocks);
    return true;
  }
  if (blocks.length === 0) return true;
  const parts = workPartPositions(tr.doc);
  const pos = parts.acknowledgments?.to ?? parts.dedication?.to ?? parts.declaration?.to ?? frontStart(tr.doc);
  return insertWorkPartBlocks(tr, pos, [heading.create({ level: 2 }, tr.doc.type.schema.text(t.title)), ...blocks]);
}
