/**
 * "Uvoz literature" (INVENTAR-editor §2.2 app.js): BibTeX, RIS, CSL JSON and EndNote XML become
 * document sources. A record that cannot satisfy the document schema for its
 * type, and a possible double that says something else than the source it repeats, are held for the
 * student's decision (ED-POB-28); only an exact double is passed over.
 */
import { MAX_DOCUMENT_SOURCES } from "@/domain/document/schema";
import { validateSources } from "@/domain/document/validate-sources";
import type { ValidationError } from "@/domain/document/validate";
import { endNoteToCsl } from "../import/endnote";
import { parseCslJson } from "../import/parse-csl";
import { compareSources, findTwin, known } from "./duplicates";
import { decodeLatex } from "./lekta-latex.mjs";
import type { HeldRecord } from "./source-held";

export type Author = { kind: "person"; family: string; given: string } | { kind: "organization"; name: string };
export type RefRecord = Record<string, unknown> & { type: string; authors: Author[]; year?: number; title?: string };

const clean = (v: string) => v.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();

function person(text: string): Author | null {
  const t = clean(text);
  if (!t) return null;
  if (t.includes(",")) {
    const [family = "", given = ""] = t.split(",", 2).map((x) => x.trim());
    return family ? { kind: "person", family, given } : null;
  }
  const words = t.split(" ");
  return words.length === 1 ? { kind: "organization", name: t }
    : { kind: "person", family: words[words.length - 1]!, given: words.slice(0, -1).join(" ") };
}

function year(text: string | undefined): number | undefined {
  const m = /\b(1\d{3}|20\d{2})\b/.exec(text ?? "");
  return m ? Number(m[1]) : undefined;
}

// ── BibTeX ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Most characters one value may grow to, and all `@string` uses of one file together (macros can double each other). */
const MAX_VALUE = 100_000;
const MAX_EXPANDED = 4_000_000;

type Entry = { kind: string; fields: Record<string, string>; broken: boolean };

