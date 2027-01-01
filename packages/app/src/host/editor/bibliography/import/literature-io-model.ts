/**
 * Import and export of the literature as a file (BibTeX, RIS, CSL-JSON). The preview before the import reads the
 * file here only to show what it seems to contain; the server decides what is added, so the answer it gives
 * (added / duplicates / rejected) is always shown whole and nothing is cut silently.
 */
import { bibKinds, parseReferences, type Author, type RefRecord } from "../student/import-refs";
import { parseCslJson } from "./parse-csl";
export { parseCslJson };
import type { ApiCall } from "../../../shared/api-call.ts";

export type LiteratureFormat = "bibtex" | "ris" | "csl-json";

export const FORMATS: readonly LiteratureFormat[] = ["bibtex", "ris", "csl-json"];
/** The contract's limits: the text is at most 2 000 000 characters and the list holds at most 500 sources. */
export const MAX_TEXT = 2_000_000;
export const MAX_SOURCES = 500;

const EXTENSION: Record<LiteratureFormat, string> = { bibtex: "bib", ris: "ris", "csl-json": "json" };

export const isFormat = (value: string): value is LiteratureFormat => (FORMATS as readonly string[]).includes(value);

/** The format a file seems to be in: by its content first (a name can lie), by its extension when the content says nothing. */
export function detectFormat(fileName: string, text: string): LiteratureFormat | null {
  const head = text.replace(/^\uFEFF/, "").trimStart();
  if (/^TY\s{1,2}-/m.test(head)) return "ris";
  if (head.startsWith("[") || head.startsWith("{")) return "csl-json";
  if (/^@\w+\s*\{/m.test(head)) return "bibtex";
  const ext = /\.([a-z0-9]+)$/i.exec(fileName)?.[1]?.toLowerCase();
  return ext === "bib" ? "bibtex" : ext === "ris" ? "ris" : ext === "json" ? "csl-json" : null;
}

export const exportFileName = (fileName: string, format: LiteratureFormat) =>
  /\.[a-z0-9]+$/i.test(fileName) ? fileName : `${fileName}.${EXTENSION[format]}`;

export type PreviewProblem = "missing_title" | "missing_author" | "missing_field";
export type PreviewRow = {
  readonly title: string; readonly authors: string; readonly year: number | null;
  readonly problem: PreviewProblem | null;
  /** The field the contract asks for this kind of record and the file does not give (with `missing_field`). */
  readonly field?: string;
};

/** What the contract's record asks for, by kind, beyond authors, year and title (`accessed` is set when the source is saved). */
const REQUIRED: Record<string, readonly string[]> = { book: ["place", "publisher"], article: ["journal"], chapter: ["bookTitle", "place", "publisher"], web: ["url"] };
const missingField = (r: RefRecord) => (REQUIRED[r.type] ?? []).find((k) => !r[k]);
export type Preview =
  | { readonly kind: "ok"; readonly rows: readonly PreviewRow[]; readonly mayIncludeArticles: boolean; readonly usable: number; readonly problems: number }
  | { readonly kind: "empty" }
  /** Entries are there but the preview reader cannot list them (e.g. a one-line BibTeX entry): the server still reads the file. */
  | { readonly kind: "opaque"; readonly count: number }
  | { readonly kind: "unreadable" };

const authorText = (a: Author) => (a.kind === "person" ? [a.family, a.given].filter(Boolean).join(", ") : a.name);

/**
 * Entry types of the three formats that the server reads as a type only document v5 has (a thesis, a law and so
 * on), with its own fields. The last three are the names a file writes beside a general type (`misc`, `GEN`,
 * `document`), in `entrysubtype` or in a "type: …" note.
 */
const OTHER_TYPES = new Set([
  ..."thesis phdthesis mastersthesis legislation jurisdiction standard patent dataset software artwork audio movie music video".split(" "),
  ..."THES STAT CASE STAND PAT DATA COMP ART ADVS MPCT SOUND VIDEO".split(" "),
  ..."legal_case interview graphic broadcast motion_picture song".split(" "),
  "archival", "audiovisual",
]);

/** The entry type the file itself names, entry by entry, in the order of the records of the preview. */
function statedTypes(text: string, format: LiteratureFormat): readonly unknown[] {
  if (format === "bibtex") return bibKinds(text);
  if (format === "ris") {
    return text.replace(/^\uFEFF/, "").split(/^(?=TY\s{1,2}-)/m).filter((entry) => entry.startsWith("TY")).map(
      (entry) => /^N1\s{1,2}-\s*type: (\w+)/m.exec(entry)?.[1] ?? /^TY\s{1,2}-[ \t]*(\S*)/.exec(entry)?.[1],
    );
  }
  const data: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
  return (Array.isArray(data) ? data : [data]).map((item: { type?: unknown; note?: unknown } | null) =>
    /^type: (\w+)/m.exec(String(item?.note ?? ""))?.[1] ?? item?.type);
}

/** What a file seems to hold. A record the server would not keep as it stands is marked. */
export function previewFile(text: string, format: LiteratureFormat): Preview {
  const records = format === "csl-json" ? parseCslJson(text) : parseReferences(text);
  if (records === null) return { kind: "unreadable" };
  if (records.length === 0) {
    // Not recognising a record is not proof of an empty file: say "empty" only when the file has no entry markers at all.
    const marks = format === "bibtex" ? text.match(/^\s*@(?!comment\b|string\b|preamble\b)\w+\s*[{(]/gim)?.length ?? 0
      : format === "ris" ? text.match(/^TY\s{1,2}-/gm)?.length ?? 0 : 0;
    return marks > 0 ? { kind: "opaque", count: marks } : { kind: "empty" };
  }
  // A year is not checked: the contract allows an undated source, and it names no refusal for a missing year.
  const stated = statedTypes(text, format);
  const rows = records.map((r, i): PreviewRow => {
    // Of another type only the title has to be there: a law has no author, and the server asks for nothing else.
    const other = OTHER_TYPES.has(String(stated[i]));
    const field = other ? undefined : missingField(r);
    return {
      title: r.title ?? "",
      authors: r.authors.map(authorText).join("; "),
      year: r.year ?? null,
      problem: !r.title ? "missing_title" : r.authors.length === 0 && !other ? "missing_author" : field ? "missing_field" : null,
      ...(r.title && r.authors.length > 0 && field ? { field } : {}),
    };
  });
  const problems = rows.filter((r) => r.problem !== null).length;
  // A partial preview can omit a damaged entry or treat it as an incomplete book.
  const mayIncludeArticles = records.some(r => r.type === "article") ||
    (format === "bibtex" && /@article\b/i.test(text)) || (format === "ris" && /^TY\s+-\s*JOUR\b/im.test(text));
  return { kind: "ok", rows, mayIncludeArticles, usable: rows.length - problems, problems };
}

// ── The server calls (student.work-source-entries.import.post / export.get) ─────────────────────────────────────────

export type RejectReason = "missing_title" | "missing_author" | "missing_field" | "unsupported_type" | "invalid_record" | "list_full";
export type ImportReport = {
  readonly imported: number;
  readonly duplicates: number;
  readonly rejected: readonly { readonly index: number; readonly reason: RejectReason; readonly field?: string }[];
};
export type ImportOutcome = { readonly kind: "done"; readonly report: ImportReport } | { readonly kind: "signedOut" | "notFound" | "tooLarge" | "invalid" | "unavailable" };
export type ExportOutcome =
  | { readonly kind: "done"; readonly fileName: string; readonly count: number; readonly text: string }
  | { readonly kind: "signedOut" | "notFound" | "tooLarge" | "invalid" | "unavailable" };

export type LiteratureCall = ApiCall<"student.work-source-entries.import.post" | "student.work-sources.export.get">;

const REASONS: readonly string[] = ["missing_title", "missing_author", "missing_field", "unsupported_type", "invalid_record", "list_full"];
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** Sends the file's text; nothing is trimmed here (a text over the limit is refused, not cut). */
export async function importLiterature(call: LiteratureCall, assignmentId: string, format: LiteratureFormat, text: string): Promise<ImportOutcome> {
  if (text.length > MAX_TEXT) return { kind: "tooLarge" };
  try {
    const a = await call("student.work-source-entries.import.post", { params: { assignmentId }, query: undefined, body: { format, text } });
    if (a.status === 401) return { kind: "signedOut" };
    if (a.status === 404) return { kind: "notFound" };
    if (a.status === 413) return { kind: "tooLarge" };
    if (a.status === 422) return { kind: "invalid" };
    if (!a.ok) return { kind: "unavailable" };
    const b: unknown = a.body;
    if (a.status !== 200 || !isObject(b) || !Array.isArray(b.imported) || !Array.isArray(b.duplicates) || !Array.isArray(b.rejected)) return { kind: "unavailable" };
    const rejected: { index: number; reason: RejectReason; field?: string }[] = [];
    for (const r of b.rejected) {
      if (!isObject(r) || typeof r.index !== "number" || typeof r.reason !== "string" || !REASONS.includes(r.reason)) return { kind: "unavailable" };
      rejected.push({ index: r.index, reason: r.reason as RejectReason, ...(typeof r.field === "string" ? { field: r.field } : {}) });
    }
    return { kind: "done", report: { imported: b.imported.length, duplicates: b.duplicates.length, rejected } };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function exportLiterature(call: LiteratureCall, assignmentId: string, format: LiteratureFormat): Promise<ExportOutcome> {
  try {
    const a = await call("student.work-sources.export.get", { params: { assignmentId }, query: { format }, body: undefined });
    if (a.status === 401) return { kind: "signedOut" };
    if (a.status === 404) return { kind: "notFound" };
    if (a.status === 413) return { kind: "tooLarge" };
    if (a.status === 422) return { kind: "invalid" };
    if (!a.ok) return { kind: "unavailable" };
    const b: unknown = a.body;
    if (a.status !== 200 || !isObject(b) || typeof b.text !== "string" || typeof b.fileName !== "string" || typeof b.count !== "number") return { kind: "unavailable" };
    return { kind: "done", fileName: exportFileName(b.fileName, format), count: b.count, text: b.text };
  } catch {
    return { kind: "unavailable" };
  }
}
