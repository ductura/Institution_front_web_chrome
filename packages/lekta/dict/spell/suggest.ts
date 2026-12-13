/**
 * Suggestions for a misspelled word. Own design (clean-room): candidates come from the REP
 * table, single edits over the TRY alphabet and KEY neighbours, splitting into two words and,
 * for harder cases, a scan of dictionary roots by shared letter pairs whose inflected forms
 * are then ranked by a weighted edit distance.
 */
import type { Flags } from "./aff.ts";
import { type Speller, MAX_WORD_LENGTH, capType, capitalize } from "./engine.ts";

export const MAX_SUGGESTIONS = 15;
const ROOT_SHORTLIST = 250;
/** How many far-off forms are kept for words that have no closer candidate. */
const SPARE = 5;

/** Letters that writers commonly confuse in Croatian (diacritics typed without marks). */
const CLOSE: Record<string, string> = { c: "čć", č: "cć", ć: "cč", s: "š", š: "s", z: "ž", ž: "z", d: "đ", đ: "d" };

/** Letter codes below this get a flat lookup table; rarer letters fall back to the map. */
const FLAT = 0x180;
const COSTS = [1, 0.4, 0.8];

interface CostTable {
  readonly flat: Uint8Array;
  readonly rest: Map<number, number>;
}

const costTables = new WeakMap<readonly string[], CostTable>();

/** Costs below 1 for letter pairs: diacritic look-alikes 0.4, keyboard neighbours 0.8. */
function costTable(keys: readonly string[]): CostTable {
  let table = costTables.get(keys);
  if (table) return table;
  const flat = new Uint8Array(FLAT * FLAT);
  const rest = new Map<number, number>();
  const set = (x: string, y: string, cost: number) => {
    const a = x.codePointAt(0)!;
    const b = y.codePointAt(0)!;
    if (a < FLAT && b < FLAT) flat[a * FLAT + b] = COSTS.indexOf(cost);
    else rest.set((a << 16) | b, cost);
  };
  for (const row of keys) {
    for (let i = 0; i + 1 < row.length; i++) {
      set(row[i]!, row[i + 1]!, 0.8);
      set(row[i + 1]!, row[i]!, 0.8);
    }
  }
  for (const [x, ys] of Object.entries(CLOSE)) for (const y of ys) set(x, y, 0.4);
  table = { flat, rest };
  costTables.set(keys, table);
  return table;
}

function swapCost(table: CostTable, x: number, y: number): number {
  if (x < FLAT && y < FLAT) return COSTS[table.flat[x * FLAT + y]!]!;
  return table.rest.get((x << 16) | y) ?? 1;
}

let rows: [Float64Array, Float64Array, Float64Array] = [new Float64Array(0), new Float64Array(0), new Float64Array(0)];

/**
 * Optimal-string-alignment distance with cheaper diacritic and keyboard-neighbour swaps.
 * With `bound`, gives up early and returns Infinity once the distance must exceed it.
 */
export function distance(a: string, b: string, keys: readonly string[] = [], bound = Infinity): number {
  const table = costTable(keys);
  const n = a.length;
  const m = b.length;
  // Every insertion or deletion costs 1, so the length gap alone is a lower bound.
  if (Math.abs(n - m) > bound) return Infinity;
  if (rows[0].length <= m) rows = [new Float64Array(m + 1), new Float64Array(m + 1), new Float64Array(m + 1)];
  let [prev2, prev, cur] = rows;
  for (let j = 0; j <= m; j++) prev[j] = j;
  let low = 0;
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let rowLow = i;
    const x = a.charCodeAt(i - 1);
    const x2 = i > 1 ? a.charCodeAt(i - 2) : -1;
    for (let j = 1; j <= m; j++) {
      const y = b.charCodeAt(j - 1);
      const sub = x === y ? 0 : swapCost(table, x, y);
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + sub);
      if (i > 1 && j > 1 && x === b.charCodeAt(j - 2) && x2 === y) v = Math.min(v, prev2[j - 2]! + 0.6);
      cur[j] = v;
      if (v < rowLow) rowLow = v;
    }
    // Later cells build on the last two rows only (transpositions reach back two rows).
    if (Math.min(rowLow, low) > bound) return Infinity;
    low = rowLow;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return prev[m]!;
}