/** A line that opens the next entry: what is still open above it was never closed. */
const NEXT_ENTRY = /\n[ \t]*@[A-Za-z]+[ \t]*[{(]/y;

/**
 * The end of the group opened at `open` by `{`, `(` or `"`: the index of its closer, braces nested inside it
 * counted and `\x` taken as one character. `-1` when it is never closed.
 */
function closerOf(s: string, open: number): number {
  const close = s[open] === "{" ? "}" : s[open] === "(" ? ")" : '"';
  let depth = 0;
  for (let i = open + 1; i < s.length; i += 1) {
    const c = s[i]!;
    if (c === "\\") i += 1;
    else if (c === close && depth === 0) return i;
    else if (c === "{") depth += 1;
    else if (c === "}") depth -= 1;
    else if (c === "\n") {
      NEXT_ENTRY.lastIndex = i;
      if (NEXT_ENTRY.test(s)) return -1;
    }
  }
  return -1;
}

/** The entries of a .bib text with their values still in LaTeX; `@string` macros are put in, comments left out. */
function bibEntries(text: string): Entry[] {
  const out: Entry[] = [];
  // `null`: a macro that grew too long; an entry that uses it is broken.
  const macros = new Map<string, string | null>();
  let budget = MAX_EXPANDED;
  const opener = /@([A-Za-z]+)\s*([{(])/g;
  const space = /[\s,]*/y;
  const name = /([^\s,=#{}()"]+)\s*=/y;
  const bare = /[^\s,#{}()"=]+/y;
  const gap = /\s*/y;
  let i = 0;
  const skip = (pattern: RegExp) => {
    pattern.lastIndex = i;
    const m = pattern.exec(text);
    if (m) i = pattern.lastIndex;
    return m;
  };
  for (;;) {
    opener.lastIndex = i;
    const head = opener.exec(text);
    if (!head) return out;
    const kind = head[1]!.toLowerCase();
    const open = opener.lastIndex - 1;
    const close = head[2] === "{" ? "}" : ")";
    i = open + 1;
    if (kind === "comment" || kind === "preamble") {
      const end = closerOf(text, open);
      if (end >= 0) i = end + 1;
      continue;
    }
    const entry: Entry = { kind, fields: {}, broken: false };
    let closed = false;
    if (kind !== "string") {
      // The citation key: everything up to the first comma (or the end of an entry that has no field).
      while (i < text.length && text[i] !== "," && text[i] !== close && text[i] !== "\n") i += 1;
    }
    while (i < text.length) {
      skip(space);
      if (text[i] === close) { i += 1; closed = true; break; }
      if (text[i] === "@") break;
      const field = skip(name)?.[1]?.toLowerCase();
      if (field === undefined) {
        // Not `name =`: step over it, a whole group at once.
        const end = text[i] === "{" || text[i] === '"' ? closerOf(text, i) : i;
        if (end < 0) break;
        i = end + 1;
        continue;
      }
      let value = "";
      let unclosed = false;
      for (;;) {
        skip(gap);
        if (text[i] === "{" || text[i] === '"') {
          const end = closerOf(text, i);
          if (end < 0) { unclosed = true; i += 1; break; }
          value += text.slice(i + 1, end);
          i = end + 1;
        } else {
          const word = skip(bare)?.[0];
          if (word === undefined) break;
          const macro = macros.get(word.toLowerCase());
          if (macro === undefined) value += word;
          else if (macro === null || macro.length > budget) entry.broken = true;
          else { budget -= macro.length; value += macro; }
        }
        if (value.length > MAX_VALUE) { value = ""; entry.broken = true; }
        skip(gap);
        if (text[i] !== "#") break;
        i += 1;
      }
      if (unclosed) break;
      if (kind === "string") macros.set(field, entry.broken ? null : value);
      else entry.fields[field] = value;
    }
    // An entry that is never closed is still one record, so that it is counted as not imported.
    if (kind !== "string") out.push(closed ? entry : { ...entry, broken: true });
  }
}

/** The entry type of every record of `parseBibtex`, in the same order; a `misc` entry by the name it gives itself. */
export const bibKinds = (text: string): string[] =>
  bibEntries(text).map(({ kind, fields }) => (kind === "misc" && String(fields.entrysubtype ?? "").replace(/[{}"]/g, "")) || kind);

const SYMBOLS: Readonly<Record<string, string>> = { textbackslash: "\\", textasciitilde: "~", textasciicircum: "^" };
const LETTERS = new Set(["dj", "DJ", "o", "O", "l", "L", "ss", "ae", "AE", "oe", "OE", "aa", "AA"]);
const FORMATTING = /^(?:text(?:it|bf|sc|rm|sf|tt|up|sl|normal)?|emph|mbox|url|it|bf|sc|em|rm|protect)$/;
/** An accent (`\'e`, `\v{c}`, `\"{\i}`), a command word, or an escaped character; braces and ties last. */
const TEX = /\\(['"`^~=.]|[vcHu](?![A-Za-z]))\s*(?:\{\s*\\?([A-Za-z])\s*\}|\\?([A-Za-z]))|\\([A-Za-z]+)(?:\{\}|[ \t\r\n]+)?|\\([\s\S])|([{}])|(~)/g;

/** A LaTeX value as plain text: escaped characters stay, grouping braces go. */
function plain(tex: string): string {
  return tex.replace(TEX, (_all, accent: string | undefined, braced: string | undefined, loose: string | undefined,
    command: string | undefined, escaped: string | undefined, brace: string | undefined) => {
    if (accent !== undefined) return decodeLatex(`\\${accent}{${braced ?? loose}}`);
    if (command !== undefined) {
      if (Object.hasOwn(SYMBOLS, command)) return SYMBOLS[command]!;
      if (LETTERS.has(command)) return decodeLatex(`\\${command}`);
      return FORMATTING.test(command) ? "" : command;
    }
    if (escaped !== undefined) return "{}&%_$#~^".includes(escaped) ? escaped : "-/".includes(escaped) ? "" : " ";
    return brace !== undefined ? "" : " ";
  }).replace(/\s+/g, " ").trim().normalize("NFC");
}

/** An address is not LaTeX (`~`, `%` and `_` are part of it): only its escapes and a wrapping group or `\url` go. */
const address = (raw: string) => raw.trim().replace(/^\\url\s*(?=\{)/, "").replace(/^\{([\s\S]*)\}$/, "$1")
  .replace(/\\([_%#&~$])/g, "$1").trim();

/** The names of a list, each as its comma parts, each part as its words; `and` and commas inside braces are text. */
function nameList(raw: string): string[][][] {
  const names: string[][][] = [[[]]];
  const text = raw.replace(/(\\[vcHu])\s+([A-Za-z])(?![A-Za-z])/g, "$1{$2}");
  let word = "";
  let depth = 0;
  const endWord = () => {
    if (word.toLowerCase() === "and") names.push([[]]);
    else if (word !== "") names.at(-1)!.at(-1)!.push(word);
    word = "";
  };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]!;
    if (c === "\\") { word += c + (text[i + 1] ?? ""); i += 1; continue; }
    if (c === "{") depth += 1;
    else if (c === "}") depth -= 1;
    if (depth === 0 && /[\s~]/.test(c)) endWord();
    else if (depth === 0 && c === ",") { endWord(); names.at(-1)!.push([]); }
    else word += c;
  }
  endWord();
  return names;
}

/** A word that starts a family name's particle ("van", "de la"): a small first letter outside a braced group. */
const particle = (word: string) => !/^\{(?!\\)/.test(word) && /^\p{Ll}/u.test(plain(word));

function bibName(parts: string[][]): Author | null {
  const [first = [], ...rest] = parts;
  const join = (words: string[]) => plain(words.join(" "));
  if (rest.length > 0) {
    // "Family, Given" or "Family, Jr, Given".
    const given = rest.length === 1 ? rest[0]! : [...rest.slice(1).flat(), ...rest[0]!];
    const family = join(first);
    return family ? { kind: "person", family, given: join(given) } : null;
  }
  if (first.length < 2) {
    const single = join(first);
    return single ? { kind: "organization", name: single } : null;
  }
  // "Given von Family": the family name starts at the first particle, else it is the last word. The first word is
  // never one: a source needs a given name, and a name typed in small letters must keep its own.
  const von = first.slice(1, -1).findIndex(particle);
  const at = von < 0 ? first.length - 1 : von + 1;
  return { kind: "person", family: join(first.slice(at)), given: join(first.slice(0, at)) };
}

/** `others` stands for names the file does not give, so it adds no author. */
const bibNames = (raw: string): Author[] => nameList(raw)
  .filter((parts) => !(parts.length === 1 && parts[0]!.length === 1 && parts[0]![0]!.toLowerCase() === "others"))
  .map(bibName).filter((a): a is Author => a !== null);

export function parseBibtex(text: string): RefRecord[] {
  return bibEntries(text).map(({ kind, fields, broken }) => {
    // A broken entry gives nothing, so that no half-read value is saved as a source.
    if (broken) return { type: "book", authors: [] };
    const f: Record<string, string> = {};
    for (const [key, raw] of Object.entries(fields)) {
      f[key] = key === "url" || key === "doi" ? address(raw) : plain(raw);
    }
    const type = kind === "article" ? "article" : kind === "inbook" || kind === "incollection" ? "chapter"
      : f.url && !f.publisher && !f.journal ? "web" : "book";
    return {
      type, authors: bibNames(fields.author ?? ""), year: year(f.year ?? f.date), title: f.title || undefined,
      journal: f.journal, volume: f.volume, issue: f.number, pages: f.pages?.replace(/---?/g, "–"),
      publisher: f.publisher, place: f.address, url: f.url, doi: f.doi, bookTitle: f.booktitle,
      editors: bibNames(fields.editor ?? ""),
    };
  });
}

export function parseRis(text: string): RefRecord[] {
  const out: RefRecord[] = [];
  let f: Record<string, string[]> | null = null;
  const close = () => {
    if (!f) return;
    const first = (k: string) => f![k]?.[0];
    const ty = first("TY") ?? "";
    const type = ty === "JOUR" ? "article" : ty === "CHAP" ? "chapter" : ty === "ELEC" || ty === "WEB" ? "web" : "book";
    out.push({
      type, authors: [...(f.AU ?? []), ...(f.A1 ?? [])].map(person).filter((a): a is Author => a !== null),
      year: year(first("PY") ?? first("Y1") ?? first("DA")), title: first("TI") ?? first("T1"),
      journal: first("JO") ?? first("JF") ?? first("T2"), volume: first("VL"), issue: first("IS"),
      pages: first("SP") ? `${first("SP")}${first("EP") ? `–${first("EP")}` : ""}` : undefined,
      publisher: first("PB"), place: first("CY"), url: first("UR"), doi: first("DO"), bookTitle: first("T2"),
      editors: (f.A2 ?? f.ED ?? []).map(person).filter((a): a is Author => a !== null),
    });
    f = null;
  };
  // Match the format detector even when a UTF-8 BOM precedes the first record.
  for (const line of text.trimStart().split(/\r\n?|\n/u)) {
    const m = /^([A-Z][A-Z0-9])\s{1,2}-\s?(.*)$/.exec(line);
    if (!m) continue;
    if (m[1] === "TY") { close(); f = {}; }
    if (m[1] === "ER") { close(); continue; }
    if (f) (f[m[1]!] ??= []).push(clean(m[2] ?? ""));
  }
  close();
  return out;
}

export function parseReferences(text: string): RefRecord[] {
  return /^\s*TY\s{1,2}-/m.test(text) ? parseRis(text) : parseBibtex(text);
}

/** Document source ready for `docAttr sources`, or null when the schema would refuse it. */
export function toDocumentSource(rec: RefRecord, id: string, accessed: string): Record<string, unknown> | null {
  if (rec.type === "unsupported" || !rec.title || rec.year === undefined || rec.authors.length === 0) return null;
  const base = { id, type: rec.type, authors: rec.authors, year: rec.year, title: rec.title };
  const pick = (keys: string[]) => Object.fromEntries(keys.filter((k) => rec[k]).map((k) => [k, rec[k]]));
  const extra = rec.type === "book" ? pick(["place", "publisher"])
    : rec.type === "article" ? pick(["journal", "volume", "issue", "pages"])
    : rec.type === "chapter" ? { editors: rec.editors ?? [], ...pick(["bookTitle", "place", "publisher", "pages"]) }
    : { ...pick(["url"]), accessed };
  const source = { ...base, ...extra };
  const errors: ValidationError[] = [];
  validateSources([source], errors);
  return errors.length === 0 ? source : null;
}

export type ImportResult = {
  kind: "none" | "done";
  added: Record<string, unknown>[];
  skippedDuplicates: number;
  incomplete: number;
  /** The records that wait for the student: nothing the file gave is dropped without a word. */
  held: HeldRecord[];
};

// Only the local dialog infers the format. Never retry malformed JSON/XML as embedded BibTeX.
export function localReferences(text: string): RefRecord[] {
  const input = text.trimStart();
  if (!input.startsWith("<") && !input.startsWith("[") && !input.startsWith("{")) return parseReferences(text);
  const csl = input.startsWith("<") ? endNoteToCsl(input, MAX_DOCUMENT_SOURCES).text : input;
  if (!csl) return [];
  const records = parseCslJson(csl, true);
  return records && records.length <= MAX_DOCUMENT_SOURCES ? records : [];
}

/** What the import adds to `existing` sources; nothing is written here. */
export function planImport(text: string, existing: readonly Record<string, unknown>[], newId: () => string, accessed: string): ImportResult {
  const records = localReferences(text);
  if (records.length === 0) return { kind: "none", added: [], skippedDuplicates: 0, incomplete: 0, held: [] };
  const pool = existing.map((s) => known(s));
  const held: HeldRecord[] = [];
  const added: Record<string, unknown>[] = [];
  let skippedDuplicates = 0;
  let incomplete = 0;
  for (const [i, record] of records.entries()) {
    const twin = record.type === "unsupported" ? null : findTwin(record, pool);
    if (twin) {
      skippedDuplicates += 1;
      const { gained, differs } = compareSources(twin, record);
      if (gained.length + differs.length > 0) {
        const item: HeldRecord = { n: i + 1, record, of: String(twin.id) };
        const { type, title, year } = twin;
        const doi = known(record).doi;
        if (doi && !known(twin).doi && pool.some((candidate) => candidate.raw === twin && candidate.doi === doi)
          && typeof type === "string" && typeof title === "string" && typeof year === "number") {
          item.doiMatch = { type, title, year };
        }
        held.push(item);
      }
      continue;
    }
    const source = existing.length + added.length >= MAX_DOCUMENT_SOURCES ? null : toDocumentSource(record, newId(), accessed);
    if (!source) {
      incomplete += 1;
      held.push({ n: i + 1, record });
      continue;
    }
    pool.push(known(source, record));
    added.push(source);
  }
  return { kind: "done", added, skippedDuplicates, incomplete, held };
}
