/**
 * Reader for the affix (.aff) and dictionary (.dic) text formats used by hr-dict.
 *
 * Written from the published description of the format only. No code or structure was
 * taken from Hunspell or any other copyleft spell checker; Hunspell was used solely as a
 * black-box oracle to compare outcomes.
 *
 * Only the features hr-dict uses are supported. Anything that would change which words are
 * accepted but is not implemented (compounding, NEEDAFFIX, FORBIDDENWORD, continuation
 * classes, unknown directives, ...) makes loading fail with a DictionaryFormatError, so a
 * future dictionary that starts to use it cannot pass unnoticed.
 */

export class DictionaryFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DictionaryFormatError";
  }
}

export type Flags = ReadonlySet<string>;

/** One character position of an affix condition: `null` matches any character. */
type CondPart = { neg: boolean; chars: string } | null;

export interface Affix {
  readonly flag: string;
  readonly prefix: boolean;
  readonly cross: boolean;
  readonly strip: string;
  readonly add: string;
  readonly cond: readonly CondPart[];
}

export interface AffData {
  readonly sfx: ReadonlyMap<string, readonly Affix[]>;
  readonly pfx: ReadonlyMap<string, readonly Affix[]>;
  readonly maxSfx: number;
  readonly maxPfx: number;
  readonly fullstrip: boolean;
  readonly keepcase: string | undefined;
  readonly nosuggest: string | undefined;
  /** Flags whose meaning is declared but not implemented; a root carrying one is rejected. */
  readonly unsupported: ReadonlyMap<string, string>;
  readonly breaks: readonly string[];
  readonly iconv: readonly (readonly [string, string])[];
  readonly rep: readonly (readonly [string, string])[];
  readonly key: readonly string[];
  readonly tryChars: string;
  parseFlags(field: string): Flags;
}

const UNSUPPORTED_FLAG_DIRECTIVES = new Set([
  "NEEDAFFIX", "CIRCUMFIX", "ONLYINCOMPOUND", "COMPOUNDFLAG", "COMPOUNDBEGIN", "COMPOUNDMIDDLE",
  "COMPOUNDEND", "COMPOUNDPERMITFLAG", "COMPOUNDFORBIDFLAG", "FORBIDDENWORD", "SUBSTANDARD", "WARN",
]);
const TABLES = new Set(["AF", "REP", "ICONV", "BREAK"]);
const NO_FLAGS: Flags = new Set();

export function conditionMatches(cond: readonly CondPart[], base: string, prefix: boolean): boolean {
  const n = cond.length;
  if (base.length < n) return false;
  const off = prefix ? 0 : base.length - n;
  for (let i = 0; i < n; i++) {
    const part = cond[i];
    if (part && part.chars.includes(base.charAt(off + i)) === part.neg) return false;
  }
  return true;
}

function parseCondition(src: string, line: number): CondPart[] {
  const parts: CondPart[] = [];
  for (let i = 0; i < src.length; i++) {
    const c = src.charAt(i);
    if (c === ".") parts.push(null);
    else if (c === "[") {
      const end = src.indexOf("]", i + 1);
      if (end < 0) throw new DictionaryFormatError(`.aff line ${line}: unterminated condition "${src}"`);
      const neg = src[i + 1] === "^";
      parts.push({ neg, chars: src.slice(i + (neg ? 2 : 1), end) });
      i = end;
    } else parts.push({ neg: false, chars: c });
  }
  return parts;
}

type FlagMode = "short" | "long" | "num" | "utf8";

function flagSplitter(mode: FlagMode): (s: string) => string[] {
  if (mode === "long") {
    return (s) => {
      if (s.length % 2) throw new DictionaryFormatError(`odd-length long flag field "${s}"`);
      return s.match(/../gsu) ?? [];
    };
  }
  if (mode === "num") return (s) => s.split(",").filter(Boolean);
  if (mode === "utf8") return (s) => Array.from(s);
  return (s) => s.split("");
}

