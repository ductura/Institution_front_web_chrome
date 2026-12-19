/**
 * Spell checker over hr-dict (.aff/.dic), in plain JavaScript (no WebAssembly, so it runs
 * under the page Content-Security-Policy). Clean-room implementation; see aff.ts.
 */
import { type Affix, type AffData, type Flags, conditionMatches, parseAff, parseDic } from "./aff.ts";
import { suggestFor } from "./suggest.ts";

export { DictionaryFormatError } from "./aff.ts";
/** Our own additions to hr-dict (LEKTA-PRAVOPIS-DOPUNE), for checkers that load the dictionary. */
export { dodajDopune, HR_DOPUNE } from "../dopune.ts";

export interface SpellEngine {
  /** True when the word is correct. Never throws. */
  spell(word: string): boolean;
  /** Ranked corrections (at most 15) for a word. Never throws. */
  suggest(word: string): string[];
  /** Adds a word with no affix flags (accepted as written, plus the usual capitalisation). */
  addWord(word: string): void;
}

/** Predicate over the flags of a dictionary root that produced a word. */
export type RootFilter = (flags: Flags) => boolean;
type Roots = (stem: string) => readonly Flags[] | undefined;

/** Words longer than this are rejected without lookup (bounds the work per word). */
export const MAX_WORD_LENGTH = 100;
const MAX_BREAK_DEPTH = 10;
const NUMBER = /^\d+(?:[.,-]\d+)*$/u;

export type CapType = "none" | "lower" | "init" | "all" | "mixedInit" | "mixed";

export function capType(w: string): CapType {
  const lower = w.toLowerCase();
  const upper = w.toUpperCase();
  if (lower === upper) return "none";
  if (w === lower) return "lower";
  if (w === upper) return "all";
  const first = w.charAt(0);
  const rest = w.slice(1);
  if (first !== first.toLowerCase()) return rest === rest.toLowerCase() ? "init" : "mixedInit";
  return "mixed";
}

export function capitalize(w: string): string {
  return w.charAt(0).toUpperCase() + w.slice(1);
}

function applyTable(table: readonly (readonly [string, string])[], w: string): string {
  if (!table.length) return w;
  let out = "";
  for (let i = 0; i < w.length; ) {
    let best: readonly [string, string] | undefined;
    for (const pair of table) {
      if ((!best || pair[0].length > best[0].length) && w.startsWith(pair[0], i)) best = pair;
    }
    if (best) {
      out += best[1];
      i += best[0].length;
    } else out += w[i++];
  }
  return out;
}

export class Speller implements SpellEngine {
  readonly aff: AffData;
  readonly roots = new Map<string, Flags[]>();
  /** Roots of the .dic itself: a supplement may never add to them (see addRoot). */
  private readonly dictionaryRoots: ReadonlySet<string>;
  private affixFlags: ReadonlySet<string> | undefined;
  /** Roots that are not all-lowercase, keyed by their lowercase form (for ALL-CAPS input). */
  private readonly folded = new Map<string, Flags[]>();

  constructor(affText: string, dicText: string) {
    this.aff = parseAff(affText);
    parseDic(dicText, this.aff, this.roots);
    this.dictionaryRoots = new Set(this.roots.keys());
    for (const [word, list] of this.roots) this.indexFolded(word, list, true);
  }

  private indexFolded(word: string, list: readonly Flags[], first: boolean): void {
    const lower = word.toLowerCase();
    if (lower === word) return;
    // Observed oracle behaviour: for a root written in capitals only its first entry counts
    // when the input is folded (UNICEF/397 gives UNICEF-A, UNICEF/402 does not give UNICEF-OVA).
    if (capType(word) === "all") {
      if (!first) return;
      list = list.slice(0, 1);
    }
    const have = this.folded.get(lower);
    if (have) have.push(...list);
    else this.folded.set(lower, [...list]);
  }

  addWord(word: string): void {
    const w = String(word ?? "").normalize("NFC");
    if (!w) return;
    const flags: Flags = new Set();
    const list = this.roots.get(w);
    if (list) list.push(flags);
    else this.roots.set(w, [flags]);
    this.indexFolded(w, [flags], !list);
  }

