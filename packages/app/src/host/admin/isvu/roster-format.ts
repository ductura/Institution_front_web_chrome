// WEB-NF7-UVOZ (OA-10): the ONE place that knows what a Merlin or ISVU roster export looks like.
//
// The format is ASSUMED (OA-10 „Gradi na pretpostavljenom formatu”, 29. 11. 2026.): FPZG has not yet sent an example
// of a real export. When it does, only this file changes; the screen and the server stay as they are.
//
// Assumptions (each is a constant below):
//   1. Text: UTF-8 (a byte order mark is dropped); a file that is not valid UTF-8 is read as Windows-1250, the
//      encoding of a Croatian Excel "CSV (razdvojeno točka-zarezom)".
//   2. Cells: RFC 4180 (double quotes may hold the separator, line breaks and doubled quotes; CRLF, LF and CR end a
//      line). The separator is the first of ";", "," or a tab found outside quotes on the header line.
//   3. Header: the first of the first HEADER_SEARCH_LINES non-empty lines that names all three columns (an export may
//      start with a title line such as the course name). Names are compared without case, diacritics and extra spaces.
//   4. Columns: per source in COLUMNS. The identifier is the AAI@EduHr identifier (Merlin's user name is one); an
//      e-mail address, JMBAG or OIB is never taken as the identifier.
//   5. Only the three columns leave the browser: the server receives "identifikator;ime;prezime" (its own proposal,
//      institution.roster-imports.post). Every other column (JMBAG, e-mail, group …) stays on the administrator's
//      computer.
//   6. Every non-empty data line is sent, even with an empty cell: the server decides what is unsuitable and why.

export type RosterSource = "merlin" | "isvu";
export type RosterColumn = "identifier" | "givenName" | "familyName";

/** The header names this source's export is assumed to use for each column (compared via `headerKey`). */
export const COLUMNS: Readonly<Record<RosterSource, Readonly<Record<RosterColumn, readonly string[]>>>> = {
  merlin: {
    identifier: ["identifikator", "korisnicko ime", "username", "aai@eduhr identifikator"],
    givenName: ["ime", "first name", "firstname"],
    familyName: ["prezime", "surname", "last name", "lastname"],
  },
  isvu: {
    identifier: ["identifikator", "aai@eduhr identifikator", "elektronicki identitet", "hredupersonuniqueid"],
    givenName: ["ime"],
    familyName: ["prezime"],
  },
};

export const ROSTER_COLUMNS: readonly RosterColumn[] = ["identifier", "givenName", "familyName"];
export const SEPARATORS = [";", ",", "\t"] as const;
export const HEADER_SEARCH_LINES = 10;
/** A larger file is not read at all (the server takes at most 200000 characters of the three columns). */
export const MAX_FILE_BYTES = 2_000_000;
/** The canonical text the server reads (server/institution/roster-import.ts). */
export const SERVER_HEADER = "identifikator;ime;prezime";

export type RosterRead =
  | {
      readonly ok: true;
      /** What is sent: the three columns only. */
      readonly csv: string;
      readonly rows: number;
      /** The line of the administrator's file for each line of `csv` (index = line of `csv`). */
      readonly lineOf: readonly number[];
    }
  | { readonly ok: false; readonly reason: "empty" | "malformed" }
  | { readonly ok: false; readonly reason: "columns"; readonly missing: readonly RosterColumn[] };

/** A header name as compared: no case, no diacritics, single spaces. */
export const headerKey = (name: string): string =>
  name.normalize("NFD").replace(/[̀-ͯ]/gu, "").replace(/đ/gu, "d").replace(/Đ/gu, "D").toLowerCase().replace(/\s+/gu, " ").trim();

type Record_ = { readonly line: number; readonly cells: readonly string[] };

/**
 * Strict RFC 4180 records with the line each starts on, or null when the text is not valid CSV: a quote left open, a
 * quote inside an unquoted cell, or anything but a separator or a line end after a closing quote. Nothing is
 * silently changed: `a"b` is refused, never read as `ab`.
 */
