// ED-CIJELI (C-60): a table pasted from Excel or Word becomes a table block, as in the prototype (acad.js paste hook).
// Pure parsing lives here; the host attaches it to the editor's paste event.
import { MAX_TABLE_CELLS } from "./table-commands.ts";

const plural = (n: number, one: string, few: string, many: string): string => {
  const last = n % 10;
  const tail = n % 100;
  if (last === 1 && tail !== 11) return one;
  if (last >= 2 && last <= 4 && (tail < 12 || tail > 14)) return few;
  return many;
};

/** Rows of a pasted table: from an HTML `<table>` when there is one, else from tab-separated plain text. */
export function parsePastedTable(html: string, text: string, parse: (html: string) => Document | null = defaultParse): string[][] | null {
  let rows: string[][] | null = null;
  if (/<table[\s>]/i.test(html)) {
    const table = parse(html)?.querySelector("table");
    if (table) {
      rows = [...table.rows].map((tr) => {
        const out: string[] = [];
        for (const cell of [...tr.cells]) {
          out.push((cell.textContent ?? "").replace(/\s+/g, " ").trim());
          for (let i = 1; i < (cell.colSpan || 1); i++) out.push("");
        }
        return out;
      });
    }
  } else {
    const lines = text.replace(/\r/g, "").split("\n").filter((line) => line.length > 0);
    if (lines.length >= 2 && lines.every((line) => line.includes("\t"))) rows = lines.map((line) => line.split("\t").map((cell) => cell.trim()));
  }
  if (!rows) return null;
  rows = rows.filter((row) => row.some((cell) => cell !== ""));
  let width = 0;
  for (const row of rows) if (row.length > width) width = row.length;
  if (rows.length < 1 || width < 2 || rows.length * width > MAX_TABLE_CELLS) return null;
  return rows.map((row) => [...row, ...Array<string>(width - row.length).fill("")]);
}

function defaultParse(html: string): Document | null {
  try { return new DOMParser().parseFromString(html, "text/html"); } catch { return null; }
}

/** The notice after a paste: size and the reminder that title and source are still to be written. */
export function pastedTableNotice(rows: readonly (readonly string[])[]): string {
  const r = rows.length;
  const c = rows[0]?.length ?? 0;
  return `Zalijepljena je tablica: ${r} ${plural(r, "redak", "retka", "redaka")}, ${c} ${plural(c, "stupac", "stupca", "stupaca")}. Upišite naslov i izvor.`;
}
