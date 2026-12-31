// ED-CIJELI (C-60): a table pasted from Excel or Word becomes a table block, as in the prototype (acad.js paste hook).
// Pure parsing lives here; the host attaches it to the editor's paste event.
import { onlyTable, rowsOfTable, tableRows } from "../../../../../editor-core/src/editor/table-blocks";
import { parseCsv } from "../sheet-import/csv";

const plural = (n: number, one: string, few: string, many: string): string => {
  const last = n % 10;
  const tail = n % 100;
  if (last === 1 && tail !== 11) return one;
  if (last >= 2 && last <= 4 && (tail < 12 || tail > 14)) return few;
  return many;
};

/**
 * Rows of a paste that is one table and nothing else: from an HTML `<table>` when there is one, else from tab-separated
 * plain text. Null when text, another table or a picture stands beside it: the editor's own paste then takes the whole
 * clipboard and puts each table in its place (editor-core table-blocks.ts), so no text is lost.
 */
export function parsePastedTable(html: string, text: string, parse: (html: string) => Document | null = clipboardDocument): string[][] | null {
  if (/<table[\s>]/i.test(html)) {
    const body = parse(html)?.body;
    const table = body && onlyTable(body);
    return table ? rowsOfTable(table) : null;
  }
  if (!text.includes("\t") || !closedFields(text)) return null;
  const rows = parseCsv(text, "\t").rows.filter((row) => row.length !== 1 || row[0] !== "");
  if (rows.length < 2 || rows.some((row) => row.length < 2)) return null;
  // Excel lets a quoted cell span lines. The editor's cells are single-line, as in the HTML path.
  return tableRows(rows.map((row) => row.map((cell) => cell.replace(/\r\n?|\n|\t/g, " ").trim())));
}

// The file importer tolerates an unfinished quoted field. Leave such a paste intact for the editor.
function closedFields(text: string): boolean {
  let quoted = false;
  const start = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] !== '"') continue;
    if (!quoted) {
      if (i === start || /[\t\r\n]/.test(text[i - 1]!)) quoted = true;
    } else if (text[i + 1] === '"') i++;
    else {
      if (i + 1 < text.length && !/[\t\r\n]/.test(text[i + 1]!)) return false;
      quoted = false;
    }
  }
  return !quoted;
}

/** The HTML of the clipboard as a document that stands outside the page: nothing in it is loaded or run. */
export function clipboardDocument(html: string): Document | null {
  try { return new DOMParser().parseFromString(html, "text/html"); } catch { return null; }
}

/** The notice after a paste: size and the reminder that title and source are still to be written. */
export function pastedTableNotice(rows: readonly (readonly string[])[]): string {
  const r = rows.length;
  const c = rows[0]?.length ?? 0;
  return `Zalijepljena je tablica: ${r} ${plural(r, "redak", "retka", "redaka")}, ${c} ${plural(c, "stupac", "stupca", "stupaca")}. Upišite naslov i izvor.`;
}