function pairs(w: string, end = true): Set<string> {
  const s = new Set<string>();
  const x = end ? `<${w}>` : `<${w}`;
  for (let i = 0; i + 1 < x.length; i++) s.add(x.slice(i, i + 2));
  return s;
}

interface PairIndex {
  readonly roots: readonly string[];
  readonly byPair: ReadonlyMap<string, readonly number[]>;
}

const indexes = new WeakMap<Speller, { size: number; index: PairIndex }>();

/** Letter-pair index over the roots, built on first use and rebuilt after addWord. */
function pairIndex(sp: Speller): PairIndex {
  const cached = indexes.get(sp);
  if (cached && cached.size === sp.roots.size) return cached.index;
  const roots = [...sp.roots.keys()];
  const byPair = new Map<string, number[]>();
  roots.forEach((root, id) => {
    // Roots take suffixes, so their end is not marked.
    for (const p of pairs(root.toLowerCase(), false)) {
      const list = byPair.get(p);
      if (list) list.push(id);
      else byPair.set(p, [id]);
    }
  });
  const index = { roots, byPair };
  indexes.set(sp, { size: sp.roots.size, index });
  return index;
}

function edits(w: string, sp: Speller): string[] {
  const { tryChars, key } = sp.aff;
  const out: string[] = [];
  for (let i = 0; i < w.length; i++) {
    const c = w.charAt(i);
    for (const d of CLOSE[c] ?? "") out.push(w.slice(0, i) + d + w.slice(i + 1));
    for (const row of key) {
      const j = row.indexOf(c);
      if (j < 0) continue;
      for (const d of [row[j - 1], row[j + 1]]) if (d) out.push(w.slice(0, i) + d + w.slice(i + 1));
    }
  }
  for (let i = 0; i + 1 < w.length; i++) out.push(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2));
  for (let i = 0; i < w.length; i++) out.push(w.slice(0, i) + w.slice(i + 1));
  for (let i = 0; i <= w.length; i++) for (const c of tryChars) out.push(w.slice(0, i) + c + w.slice(i));
  for (let i = 0; i < w.length; i++) for (const c of tryChars) if (c !== w[i]) out.push(w.slice(0, i) + c + w.slice(i + 1));
  return out;
}

function replacements(w: string, rep: readonly (readonly [string, string])[]): string[] {
  const out: string[] = [];
  for (const [from, to] of rep) {
    const start = from.startsWith("^");
    const end = from.endsWith("$") && from.length > 1;
    const pat = from.slice(start ? 1 : 0, end ? -1 : undefined);
    const repl = to.replace(/_/gu, " ");
    if (!pat) continue;
    for (let i = w.indexOf(pat); i >= 0; i = w.indexOf(pat, i + 1)) {
      if ((start && i !== 0) || (end && i + pat.length !== w.length)) continue;
      out.push(w.slice(0, i) + repl + w.slice(i + pat.length));
    }
  }
  return out;
}