  /**
   * Adds a root from our own supplement, written as in the .dic: `word` or `word/FLAGS`, with the
   * flags of this .aff (FLAG and AF aliases included), so the word inflects like its dictionary model.
   * A supplement only adds words: it never changes a verdict of the dictionary. So a root the
   * dictionary already has (in any letter case), a word it already accepts (an inflected form), a
   * repeated root and any flag without an affix rule (KEEPCASE, FORBIDDENWORD, NEEDAFFIX,
   * compounding...) are refused. Returns null when the root was
   * added, otherwise the reason it was not. Never throws.
   */
  addRoot(entry: string): string | null {
    const e = String(entry ?? "");
    if (e !== e.normalize("NFC")) return "nije NFC";
    const slash = e.indexOf("/");
    const word = (slash < 0 ? e : e.slice(0, slash)).trim();
    const field = slash < 0 ? "" : e.slice(slash + 1).trim();
    if (!word || /\s/.test(word)) return "nije jedna riječ";
    if (word.length > MAX_WORD_LENGTH) return "preduga riječ";
    if (this.roots.has(word) || this.dictionaryRoots.has(word.toLowerCase()) || this.folded.has(word.toLowerCase())) {
      return "riječ već postoji";
    }
    if (this.spell(word)) return "rječnik već prihvaća riječ";
    let flags: Flags;
    try {
      flags = this.aff.parseFlags(field);
    } catch {
      return "neispravne zastavice";
    }
    if (field && flags.size === 0) return "neispravne zastavice";
    this.affixFlags ??= new Set(
      [...this.aff.sfx.values(), ...this.aff.pfx.values()].flatMap((rules) => rules.map((r) => r.flag)),
    );
    for (const f of flags) if (!this.affixFlags.has(f)) return `zastavica ${f} nema pravilo nastavka`;
    this.roots.set(word, [flags]);
    this.indexFolded(word, [flags], true);
    return null;
  }

  private stripGroups: Map<string, [string, Affix[]][]> | undefined;

  /** Suffix rules that add `ending`, grouped by the letters they strip. */
  private sfxByStrip(ending: string): [string, Affix[]][] | undefined {
    if (!this.stripGroups) {
      this.stripGroups = new Map();
      for (const [add, rules] of this.aff.sfx) {
        const map = new Map<string, Affix[]>();
        for (const r of rules) {
          const list = map.get(r.strip);
          if (list) list.push(r);
          else map.set(r.strip, [r]);
        }
        this.stripGroups.set(add, [...map]);
      }
    }
    return this.stripGroups.get(ending);
  }

  /** True when some root accepted by `ok` produces `word` (as is, or through affixes). */
  produces(word: string, roots: Roots, ok: RootFilter): boolean {
    const hit = (stem: string, need: (f: Flags) => boolean) => {
      const list = roots(stem);
      return !!list && list.some((f) => need(f) && ok(f));
    };
    if (hit(word, () => true)) return true;
    const { pfx, maxSfx, maxPfx, fullstrip } = this.aff;
    const min = fullstrip ? 0 : 1;
    const suffixed = (w: string, pre: Affix | undefined): boolean => {
      for (let k = Math.min(maxSfx, w.length - min); k >= 0; k--) {
        const groups = this.sfxByStrip(w.slice(w.length - k));
        if (!groups) continue;
        const stem = w.slice(0, w.length - k);
        // Rules that strip the same letters share one base: look its root up once.
        for (const [strip, rules] of groups) {
          const base = stem + strip;
          const list = roots(base);
          if (!list) continue;
          for (const r of rules) {
            if (pre && !r.cross) continue;
            if (!conditionMatches(r.cond, base, false)) continue;
            if (pre && !conditionMatches(pre.cond, base, true)) continue;
            if (list.some((f) => f.has(r.flag) && (!pre || f.has(pre.flag)) && ok(f))) return true;
          }
        }
      }
      return false;
    };
    if (suffixed(word, undefined)) return true;
    for (let k = Math.min(maxPfx, word.length - min); k >= 0; k--) {
      const rules = pfx.get(word.slice(0, k));
      if (!rules) continue;
      const rest = word.slice(k);
      for (const p of rules) {
        const base = p.strip + rest;
        if (conditionMatches(p.cond, base, true) && hit(base, (f) => f.has(p.flag))) return true;
        if (p.cross && suffixed(base, p)) return true;
      }
    }
    return false;
  }

  private readonly ownRoots: Roots = (s) => this.roots.get(s);
  private readonly foldedRoots: Roots = (s) => {
    const a = this.roots.get(s);
    const b = this.folded.get(s);
    return a && b ? [...a, ...b] : (a ?? b);
  };

  /** Applies the capitalisation rules: exact form, then lowercase / folded forms. */
  accepts(w: string, ok: RootFilter): boolean {
    if (this.produces(w, this.ownRoots, ok)) return true;
    const keep = this.aff.keepcase;
    const okFolded: RootFilter = (f) => (keep === undefined || !f.has(keep)) && ok(f);
    const t = capType(w);
    if (t === "init") return this.produces(w.toLowerCase(), this.ownRoots, okFolded);
    if (t === "all") return this.produces(w.toLowerCase(), this.foldedRoots, okFolded);
    return false;
  }

  /** Word-level check without trailing-dot handling (used for BREAK parts too). */
  checkCore(w: string, ok: RootFilter, depth = 0): boolean {
    if (NUMBER.test(w) || this.accepts(w, ok)) return true;
    if (depth >= MAX_BREAK_DEPTH) return false;
    // An all-caps word is split in its lowercase and capitalised spellings, not as written.
    if (capType(w) === "all") {
      const lower = w.toLowerCase();
      return this.splits(lower, ok, depth) || this.splits(capitalize(lower), ok, depth);
    }
    return this.splits(w, ok, depth);
  }

