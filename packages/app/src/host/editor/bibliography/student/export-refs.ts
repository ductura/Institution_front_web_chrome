/**
 * IDE-LIT-IZVOZ-LOGIKA: the work's literature as BibTeX (.bib), RIS (.ris) or CSL JSON (.json), the reverse of "Uvoz literature"
 * (import-refs.ts), which reads back the four types it knows (book, article, chapter, web). Pure text; the download alone
 * touches the page. A field without a place in a format goes into its note, so that nothing recorded is left out.
 * UTF-8 throughout: Croatian letters stay as they are (biber, Zotero, Mendeley and EndNote read UTF-8), only the
 * characters BibTeX itself would read as commands are escaped. Nothing here comes from a third-party library.
 */
import { downloadBlob } from "@/components/editor/EarlierDraft";
import type { DocumentSourceV5, SourceTypeV5 } from "../../../../../../editor-core/src/document/document/schema.ts";
import { addedFieldLabels, thesisKindNames } from "../added-type-names.hr";

type Person = { kind: "person"; family: string; given: string };
type Organization = { kind: "organization"; name: string; acronym?: string };

/**
 * A source of the work: its document record (any type of schema v5) and, where the server keeps them, its DOI and ISBN.
 * Only the type and the title are certain; what was not recorded is not written.
 */
export type ExportSource = Partial<Omit<DocumentSourceV5, "id" | "type" | "title" | "doi" | "isbn">> & {
  type: SourceTypeV5;
  title: string;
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
  const first = source.authors?.[0];
  const name = first === undefined ? "anon" : first.kind === "person" ? first.family : (first.acronym ?? first.name);
  const ascii = [...name.normalize("NFC")].map((c) => ASCII_FOLD[c] ?? c).join("")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]/g, "");
  return `${ascii === "" ? "anon" : ascii.toLowerCase()}${source.year ?? ""}`;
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

/** How each type is called in BibTeX (biblatex names), RIS and CSL. */
const TYPES: Readonly<Record<SourceTypeV5, readonly [bib: string, ris: string, csl: string]>> = {
  book: ["book", "BOOK", "book"],
  article: ["article", "JOUR", "article-journal"],
  chapter: ["incollection", "CHAP", "chapter"],
  web: ["online", "ELEC", "webpage"],
  thesis: ["thesis", "THES", "thesis"],
  legislation: ["legislation", "STAT", "legislation"],
  caseLaw: ["jurisdiction", "CASE", "legal_case"],
  archival: ["unpublished", "MANSCPT", "manuscript"],
  standard: ["standard", "STAND", "standard"],
  patent: ["patent", "PAT", "patent"],
  dataset: ["dataset", "DATA", "dataset"],
  software: ["software", "COMP", "software"],
  interview: ["misc", "PCOMM", "interview"],
  artwork: ["artwork", "ART", "graphic"],
  audiovisual: ["video", "VIDEO", "motion_picture"],
};

type Extra = Exclude<keyof typeof addedFieldLabels, "editors" | "bookTitle">;

/** Where a field beyond the common ones goes in BibTeX, RIS and CSL; null: into the note. */
const EXTRA: readonly (readonly [field: Extra, bib: string | null, ris: string | null, csl: string | null])[] = [
  ["edition", "edition", "ET", "edition"],
  ["series", "series", "T3", "collection-title"],
  ["translator", "translator", "A4", "translator"],
  ["thesisKind", "type", "M3", "genre"],
  ["institution", "institution", "PB", "publisher"],
  ["gazette", "journal", "JO", "container-title"],
  ["gazetteIssue", "number", "IS", "number"],
  ["celex", null, null, null],
  ["eli", null, null, null],
  ["court", "institution", "PB", "authority"],
  ["caseNumber", "number", "M1", "number"],
  ["decisionDate", "date", "DA", null],
  ["ecli", null, null, null],
  ["archive", null, "DB", "archive"],
  ["collection", null, null, "archive_collection"],
  ["signature", null, "CN", "call-number"],
  ["standardNumber", "number", "M1", "number"],
  ["patentNumber", "number", "M1", "number"],
  ["office", "organization", "PB", "authority"],
  ["repository", "publisher", "PB", "publisher"],
  ["version", "version", "ET", "version"],
  ["interviewer", null, null, "interviewer"],
  ["interviewDate", "date", "DA", null],
  ["medium", "howpublished", "M3", "medium"],
  ["holder", null, null, null],
  ["duration", null, null, "dimensions"],
];

