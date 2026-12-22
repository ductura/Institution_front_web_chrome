/**
 * IDE-LIT-IZVOZ-LOGIKA: the work's literature as BibTeX (.bib), RIS (.ris) or CSL JSON (.json), the reverse of "Uvoz literature"
 * (import-refs.ts): what is written here, that import reads back. Pure text; the download alone touches the page.
 * UTF-8 throughout: Croatian letters stay as they are (biber, Zotero, Mendeley and EndNote read UTF-8), only the
 * characters BibTeX itself would read as commands are escaped. Nothing here comes from a third-party library.
 */
import { downloadBlob } from "@/components/editor/EarlierDraft";

type Person = { kind: "person"; family: string; given: string };
type Organization = { kind: "organization"; name: string; acronym?: string };

/** A source of the work: its document record (schema v2) and, where the server keeps them, its DOI and ISBN. */
export type ExportSource = {
  type: "book" | "article" | "chapter" | "web";
  authors: readonly (Person | Organization)[];
  year: number;
  title: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  bookTitle?: string;
  editors?: readonly Person[];
  place?: string;
  publisher?: string;
  url?: string;
  accessed?: string;
  doi?: string | null;
  isbn?: string | null;
};

export type ExportFormat = "bibtex" | "ris" | "csl-json";

const oneLine = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").trim();

const BIBTEX_SPECIAL: Readonly<Record<string, string>> = {
  "\\": "\\textbackslash{}", "{": "\\{", "}": "\\}", "#": "\\#", "$": "\\$", "%": "\\%", "&": "\\&", "_": "\\_",
  "~": "\\textasciitilde{}", "^": "\\textasciicircum{}",
};

/** A field value BibTeX reads as the same text: its command characters escaped, letters (č, ć, đ, š, ž) kept. */
export function escapeBibtex(text: string): string {
  return oneLine(text).replace(/[\\{}#$%&_~^]/g, (c) => BIBTEX_SPECIAL[c]!);
}

/** A DOI as its bare name (10.x/…), without a resolver in front. */
export function bareDoi(doi: string): string {
  return oneLine(doi).replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "");
}

/** Pages with a plain hyphen or an en dash, as BibTeX wants them ("12--20"). */
const bibPages = (pages: string) => oneLine(pages).replace(/\s*[–—-]+\s*/g, "--");

const ASCII_FOLD: Readonly<Record<string, string>> = { đ: "dj", Đ: "Dj", ß: "ss", æ: "ae", ø: "o", ł: "l" };

/** The key's stem: the first author's family name (or organization) folded to ASCII letters, then the year. */
function keyStem(source: ExportSource): string {
  const first = source.authors[0];
  const name = first === undefined ? "anon" : first.kind === "person" ? first.family : (first.acronym ?? first.name);
  const ascii = [...name.normalize("NFC")].map((c) => ASCII_FOLD[c] ?? c).join("")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]/g, "");
  return `${ascii === "" ? "anon" : ascii.toLowerCase()}${source.year}`;
}

/** One key per source, in order: horvatic2021, horvatic2021b, … */
export function citationKeys(sources: readonly ExportSource[]): string[] {
  const used = new Map<string, number>();
  return sources.map((source) => {
    const stem = keyStem(source);
    const n = (used.get(stem) ?? 0) + 1;
    used.set(stem, n);
    return n === 1 ? stem : `${stem}${String.fromCharCode(96 + Math.min(n, 26))}${n > 26 ? n : ""}`;
  });
}

function bibName(author: Person | Organization): string {
  // An organization in an extra pair of braces, so BibTeX never splits it into a family and a given name.
  if (author.kind === "organization") return `{${escapeBibtex(author.name)}}`;
  return author.given.trim() === "" ? escapeBibtex(author.family) : `${escapeBibtex(author.family)}, ${escapeBibtex(author.given)}`;
}

const BIB_TYPE = { book: "book", article: "article", chapter: "incollection", web: "online" } as const;

function bibEntry(source: ExportSource, key: string): string {
  const fields: [string, string][] = [];
  const add = (name: string, value: string | null | undefined, raw = false) => {
    if (value == null || oneLine(value) === "") return;
    fields.push([name, raw ? oneLine(value) : escapeBibtex(value)]);
  };
  if (source.authors.length > 0) fields.push(["author", source.authors.map(bibName).join(" and ")]);
  add("title", source.title);
  if (source.type === "chapter") {
    if (source.editors && source.editors.length > 0) fields.push(["editor", source.editors.map(bibName).join(" and ")]);
    add("booktitle", source.bookTitle);
  }
  add("journal", source.journal);
  add("volume", source.volume);
  add("number", source.issue);
  if (source.pages) fields.push(["pages", escapeBibtex(bibPages(source.pages))]);
  add("publisher", source.publisher);
  add("address", source.place);
  fields.push(["year", String(source.year)]);
  if (source.doi) add("doi", bareDoi(source.doi), true);
  add("isbn", source.isbn);
  add("url", source.url, true);
  add("urldate", source.accessed);
  return `@${BIB_TYPE[source.type]}{${key},\n${fields.map(([name, value]) => `  ${name} = {${value}}`).join(",\n")}\n}\n`;
}

/** The whole list as one .bib text, entries in the given order and apart by a blank line. */
export function toBibtex(sources: readonly ExportSource[]): string {
  const keys = citationKeys(sources);
  return sources.map((source, i) => bibEntry(source, keys[i]!)).join("\n");
}