export function suggestFor(sp: Speller, word: string): string[] {
  const input = sp.normalize(word);
  if (!input || input.length > MAX_WORD_LENGTH) return [];
  const t = capType(input);
  // Every cased input is searched in lowercase; the casing is put back on the results.
  const w = t === "none" || t === "lower" ? input : input.toLowerCase();
  const nosug = sp.aff.nosuggest;
  const ok = (f: Flags) => nosug === undefined || !f.has(nosug);
  const good = (c: string) => c.split(" ").every((part) => part !== "" && sp.accepts(part, ok));

  const found = new Map<string, number>();
  const fixed = new Set<string>();
  const offer = (c: string, cost: number) => {
    if (c === input) return;
    const have = found.get(c);
    if ((have === undefined || cost < have) && good(c)) found.set(c, cost);
  };
  const keys = sp.aff.key;
  // Distance on lowercase; a candidate that brings in capitals costs a little more.
  const cost = (c: string) => {
    const lc = c.toLowerCase();
    return distance(w, lc, keys) + (lc === c ? 0 : 0.15);
  };

  if (w !== input) offer(w, 0);
  for (const c of [capitalize(w), w.toUpperCase()]) offer(c, 0.1);
  for (const c of replacements(w, sp.aff.rep)) offer(c, Math.min(cost(c), 0.5));
  // Two letters swapped across a gap (lorom -> rolom) count as one slip, not two substitutions.
  for (let i = 0; i < w.length; i++) {
    for (let j = i + 2; j < w.length; j++) {
      if (w[i] === w[j]) continue;
      const c = w.slice(0, i) + w[j] + w.slice(i + 1, j) + w[i] + w.slice(j + 1);
      if (sp.accepts(c, ok)) offer(c, Math.min(cost(c), 0.9));
    }
  }
  const seen = new Set<string>();
  for (const c of edits(w, sp)) {
    if (seen.has(c)) continue;
    seen.add(c);
    if (sp.accepts(c, ok)) offer(c, cost(c));
  }
  for (let i = 1; i < w.length; i++) {
    const a = w.slice(0, i);
    const b = w.slice(i);
    if (!sp.accepts(a, ok) || !sp.accepts(b, ok)) continue;
    if (t === "mixed" || t === "mixedInit") {
      // Mixed casing reads as two words run together: keep the first letter, capitalise the second word.
      const pair = `${t === "mixedInit" ? capitalize(a) : a} ${capitalize(b)}`;
      fixed.add(pair);
      offer(pair, 0.5);
    } else offer(`${a} ${b}`, 1.2);
  }

  // Dictionary scan: shortlist roots by shared letter pairs, then rank their forms.
  const index = pairIndex(sp);
  const lw = w.length;
  const common = new Uint16Array(index.roots.length);
  const touched: number[] = [];
  for (const p of pairs(w, false)) {
    for (const id of index.byPair.get(p) ?? []) {
      if (common[id]!++ === 0) touched.push(id);
    }
  }
  const scored: [number, number][] = [];
  for (const id of touched) {
    // Suffixes make forms longer than roots: a shorter root is cheaper than a longer one.
    const gap = index.roots[id]!.length - lw;
    if (gap <= 3 && gap >= -6) scored.push([common[id]! - (gap > 0 ? gap : -gap / 3) * 0.5, id]);
  }
  scored.sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  scored.length = Math.min(scored.length, ROOT_SHORTLIST);
  const limit = Math.max(2, lw / 3);
  // Nearest forms beyond the limit, offered only when nothing closer was found.
  const spare: [number, string][] = [];
  for (const [, id] of scored) {
    const root = index.roots[id]!;
    for (const flags of sp.roots.get(root) ?? []) {
      if (!ok(flags)) continue;
      for (const form of sp.expand(root, flags)) {
        // Exact distance matters only up to the limit or, once spares are full, the worst spare.
        const bound = spare.length < SPARE ? Infinity : Math.max(limit, spare[spare.length - 1]![0]);
        const d = distance(w, form.toLowerCase(), keys, bound);
        if (d <= limit) {
          if (!found.has(form)) offer(form, d + 0.05);
        } else if (spare.length < SPARE || d < spare[spare.length - 1]![0]) {
          spare.push([d, form]);
          spare.sort((x, y) => x[0] - y[0]);
          spare.length = Math.min(spare.length, SPARE);
        }
      }
    }
  }

  if (found.size === 0) for (const [d, form] of spare) offer(form, d + 0.05);
  const ranked = [...found].sort((a, b) => a[1] - b[1]).map(([c]) => c);
  const out: string[] = [];
  for (const c of ranked) {
    const shaped = fixed.has(c) ? c : t === "all" ? c.toUpperCase() : t === "init" || t === "mixedInit" ? capitalize(c) : c;
    // Every suggestion must pass the same check as spell() (ICONV can make a root unreachable).
    // Only when the re-cased form is rejected (KEEPCASE: KG -> kg, DB -> dB) is the form as
    // written in the dictionary offered instead; a correct re-cased input is never "fixed".
    const passes = (s: string) => s.split(" ").every((part) => sp.check(part, ok));
    const pick = passes(shaped) ? shaped : c !== shaped && passes(c) ? c : input;
    if (pick === input || out.includes(pick)) continue;
    out.push(pick);
    if (out.length >= MAX_SUGGESTIONS) break;
  }
  return out;
}