  /** BREAK: remove an anchored pattern or split at the first inner occurrence; every part must pass. */
  private splits(w: string, ok: RootFilter, depth: number): boolean {
    for (const b of this.aff.breaks) {
      if (b.length > 1 && b.startsWith("^")) {
        const s = b.slice(1);
        if (w.length > s.length && w.startsWith(s) && this.checkWord(w.slice(s.length), ok, depth + 1)) return true;
      } else if (b.length > 1 && b.endsWith("$")) {
        const s = b.slice(0, -1);
        if (w.length > s.length && w.endsWith(s) && this.checkWord(w.slice(0, -s.length), ok, depth + 1)) return true;
      } else {
        const i = w.indexOf(b);
        if (i > 0 && i + b.length < w.length
          && this.checkWord(w.slice(0, i), ok, depth + 1) && this.checkWord(w.slice(i + b.length), ok, depth + 1)) return true;
      }
    }
    return false;
  }

  /** Input conversion, as applied before every check. */
  normalize(word: string): string {
    // NFC first (the previous engine wrapper normalised every input), then leading spaces only:
    // trailing whitespace makes a word incorrect.
    return applyTable(this.aff.iconv, String(word ?? "").normalize("NFC").replace(/^ +/u, ""));
  }

  check(word: string, ok: RootFilter): boolean {
    const w = this.normalize(word);
    if (w.length > MAX_WORD_LENGTH) return false;
    return this.checkWord(w, ok, 0);
  }

  /** Trailing dots are dropped (an all-dots word or part is correct); the word with one dot is also tried. */
  private checkWord(word: string, ok: RootFilter, depth: number): boolean {
    // BREAK parts get the same leading-space trim as the whole input.
    const w = depth > 0 ? word.replace(/^ +/u, "") : word;
    const core = w.replace(/\.+$/u, "");
    if (!core) return true;
    // The retry with one dot is a plain lookup: no further BREAK splitting.
    return this.checkCore(core, ok, depth) || (core !== w && this.checkCore(core + ".", ok, MAX_BREAK_DEPTH));
  }

  spell(word: string): boolean {
    try {
      return this.check(word, () => true);
    } catch {
      return false;
    }
  }

  suggest(word: string): string[] {
    try {
      return suggestFor(this, word);
    } catch {
      return [];
    }
  }

  private ruleIndex: { sfx: Map<string, Affix[]>; pfx: Map<string, Affix[]> } | undefined;
  private readonly rulesFor = new WeakMap<Flags, { sfx: Affix[]; pfx: Affix[] }>();

  /** The suffix and prefix rules a flag set can use, in the order of the .aff file. */
  private rulesOf(flags: Flags): { sfx: Affix[]; pfx: Affix[] } {
    let hit = this.rulesFor.get(flags);
    if (hit) return hit;
    if (!this.ruleIndex) {
      const byFlag = (table: ReadonlyMap<string, readonly Affix[]>) => {
        const map = new Map<string, Affix[]>();
        for (const rules of table.values()) {
          for (const r of rules) {
            const list = map.get(r.flag);
            if (list) list.push(r);
            else map.set(r.flag, [r]);
          }
        }
        return map;
      };
      this.ruleIndex = { sfx: byFlag(this.aff.sfx), pfx: byFlag(this.aff.pfx) };
    }
    const pick = (table: ReadonlyMap<string, readonly Affix[]>, byFlag: Map<string, Affix[]>) => {
      const own = new Set<Affix>();
      for (const f of flags) for (const r of byFlag.get(f) ?? []) own.add(r);
      if (own.size === 0) return [];
      // Keep the file order, so results do not depend on the order of the flags.
      const out: Affix[] = [];
      for (const rules of table.values()) for (const r of rules) if (own.has(r)) out.push(r);
      return out;
    };
    hit = { sfx: pick(this.aff.sfx, this.ruleIndex.sfx), pfx: pick(this.aff.pfx, this.ruleIndex.pfx) };
    this.rulesFor.set(flags, hit);
    return hit;
  }

  /** Every form a root produces through its affix flags (used by tests and suggestions). */
  expand(root: string, flags: Flags): string[] {
    const out = [root];
    const rules = this.rulesOf(flags);
    const prefixes: Affix[] = [];
    for (const p of rules.pfx) {
      if (!root.startsWith(p.strip) || !conditionMatches(p.cond, root, true)) continue;
      const rest = root.slice(p.strip.length);
      if (!rest && !this.aff.fullstrip) continue;
      out.push(p.add + rest);
      prefixes.push(p);
    }
    for (const r of rules.sfx) {
      if (!root.endsWith(r.strip) || !conditionMatches(r.cond, root, false)) continue;
      const stem = root.slice(0, root.length - r.strip.length);
      if (!stem && !this.aff.fullstrip) continue;
      out.push(stem + r.add);
      for (const p of prefixes) if (r.cross && p.cross) out.push(p.add + root.slice(p.strip.length, root.length - r.strip.length) + r.add);
    }
    return out;
  }
}

export function createSpellEngine(aff: string | Uint8Array, dic: string | Uint8Array): Speller {
  const text = (x: string | Uint8Array) => (typeof x === "string" ? x : new TextDecoder("utf-8").decode(x));
  return new Speller(text(aff), text(dic));
}