const RIS_TYPE = { book: "BOOK", article: "JOUR", chapter: "CHAP", web: "ELEC" } as const;

const risName = (author: Person | Organization) =>
  author.kind === "organization" ? author.name : author.given.trim() === "" ? author.family : `${author.family}, ${author.given}`;

function risEntry(source: ExportSource): string {
  const lines: string[] = [];
  const add = (tag: string, value: string | null | undefined) => {
    if (value == null || oneLine(value) === "") return;
    lines.push(`${tag}  - ${oneLine(value)}`);
  };
  add("TY", RIS_TYPE[source.type]);
  for (const author of source.authors) add("AU", risName(author));
  for (const editor of source.type === "chapter" ? source.editors ?? [] : []) add("A2", risName(editor));
  add("TI", source.title);
  add("PY", String(source.year));
  add("JO", source.journal);
  if (source.type === "chapter") add("T2", source.bookTitle);
  add("VL", source.volume);
  add("IS", source.issue);
  if (source.pages) {
    const [start = "", end = ""] = oneLine(source.pages).split(/\s*[–—-]+\s*/, 2);
    add("SP", start);
    add("EP", end);
  }
  add("PB", source.publisher);
  add("CY", source.place);
  if (source.doi) add("DO", bareDoi(source.doi));
  add("SN", source.isbn);
  add("UR", source.url);
  add("Y2", source.accessed);
  lines.push("ER  - ");
  return lines.join("\r\n");
}

/** The whole list as one .ris text: CRLF line ends, as the RIS format asks. */
export function toRis(sources: readonly ExportSource[]): string {
  return sources.length === 0 ? "" : `${sources.map(risEntry).join("\r\n\r\n")}\r\n`;
}

const CSL_TYPE = { book: "book", article: "article-journal", chapter: "chapter", web: "webpage" } as const;

const cslName = (author: Person | Organization) =>
  author.kind === "organization" ? { literal: oneLine(author.name) }
    : { family: oneLine(author.family), ...(oneLine(author.given) === "" ? {} : { given: oneLine(author.given) }) };

function cslItem(source: ExportSource, id: string): Record<string, unknown> {
  const item: Record<string, unknown> = { id, type: CSL_TYPE[source.type] };
  const add = (name: string, value: string | null | undefined) => {
    if (value != null && oneLine(value) !== "") item[name] = oneLine(value);
  };
  if (source.authors.length > 0) item.author = source.authors.map(cslName);
  if (source.type === "chapter" && source.editors && source.editors.length > 0) item.editor = source.editors.map(cslName);
  item.issued = { "date-parts": [[source.year]] };
  add("title", source.title);
  add("container-title", source.type === "chapter" ? source.bookTitle : source.journal);
  add("volume", source.volume);
  add("issue", source.issue);
  add("page", source.pages);
  add("publisher", source.publisher);
  add("publisher-place", source.place);
  if (source.doi) add("DOI", bareDoi(source.doi));
  add("ISBN", source.isbn);
  add("URL", source.url);
  if (source.accessed) {
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(oneLine(source.accessed));
    item.accessed = day ? { "date-parts": [[Number(day[1]), Number(day[2]), Number(day[3])]] } : { raw: oneLine(source.accessed) };
  }
  return item;
}

/** The whole list as one CSL JSON array, with the same keys as `toBibtex` as ids. */
export function toCslJson(sources: readonly ExportSource[]): string {
  const keys = citationKeys(sources);
  return `${JSON.stringify(sources.map((source, i) => cslItem(source, keys[i]!)), null, 2)}\n`;
}

const MIME: Readonly<Record<ExportFormat, string>> = {
  bibtex: "application/x-bibtex;charset=utf-8",
  ris: "application/x-research-info-systems;charset=utf-8",
  "csl-json": "application/vnd.citationstyles.csl+json;charset=utf-8",
};
const FILE: Readonly<Record<ExportFormat, { extension: string; text: (sources: readonly ExportSource[]) => string }>> = {
  bibtex: { extension: "bib", text: toBibtex },
  ris: { extension: "ris", text: toRis },
  "csl-json": { extension: "json", text: toCslJson },
};

/** The file's name, text and type for a format; `download` hands it to the browser. */
export function literatureFile(format: ExportFormat, sources: readonly ExportSource[], name = "literatura"): { fileName: string; text: string; type: string } {
  return { fileName: `${name}.${FILE[format].extension}`, text: FILE[format].text(sources), type: MIME[format] };
}

/** Downloads the list through the same path as the work's own text export; false when the browser refused it. */
export function downloadLiterature(format: ExportFormat, sources: readonly ExportSource[], name?: string): boolean {
  if (sources.length === 0) return false;
  try {
    const file = literatureFile(format, sources, name);
    downloadBlob(new Blob([file.text], { type: file.type }), file.fileName);
    return true;
  } catch {
    return false;
  }
}

/** A source as the server lists it (its record, DOI and ISBN apart) made ready for the export. */
export function fromSourceRow(row: { record: Omit<ExportSource, "doi" | "isbn">; doi?: string | null; isbn?: string | null }): ExportSource {
  return { ...row.record, doi: row.doi ?? null, isbn: row.isbn ?? null };
}