type People = readonly (Person | Organization)[];

/** A recorded value as words or as names; undefined where there is nothing. */
function extraValue(source: ExportSource, field: Extra): string | People | undefined {
  const value = source[field];
  if (field === "thesisKind") return source.thesisKind && thesisKindNames[source.thesisKind];
  if (Array.isArray(value)) return value.length > 0 ? (value as People) : undefined;
  return typeof value === "string" && oneLine(value) !== "" ? oneLine(value) : undefined;
}

function bibName(author: Person | Organization): string {
  // An organization in an extra pair of braces, so BibTeX never splits it into a family and a given name.
  if (author.kind === "organization") return `{${escapeBibtex(author.name)}}`;
  return author.given.trim() === "" ? escapeBibtex(author.family) : `${escapeBibtex(author.family)}, ${escapeBibtex(author.given)}`;
}

const risName = (author: Person | Organization) =>
  author.kind === "organization" ? author.name : author.given.trim() === "" ? author.family : `${author.family}, ${author.given}`;

const noteText = (field: keyof typeof addedFieldLabels, value: string | People) =>
  `${addedFieldLabels[field]}: ${typeof value === "string" ? oneLine(value) : value.map(risName).join("; ")}`;

function bibEntry(source: ExportSource, key: string): string {
  const fields = new Map<string, string>();
  const notes: string[] = [];
  const add = (name: string, value: string | null | undefined, raw = false) => {
    if (value == null || oneLine(value) === "") return;
    fields.set(name, raw ? oneLine(value) : escapeBibtex(value));
  };
  if (source.authors?.length) fields.set("author", source.authors.map(bibName).join(" and "));
  add("title", source.title);
  if (source.editors?.length) fields.set("editor", source.editors.map(bibName).join(" and "));
  if (source.type === "chapter") add("booktitle", source.bookTitle);
  else if (source.bookTitle) notes.push(noteText("bookTitle", source.bookTitle));
  add("journal", source.journal);
  add("volume", source.volume);
  add("number", source.issue);
  if (source.pages) fields.set("pages", escapeBibtex(bibPages(source.pages)));
  add("publisher", source.publisher);
  add("address", source.place);
  if (source.year !== undefined) fields.set("year", String(source.year));
  for (const [field, name] of EXTRA) {
    const value = extraValue(source, field);
    if (value === undefined) continue;
    if (name === null || fields.has(name)) notes.push(noteText(field, value));
    else fields.set(name, typeof value === "string" ? escapeBibtex(value) : value.map(bibName).join(" and "));
  }
  if (source.doi) add("doi", bareDoi(source.doi), true);
  add("isbn", source.isbn);
  add("url", source.url, true);
  add("urldate", source.accessed);
  add("note", notes.join("; "));
  return `@${TYPES[source.type][0]}{${key},\n${[...fields].map(([name, value]) => `  ${name} = {${value}}`).join(",\n")}\n}\n`;
}

/** The whole list as one .bib text, entries in the given order and apart by a blank line. */
export function toBibtex(sources: readonly ExportSource[]): string {
  const keys = citationKeys(sources);
  return sources.map((source, i) => bibEntry(source, keys[i]!)).join("\n");
}

