// TABLICA-XLSX-CSV-UVOZ-WEB: reads one sheet of an .xlsx (Office Open XML) into plain cells. No library and no DOM: the
// parts are small XML texts read with a tolerant tokenizer. What it keeps: for a formula the value Excel last
// calculated and the formula text (model.ts decides whether the editor can hold it), shared and inline strings, numbers, dates (as text d.m.yyyy.), true/false and
// error values (as text). Merged ranges are split: the value stays in the first cell and the count is reported.
// Nothing is executed and nothing outside the archive is fetched; sizes are bounded in zip.ts and by MAX_SCANNED_CELLS.
import { openZip, ZipError, type ZipArchive, type ZipFailure } from "./zip";

/** `formula` is the text with its "=", absolute markers removed; `value` is what the file last calculated (null if none). */
export type RawCell = { readonly row: number; readonly column: number; readonly value: string | number | null; readonly formula?: string };

export type SheetNotes = {
  /** Merged ranges that were split (value kept in the first cell). */
  readonly merged: number;
  /** Cells that held a formula. */
  readonly formulas: number;
  /** Cells shown as a date; they became text d.m.yyyy. */
  readonly dates: number;
  /** Cells that held an error value such as #DIV/0!; imported as that text. */
  readonly errors: number;
};

export type ParsedGrid = {
  readonly cells: readonly RawCell[];
  /** The highest row and column that hold a value (0 for an empty sheet). */
  readonly rows: number;
  readonly columns: number;
  readonly notes: SheetNotes;
};

export type XlsxFailure = ZipFailure | "no_workbook" | "bad_xml" | "no_sheet" | "too_many_cells";
export class XlsxError extends Error {
  constructor(readonly code: XlsxFailure) { super(code); }
}

export type XlsxSheetInfo = { readonly name: string; readonly hidden: boolean };
export type XlsxBook = {
  readonly sheets: readonly XlsxSheetInfo[];
  readSheet(index: number): Promise<ParsedGrid>;
};

/** More cells than this in one sheet part (empty ones included) are refused before they are all read. */
export const MAX_SCANNED_CELLS = 200_000;
const MAX_SHARED_STRINGS = 200_000;
/** Longer formula text is not looked at (the editor holds 500 characters). */
const MAX_FORMULA_TEXT = 500;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-z]+);/g, (whole, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[body] ?? whole;
  });
}

const utf8 = new TextDecoder("utf-8");
const textOf = async (zip: ZipArchive, name: string): Promise<string | null> => {
  const bytes = await zip.read(name);
  return bytes === null ? null : utf8.decode(bytes);
};

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*("([^"]*)"|'([^']*)')`).exec(tag);
  return m === null ? null : decodeXml(m[2] ?? m[3] ?? "");
}

/** The text of the <t> children of one <si> or <is>, without phonetic runs. */
function runsText(xml: string): string {
  const body = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let out = "";
  for (const m of body.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) out += decodeXml(m[1] ?? "");
  return out;
}

function sharedStrings(xml: string | null): string[] {
  if (xml === null) return [];
  const out: string[] = [];
  for (const m of xml.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)) {
    if (out.length >= MAX_SHARED_STRINGS) throw new XlsxError("too_many_cells");
    out.push(runsText(m[1] ?? ""));
  }
  return out;
}

const BUILTIN_DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
function isDateFormat(code: string): boolean {
  const bare = code.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, "").replace(/_./g, "");
  return /[dmyhs]/i.test(bare) && !/^(general|@)$/i.test(bare.trim());
}