function recordsOf(text: string, separator: string): Record_[] | null {
  const records: Record_[] = [];
  let cells: string[] = [];
  let cell = "";
  let state: "fresh" | "plain" | "quoted" | "closed" = "fresh";
  let line = 1;
  let start = 1;
  const end = () => { cells.push(cell); records.push({ line: start, cells }); cells = []; cell = ""; state = "fresh"; };
  for (let at = 0; at < text.length; at += 1) {
    const char = text[at]!;
    if (state === "quoted") {
      if (char === '"') {
        if (text[at + 1] === '"') { cell += '"'; at += 1; } else state = "closed";
      } else {
        if (char === "\n" || (char === "\r" && text[at + 1] !== "\n")) line += 1;
        cell += char;
      }
    } else if (char === separator) { cells.push(cell); cell = ""; state = "fresh"; }
    else if (char === "\r" || char === "\n") {
      if (char === "\r" && text[at + 1] === "\n") at += 1;
      end(); line += 1; start = line;
    } else if (state === "closed") return null;
    else if (char === '"') { if (state !== "fresh") return null; state = "quoted"; }
    else { cell += char; state = "plain"; }
  }
  if (state === "quoted") return null;
  if (cell !== "" || cells.length > 0 || state === "closed") end();
  return records;
}

function columnsOf(cells: readonly string[], source: RosterSource): Partial<Record<RosterColumn, number>> {
  const found: Partial<Record<RosterColumn, number>> = {};
  cells.forEach((name, at) => {
    const key = headerKey(name);
    for (const column of ROSTER_COLUMNS) {
      if (found[column] === undefined && COLUMNS[source][column].includes(key)) found[column] = at;
    }
  });
  return found;
}

const quote = (cell: string): string => (/[;"\r\n]/u.test(cell) ? `"${cell.replace(/"/gu, '""')}"` : cell);
const breaks = (cell: string): number => (cell.match(/\r\n|\r|\n/gu) ?? []).length;

type Found = { readonly records: readonly Record_[]; readonly at: number; readonly columns: Partial<Record<RosterColumn, number>> };

/** The header among the first lines with this separator: the first naming all three columns, else the fullest. */
function headerWith(text: string, separator: string, source: RosterSource): Found | null {
  const records = recordsOf(text, separator)?.filter((r) => r.cells.some((c) => c.trim() !== ""));
  if (records === undefined) return null;
  let best: Found = { records, at: 0, columns: {} };
  for (let at = 0; at < Math.min(records.length, HEADER_SEARCH_LINES); at += 1) {
    const columns = columnsOf(records[at]!.cells, source);
    if (Object.keys(columns).length > Object.keys(best.columns).length) best = { records, at, columns };
    if (Object.keys(columns).length === ROSTER_COLUMNS.length) break;
  }
  return best;
}

/** Reads an export of `source` into the server's three columns. Pure, never throws. */
export function readRosterExport(input: string, source: RosterSource): RosterRead {
  const text = input.startsWith("\uFEFF") ? input.slice(1) : input;
  const tries = SEPARATORS.map((separator) => headerWith(text, separator, source));
  const parsed = tries.filter((t): t is Found => t !== null);
  if (parsed.length === 0) return { ok: false, reason: "malformed" };
  if (parsed.every((t) => t.records.length === 0)) return { ok: false, reason: "empty" };
  const size = (t: Found) => Object.keys(t.columns).length;
  const found = parsed.reduce((a, b) => (size(b) > size(a) ? b : a));
  const missing = ROSTER_COLUMNS.filter((c) => found.columns[c] === undefined);
  // a separator whose reading was refused may be the file's own: then the text is malformed, not missing columns
  if (missing.length > 0) return parsed.length < tries.length ? { ok: false, reason: "malformed" } : { ok: false, reason: "columns", missing };

  const lines = [SERVER_HEADER];
  const lineOf: number[] = [0, found.records[found.at]!.line];
  let next = 2; // the server's line of the next record (its header is line 1)
  for (const record of found.records.slice(found.at + 1)) {
    const cells = ROSTER_COLUMNS.map((c) => record.cells[found.columns[c]!] ?? "");
    lineOf[next] = record.line;
    next += 1 + cells.reduce((n, cell) => n + breaks(cell), 0);
    lines.push(cells.map(quote).join(";"));
  }
  return { ok: true, csv: `${lines.join("\n")}\n`, rows: lines.length - 1, lineOf };
}

/** The line of the administrator's file for a line the server reports; the server's own when unknown. */
export const fileLine = (read: Extract<RosterRead, { ok: true }>, serverLine: number): number => read.lineOf[serverLine] ?? serverLine;

/** The bytes of a chosen file as text (assumption 1); null when the file is too large. */
export function decodeExport(bytes: ArrayBuffer): string | null {
  if (bytes.byteLength > MAX_FILE_BYTES) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1250").decode(bytes);
  }
}