export function parseAff(text: string): AffData {
  let mode: FlagMode = "short";
  let split = flagSplitter(mode);
  const aliases: Flags[] = [];
  const sfx = new Map<string, Affix[]>();
  const pfx = new Map<string, Affix[]>();
  const headers = new Map<string, { prefix: boolean; cross: boolean; left: number }>();
  const declared = new Map<string, string>();
  const tableSeen = new Set<string>();
  const breaks: string[] = [];
  const iconv: [string, string][] = [];
  const rep: [string, string][] = [];
  let fullstrip = false;
  let key: string[] = [];
  let tryChars = "";
  let maxSfx = 0;
  let maxPfx = 0;

  const lines = text.replace(/^﻿/u, "").split(/\r?\n/u);
  lines.forEach((raw, i) => {
    const line = i + 1;
    // Fields past f[0] are read only after need(n) has checked that they exist.
    const f = raw.trim().split(/\s+/u) as [string, string, string, string, string, ...string[]];
    const d = f[0];
    if (!d || d.startsWith("#")) return;
    const need = (n: number) => {
      if (f.length < n) throw new DictionaryFormatError(`.aff line ${line}: ${d} needs ${n - 1} fields`);
    };
    if (TABLES.has(d) && !tableSeen.has(d)) {
      tableSeen.add(d);
      need(2);
      if (!/^\d+$/u.test(f[1])) throw new DictionaryFormatError(`.aff line ${line}: ${d} count expected`);
      return;
    }
    switch (d) {
      case "SET":
        need(2);
        if (f[1].toUpperCase() !== "UTF-8") throw new DictionaryFormatError(`.aff line ${line}: only SET UTF-8 is supported`);
        return;
      case "FLAG":
        need(2);
        if (!["long", "num", "UTF-8"].includes(f[1])) throw new DictionaryFormatError(`.aff line ${line}: unknown FLAG ${f[1]}`);
        mode = f[1] === "UTF-8" ? "utf8" : (f[1] as FlagMode);
        split = flagSplitter(mode);
        return;
      case "FULLSTRIP":
        fullstrip = true;
        return;
      case "TRY":
        need(2);
        tryChars = f[1];
        return;
      case "KEY":
        need(2);
        key = f[1].split("|");
        return;
      case "WORDCHARS": // tokenizer hint only; the caller splits text into words
        return;
      case "AF":
        need(2);
        aliases.push(new Set(split(f[1])));
        return;
      case "REP":
      case "ICONV":
        need(3);
        (d === "REP" ? rep : iconv).push([f[1], f[2]]);
        return;
      case "BREAK":
        need(2);
        breaks.push(f[1]);
        return;
      case "KEEPCASE":
      case "NOSUGGEST":
        need(2);
        declared.set(d, f[1]);
        return;
      case "SFX":
      case "PFX": {
        need(4);
        const prefix = d === "PFX";
        const h = headers.get(d + f[1]);
        if (!h || h.left === 0) {
          if (h) throw new DictionaryFormatError(`.aff line ${line}: ${d} ${f[1]} has more rules than declared`);
          if (f[2] !== "Y" && f[2] !== "N") throw new DictionaryFormatError(`.aff line ${line}: cross-product Y/N expected`);
          if (!/^\d+$/u.test(f[3])) throw new DictionaryFormatError(`.aff line ${line}: rule count expected`);
          headers.set(d + f[1], { prefix, cross: f[2] === "Y", left: Number(f[3]) });
          return;
        }
        need(5);
        h.left--;
        const add = f[3] === "0" ? "" : f[3];
        if (add.includes("/")) throw new DictionaryFormatError(`.aff line ${line}: continuation classes are not supported`);
        const affix: Affix = {
          flag: f[1], prefix, cross: h.cross, strip: f[2] === "0" ? "" : f[2], add, cond: parseCondition(f[4], line),
        };
        const map = prefix ? pfx : sfx;
        const list = map.get(add);
        if (list) list.push(affix);
        else map.set(add, [affix]);
        if (prefix) maxPfx = Math.max(maxPfx, add.length);
        else maxSfx = Math.max(maxSfx, add.length);
        return;
      }
      default:
        if (UNSUPPORTED_FLAG_DIRECTIVES.has(d)) {
          need(2);
          declared.set(d, f[1]);
          return;
        }
        throw new DictionaryFormatError(`.aff line ${line}: unsupported directive ${d}`);
    }
  });

  for (const [name, h] of headers) {
    if (h.left !== 0) throw new DictionaryFormatError(`${name}: fewer rules than declared`);
  }
  const one = (name: string) => {
    const v = declared.get(name);
    return v === undefined ? undefined : split(v)[0];
  };
  const unsupported = new Map<string, string>();
  for (const [name, v] of declared) {
    const first = split(v)[0];
    if (first !== undefined && UNSUPPORTED_FLAG_DIRECTIVES.has(name)) unsupported.set(first, name);
  }
  const parseFlags = (field: string): Flags => {
    if (field === "") return NO_FLAGS;
    if (aliases.length && /^\d+$/u.test(field)) {
      const set = aliases[Number(field) - 1];
      if (!set) throw new DictionaryFormatError(`unknown flag alias ${field}`);
      return set;
    }
    return new Set(split(field));
  };
  return {
    sfx, pfx, maxSfx, maxPfx, fullstrip, keepcase: one("KEEPCASE"), nosuggest: one("NOSUGGEST"), unsupported,
    breaks, iconv, rep, key, tryChars, parseFlags,
  };
}

/** Parses .dic text into word -> list of flag sets (homonyms keep separate sets). */
export function parseDic(text: string, aff: AffData, into: Map<string, Flags[]>): void {
  const lines = text.replace(/^﻿/u, "").split(/\r?\n/u);
  let start = 0;
  if (/^\s*\d+\s*$/u.test(lines[0] ?? "")) start = 1;
  for (let i = start; i < lines.length; i++) {
    const entry = (lines[i] ?? "").trim().split(/[\t ]/u)[0];
    if (!entry) continue;
    const slash = entry.indexOf("/", 1);
    const word = slash < 0 ? entry : entry.slice(0, slash);
    const flags = slash < 0 ? NO_FLAGS : aff.parseFlags(entry.slice(slash + 1));
    for (const flag of flags) {
      const directive = aff.unsupported.get(flag);
      if (directive) throw new DictionaryFormatError(`.dic line ${i + 1}: "${word}" uses ${directive}, which is not supported`);
    }
    const list = into.get(word);
    if (list) list.push(flags);
    else into.set(word, [flags]);
  }
}
