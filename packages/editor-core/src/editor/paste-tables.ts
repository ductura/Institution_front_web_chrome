import { isAllowedText } from "../document/document/forbidden";
import { MAX_TABLE_CELLS, MAX_TABLE_CELL_CODE_POINTS } from "../document/document/schema";
import { missingPicture } from "./word-paste";

/** Accepts the fields of a table block when the document would (`validBlockAtom("table", …)` of extensions-v4). */
export type ValidTable = (fields: Record<string, unknown>) => boolean;

const OUTER_TABLE = "table:not(table table)";

const squash = (text: string | null | undefined): string => (text ?? "").replace(/\s+/gu, " ").trim();

// ED-POB-92: a standalone table can bypass wordPaste. Replace images with text in the
// inert clipboard tree or a copy of a cell, without ever consulting the image source.
function markPictures(images: NodeListOf<HTMLImageElement>): boolean {
  for (const image of images) {
    const label = squash(image.getAttribute("alt") || image.getAttribute("aria-label"));
    image.replaceWith(missingPicture(label));
  }
  return images.length > 0;
}

/** The text of a cell on one line: a line break or the end of a block in it parts two words, also with no space in the HTML. */
function cellText(cell: HTMLTableCellElement): string {
  const read = cell.cloneNode(true) as HTMLTableCellElement;
  markPictures(read.querySelectorAll("img"));
  read.querySelectorAll("br, p, div, li, td, th, h1, h2, h3, h4, h5, h6").forEach((el) => el.after(" "));
  return squash(read.textContent);
}

// SIG-EDITOR-WEB: colspan and rowspan come from the clipboard, so a span of thousands would build a huge grid before
// the size check in `tableRows`. Every place written counts against a budget (rows left empty are dropped later,
// hence the margin over MAX_TABLE_CELLS), spans end at the table's last row, and the parse stops when it runs out.
const GRID_BUDGET = 4 * MAX_TABLE_CELLS;

/** The grid of an HTML table, or null when its spans ask for more places than any table the editor accepts. */
function gridOf(table: HTMLTableElement): string[][] | null {
  const trs = [...table.rows];
  if (trs.length > GRID_BUDGET) return null;
  let budget = GRID_BUDGET;
  // A cell spanning rows keeps its columns taken in the rows below (Codex review of 1724e833), so the values
  // after it stay in their own columns; the spanned places are left empty, as for colSpan.
  const taken: boolean[][] = [];
  const rows: string[][] = [];
  for (const [r, tr] of trs.entries()) {
    const out: string[] = [];
    const busy = taken[r] ?? [];
    let col = 0;
    const skipTaken = () => { while (busy[col]) { out[col] = out[col] ?? ""; col += 1; } };
    for (const cell of [...tr.cells]) {
      skipTaken();
      const across = Math.max(1, cell.colSpan || 1);
      const down = Math.min(Math.max(1, cell.rowSpan || 1), trs.length - r);
      budget -= across * down;
      if (budget < 0) return null;
      for (let i = 0; i < across; i++) out[col + i] = i === 0 ? cellText(cell) : "";
      for (let below = 1; below < down; below++) {
        const row = (taken[r + below] ??= []);
        for (let i = 0; i < across; i++) row[col + i] = true;
      }
      col += across;
    }
    skipTaken();
    rows.push(Array.from(out, (cell) => cell ?? ""));
  }
  return rows;
}

/** A full rectangle without the empty rows, or null when it is not a table the editor holds (one column, too large). */
export function tableRows(raw: readonly (readonly string[])[]): string[][] | null {
  const rows = raw.filter((row) => row.some((cell) => cell !== ""));
  let width = 0;
  for (const row of rows) if (row.length > width) width = row.length;
  if (rows.length < 1 || width < 2 || rows.length * width > MAX_TABLE_CELLS) return null;
  return rows.map((row) => [...row, ...Array<string>(width - row.length).fill("")]);
}