/** Per cell-format index: is it a date format. */
function dateStyles(xml: string | null): boolean[] {
  if (xml === null) return [];
  const custom = new Map<number, boolean>();
  for (const m of xml.matchAll(/<numFmt\b([^>]*?)\/?>/g)) {
    const id = Number(attr(m[1]!, "numFmtId"));
    const code = attr(m[1]!, "formatCode");
    if (Number.isInteger(id) && code !== null) custom.set(id, isDateFormat(code));
  }
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml);
  if (xfs === null) return [];
  const out: boolean[] = [];
  for (const m of xfs[1]!.matchAll(/<xf\b([^>]*?)(?:\/>|>)/g)) {
    const id = Number(attr(m[1]!, "numFmtId") ?? 0);
    out.push(custom.get(id) ?? BUILTIN_DATE_IDS.has(id));
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** An Excel serial date as "d.m.yyyy." (with " hh:mm" when it has a time of day); null when it is not a usable date. */
export function serialToDateText(serial: number, date1904: boolean): string | null {
  if (!Number.isFinite(serial) || serial < 0 || serial > 2_958_465) return null;
  const whole = Math.floor(serial);
  let origin: number;
  if (date1904) origin = Date.UTC(1904, 0, 1);
  // The 1900 system has a 29 February 1900 that never existed (serial 60): it is no date, and serials above it are one high.
  else if (whole === 60) return null;
  else origin = whole < 60 ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30);
  const when = new Date(origin + whole * 86_400_000);
  const minutes = Math.round((serial - whole) * 1440);
  const day = `${when.getUTCDate()}.${when.getUTCMonth() + 1}.${when.getUTCFullYear()}.`;
  if (minutes === 0 || minutes >= 1440) return day;
  return `${day} ${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** A column letters string ("A", "AA") to its number; 0 when it is not letters. */
function columnNumber(letters: string): number {
  let n = 0;
  for (const ch of letters) {
    const c = ch.charCodeAt(0) - 64;
    if (c < 1 || c > 26) return 0;
    n = n * 26 + c;
    if (n > 16_384) return 0;
  }
  return n;
}

function parseRef(ref: string): { row: number; column: number } | null {
  const m = /^\$?([A-Z]{1,3})\$?([0-9]{1,7})$/.exec(ref);
  if (m === null) return null;
  const column = columnNumber(m[1]!);
  const row = Number(m[2]);
  return column > 0 && row > 0 ? { row, column } : null;
}

const REFERENCE = /(?<![A-Za-z0-9_.$])(\$?)([A-Z]{1,3})(\$?)([0-9]{1,7})(?![A-Za-z0-9_(])/gi;

function columnLetters(column: number): string {
  let out = "";
  for (let n = column; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
  return out;
}

/**
 * The formula moved down and right by the given distance, with the "$" markers dropped (the editor has none; the
 * reference they fixed does not move). Texts in quotes are left alone. Null when a reference would leave the grid.
 */
export function moveFormula(text: string, rows: number, columns: number): string | null {
  let lost = false;
  const out = text.split(/("(?:[^"]|"")*")/).map((part, i) => i % 2 === 1 ? part : part.replace(REFERENCE,
    (_whole, fixedColumn: string, letters: string, fixedRow: string, digits: string) => {
      const column = columnNumber(letters.toUpperCase()) + (fixedColumn ? 0 : columns);
      const row = Number(digits) + (fixedRow ? 0 : rows);
      if (column < 1 || row < 1) lost = true;
      return `${columnLetters(column)}${row}`;
    })).join("");
  return lost ? null : out;
}

type Shared = Map<string, { readonly text: string; readonly row: number; readonly column: number }>;

/** The formula of one cell, or null. Array and data-table formulas are not taken: only their values make sense here. */
function formulaOf(inner: string, at: { row: number; column: number }, shared: Shared): string | null {
  const f = /<f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/.exec(inner);
  if (f === null) return null;
  const type = attr(f[1]!, "t");
  if (type === "array" || type === "dataTable") return null;
  const si = type === "shared" ? attr(f[1]!, "si") : null;
  const written = f[2] === undefined || f[2].length > MAX_FORMULA_TEXT * 6 ? "" : decodeXml(f[2]);
  let moved: string | null = null;
  if (written !== "" && written.length <= MAX_FORMULA_TEXT) {
    moved = moveFormula(written, 0, 0);
    if (si !== null) shared.set(si, { text: written, ...at });
  } else if (written === "" && si !== null) {
    const master = shared.get(si);
    if (master !== undefined) moved = moveFormula(master.text, at.row - master.row, at.column - master.column);
  }
  return moved === null ? null : `=${moved}`;
}

function relationTargets(xml: string | null): Map<string, string> {
  const out = new Map<string, string>();
  if (xml === null) return out;
  for (const m of xml.matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
    const id = attr(m[1]!, "Id");
    const target = attr(m[1]!, "Target");
    if (id !== null && target !== null) out.set(id, target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`);
  }
  return out;
}