function risEntry(source: ExportSource): string {
  const lines: string[] = [];
  const used = new Set<string>();
  const notes: string[] = [];
  const add = (tag: string, value: string | null | undefined) => {
    if (value == null || oneLine(value) === "") return;
    used.add(tag);
    lines.push(`${tag}  - ${oneLine(value)}`);
  };
  add("TY", TYPES[source.type][1]);
  for (const author of source.authors ?? []) add("AU", risName(author));
  for (const editor of source.editors ?? []) add("A2", risName(editor));
  add("TI", source.title);
  if (source.year !== undefined) add("PY", String(source.year));
  add("JO", source.journal);
  if (source.type === "chapter") add("T2", source.bookTitle);
  else if (source.bookTitle) notes.push(noteText("bookTitle", source.bookTitle));
  add("VL", source.volume);
  add("IS", source.issue);
  if (source.pages) {
    const [start = "", end = ""] = oneLine(source.pages).split(/\s*[–—-]+\s*/, 2);
    add("SP", start);
    add("EP", end);
  }
  add("PB", source.publisher);
  add("CY", source.place);
  for (const [field, , tag] of EXTRA) {
    const value = extraValue(source, field);
    if (value === undefined) continue;
    if (tag === null || used.has(tag)) notes.push(noteText(field, value));
    else if (typeof value === "string") add(tag, value);
    else for (const person of value) add(tag, risName(person));
  }
  if (source.doi) add("DO", bareDoi(source.doi));
  add("SN", source.isbn);
  add("UR", source.url);
  add("Y2", source.accessed);
  add("N1", notes.join("; "));
  lines.push("ER  - ");
  return lines.join("\r\n");
}

/** The whole list as one .ris text: CRLF line ends, as the RIS format asks. */
export function toRis(sources: readonly ExportSource[]): string {
  return sources.length === 0 ? "" : `${sources.map(risEntry).join("\r\n\r\n")}\r\n`;
}

const cslName = (author: Person | Organization) =>
  author.kind === "organization" ? { literal: oneLine(author.name) }
    : { family: oneLine(author.family), ...(oneLine(author.given) === "" ? {} : { given: oneLine(author.given) }) };

const cslDate = (text: string) => {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(oneLine(text));
  return day ? { "date-parts": [[Number(day[1]), Number(day[2]), Number(day[3])]] } : { raw: oneLine(text) };
};

function cslItem(source: ExportSource, id: string): Record<string, unknown> {
  const item: Record<string, unknown> = { id, type: TYPES[source.type][2] };
  const notes: string[] = [];
  const add = (name: string, value: string | null | undefined) => {
    if (value != null && oneLine(value) !== "") item[name] = oneLine(value);
  };
  if (source.authors?.length) item.author = source.authors.map(cslName);
  if (source.editors?.length) item.editor = source.editors.map(cslName);
  // A court decision is dated by its day; any other source by what was recorded as its year.
  if (source.type === "caseLaw" && source.decisionDate) item.issued = cslDate(source.decisionDate);
  else if (source.year !== undefined) item.issued = { "date-parts": [[source.year]] };
  add("title", source.title);
  add("container-title", source.type === "chapter" ? source.bookTitle : source.journal);
  if (source.type !== "chapter" && source.bookTitle) notes.push(noteText("bookTitle", source.bookTitle));
  add("volume", source.volume);
  add("issue", source.issue);
  add("page", source.pages);
  add("publisher", source.publisher);
  add("publisher-place", source.place);
  for (const [field, , , name] of EXTRA) {
    const value = extraValue(source, field);
    if (value === undefined || (field === "decisionDate" && source.type === "caseLaw")) continue;
    if (name === null || name in item) notes.push(noteText(field, value));
    else item[name] = typeof value === "string" ? value : value.map(cslName);
  }
  if (source.doi) add("DOI", bareDoi(source.doi));
  add("ISBN", source.isbn);
  add("URL", source.url);
  if (source.accessed) item.accessed = cslDate(source.accessed);
  add("note", notes.join("; "));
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