/** The cells of an HTML table as the editor's table block holds them, or null. */
export function rowsOfTable(table: HTMLTableElement): string[][] | null {
  const grid = gridOf(table);
  return grid && tableRows(grid);
}

/** The table that is all a pasted document holds: no caption, other table, text or picture beside it; null otherwise. */
export function onlyTable(root: ParentNode & Node): HTMLTableElement | null {
  const tables = root.querySelectorAll<HTMLTableElement>(OUTER_TABLE);
  if (tables.length !== 1 || squash(tables[0]!.caption?.textContent) !== "") return null;
  const rest = root.cloneNode(true) as ParentNode & Node;
  rest.querySelectorAll(`${OUTER_TABLE}, style, script, title, xml, template`).forEach((el) => el.remove());
  return squash(rest.textContent) === "" && !rest.querySelector("img, svg, [data-atom]") ? tables[0]! : null;
}

/** A clipboard rectangle for existing cells. Unlike a new table block, one column is
 * meaningful, and dropping a blank row or padding a short one would overwrite neighbours.
 * Never mount clipboard markup or turn a merged cell into a set of empty targets. */
export function htmlCellRange(html: string): string[][] | null {
  if (html.length > 2_000_000 || !/<table[\s>]/iu.test(html) || html.includes("\0")) return null;
  // Parse only in an inert template in a separate document. Reject clipboard template tags
  // before parsing so the input cannot close the wrapper and start loading resources.
  if (/<\/?template/iu.test(html)) return null;
  const page = new DOMParser().parseFromString(`<!doctype html><template>${html}`, "text/html");
  const root = page.head.querySelector("template")?.content;
  if (!root) return null;
  if (root.querySelector("table table, [data-atom], svg, math, iframe, object, embed, video, audio, input, select, textarea")) return null;
  const table = root.querySelector("table");
  const width = table?.rows[0]?.cells.length;
  if (!table || !width || table.rows.length * width > MAX_TABLE_CELLS) return null;
  if (table.querySelector("caption, script, style, template, [hidden]") || onlyTable(root) !== table) return null;
  const rows: string[][] = [];
  for (const tr of table.rows) {
    if (tr.cells.length !== width) return null;
    const row: string[] = [];
    for (const cell of tr.cells) {
      if (cell.rowSpan !== 1 || cell.colSpan !== 1) return null;
      const text = cellText(cell);
      if (text && !isAllowedText(text, MAX_TABLE_CELL_CODE_POINTS)) return null;
      row.push(text);
    }
    rows.push(row);
  }
  // An empty HTML shell alone must not offer to clear the destination.
  return rows.some(row => row.some(text => text !== "")) ? rows : null;
}

/**
 * Each table of the pasted HTML becomes the editor's table block at its own place, so the text around it is pasted by
 * the ordinary path. A table the document would refuse stays as it is and its cells arrive as text: nothing is lost.
 * The editor's own clipboard already holds its blocks (`data-atom`) and is left alone.
 */
export function pastedTables(html: string, valid: ValidTable): string {
  if (html.length > 2_000_000 || !/<table[\s>]/iu.test(html)) return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content;
  if (root.querySelector("[data-atom]")) return html;
  let changed = false;
  for (const table of root.querySelectorAll<HTMLTableElement>(OUTER_TABLE)) {
    // Keep the marker in the plain-text fallback too, e.g. when it takes the cell over its limit.
    if (markPictures(table.querySelectorAll<HTMLImageElement>("td img, th img"))) changed = true;
    const rows = rowsOfTable(table);
    if (!rows) continue;
    const title = squash(table.caption?.textContent);
    const fields = { rows, header: false, stripes: false, landscape: false, ...(title ? { title } : {}) };
    if (!valid(fields)) continue;
    const block = table.ownerDocument.createElement("div");
    block.setAttribute("data-atom", "table");
    block.setAttribute("data-fields", JSON.stringify(fields));
    table.replaceWith(block);
    changed = true;
  }
  return changed ? template.innerHTML : html;
}