function readSheetXml(xml: string, strings: readonly string[], dates: readonly boolean[], date1904: boolean): ParsedGrid {
  const cells: RawCell[] = [];
  let scanned = 0;
  let formulas = 0;
  let dateCount = 0;
  let errors = 0;
  const shared: Shared = new Map();
  for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    scanned += 1;
    if (scanned > MAX_SCANNED_CELLS) throw new XlsxError("too_many_cells");
    const open = m[1]!;
    const inner = m[2] ?? "";
    const at = parseRef(attr(open, "r") ?? "");
    if (at === null) continue;
    const type = attr(open, "t") ?? "n";
    const style = Number(attr(open, "s") ?? 0);
    const hasFormula = /<f\b/.test(inner);
    const v = /<v\b[^>]*?>([\s\S]*?)<\/v>/.exec(inner);
    const raw = v === null ? null : decodeXml(v[1]!);
    let value: string | number | null = null;
    if (type === "s") {
      const index = raw === null ? -1 : Number(raw);
      value = Number.isInteger(index) && index >= 0 && index < strings.length ? strings[index]! : null;
    } else if (type === "inlineStr") {
      const is = /<is\b[^>]*?>([\s\S]*?)<\/is>/.exec(inner);
      value = is === null ? null : runsText(is[1]!);
    } else if (type === "str") {
      value = raw;
    } else if (type === "b") {
      value = raw === null ? null : raw.trim() === "1" ? "ISTINA" : "NEPRAVDA";
    } else if (type === "e") {
      if (raw !== null && raw !== "") { value = raw; errors += 1; }
    } else if (type === "d") {
      value = raw;
    } else if (raw !== null && raw.trim() !== "") {
      const number = Number(raw);
      if (Number.isFinite(number)) {
        const date = dates[style] === true ? serialToDateText(number, date1904) : null;
        if (date !== null) { value = date; dateCount += 1; } else value = number;
      }
    }
    if (hasFormula) formulas += 1;
    const formula = hasFormula ? formulaOf(inner, at, shared) : null;
    if (formula !== null) cells.push({ row: at.row, column: at.column, value, formula });
    else if (value !== null && value !== "") cells.push({ row: at.row, column: at.column, value });
    else if (hasFormula) cells.push({ row: at.row, column: at.column, value: null });
  }
  const merged = mergedCount(xml);
  // Inside a merged range only the first cell keeps its value (Excel does the same); the rest are dropped.
  const kept = merged.ranges.length === 0 ? cells : cells.filter((cell) => !merged.ranges.some((r) =>
    cell.row >= r.top && cell.row <= r.bottom && cell.column >= r.left && cell.column <= r.right && !(cell.row === r.top && cell.column === r.left)));
  let keptRows = 0;
  let keptColumns = 0;
  for (const cell of kept) { keptRows = Math.max(keptRows, cell.row); keptColumns = Math.max(keptColumns, cell.column); }
  return { cells: kept, rows: keptRows, columns: keptColumns, notes: { merged: merged.ranges.length, formulas, dates: dateCount, errors } };
}

function mergedCount(xml: string): { ranges: { top: number; left: number; bottom: number; right: number }[] } {
  const ranges: { top: number; left: number; bottom: number; right: number }[] = [];
  for (const m of xml.matchAll(/<mergeCell\b([^>]*?)\/?>/g)) {
    const ref = attr(m[1]!, "ref");
    if (ref === null) continue;
    const [from, to] = ref.split(":");
    const a = parseRef(from ?? "");
    const b = parseRef(to ?? from ?? "");
    if (a === null || b === null) continue;
    ranges.push({ top: Math.min(a.row, b.row), bottom: Math.max(a.row, b.row), left: Math.min(a.column, b.column), right: Math.max(a.column, b.column) });
  }
  return { ranges };
}

/** Opens a workbook: its sheet names now, one sheet's cells on demand. Throws XlsxError. */
export async function openXlsx(bytes: Uint8Array): Promise<XlsxBook> {
  let zip: ZipArchive;
  try {
    zip = openZip(bytes);
  } catch (error) {
    if (error instanceof ZipError) throw new XlsxError(error.code);
    throw error;
  }
  const guard = async <T>(run: () => Promise<T>): Promise<T> => {
    try { return await run(); } catch (error) {
      if (error instanceof ZipError) throw new XlsxError(error.code);
      throw error;
    }
  };
  const workbook = await guard(() => textOf(zip, "xl/workbook.xml"));
  if (workbook === null) throw new XlsxError("no_workbook");
  const rels = relationTargets(await guard(() => textOf(zip, "xl/_rels/workbook.xml.rels")));
  const sheets: { name: string; hidden: boolean; part: string }[] = [];
  for (const m of workbook.matchAll(/<sheet\b([^>]*?)\/?>/g)) {
    const name = attr(m[1]!, "name");
    const rid = attr(m[1]!, "r:id");
    const part = rid === null ? undefined : rels.get(rid);
    if (name === null || part === undefined) continue;
    sheets.push({ name, hidden: (attr(m[1]!, "state") ?? "visible") !== "visible", part });
  }
  if (sheets.length === 0) throw new XlsxError("no_sheet");
  const date1904 = /<workbookPr\b[^>]*date1904\s*=\s*"(1|true)"/.test(workbook);
  return {
    sheets: sheets.map(({ name, hidden }) => ({ name, hidden })),
    async readSheet(index) {
      const sheet = sheets[index];
      if (sheet === undefined) throw new XlsxError("no_sheet");
      const [xml, strings, styles] = await guard(async () => [
        await textOf(zip, sheet.part), await textOf(zip, "xl/sharedStrings.xml"), await textOf(zip, "xl/styles.xml"),
      ] as const);
      if (xml === null) throw new XlsxError("no_sheet");
      return readSheetXml(xml, sharedStrings(strings), dateStyles(styles), date1904);
    },
  };
}
