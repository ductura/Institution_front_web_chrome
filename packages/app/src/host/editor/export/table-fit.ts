// Whether every row of a table surely fits a page. Only then are its rows marked as whole in the Word file: beside
// a row taller than a page LibreOffice can cut off text or leave a row out, also when only the heading row is marked.
// So the height is estimated from above, for the widest usual font, and a table with a row near the height of a page
// may have its rows divided: no text is lost. The server's copy of this rule is `server/downloads/export/table-fit.ts` in Institution_server.
import type { TableNode } from "../../../../../editor-core/src/document/document/index.ts";

/** Twips: the size of the text, the height of one of its lines, and the space beside the text of a cell. */
const SIZE = 240;
const LINE = SIZE * 1.25;
const CELL_SIDES = 240;
const PARAGRAPH_AFTER = 120;
const BOLD = 1.1;

/** The widths of characters in shares of the size, not smaller than in Times New Roman or Arial. */
function shareOf(char: string): number {
  if (/[ijltfrI .,;:!'()|-]/u.test(char)) return 0.36;
  if (/[mwMW@%]/u.test(char)) return 1;
  if (/\p{Lu}/u.test(char)) return 0.82;
  return /[\p{Ll}\d]/u.test(char) ? 0.6 : 1;
}

function linesOf(text: string, room: number): number {
  let lines = 1;
  let used = 0;
  for (const word of text.split(" ")) {
    const width = [...word].reduce((all, char) => all + shareOf(char), 0);
    if (used > 0 && used + shareOf(" ") + width > room) { lines += 1; used = 0; }
    if (width > room) lines += Math.ceil(width / room) - 1;
    used += (used > 0 ? shareOf(" ") : 0) + Math.min(width, room);
  }
  return lines;
}

/** Each row surely fits a page of this text height under the heading row. */
export function everyRowFits(node: TableNode, columnWidth: number, pageHeight: number): boolean {
  const heights = node.rows.map(() => 0);
  node.rows.forEach((row, r) => row.forEach((text, c) => {
    const merge = node.merges?.find((m) => m.row === r && m.column === c);
    const em = SIZE * (node.header && r === 0 ? BOLD : 1);
    const room = Math.max(1, (columnWidth * (merge?.columnSpan ?? 1) - CELL_SIDES) / em);
    const height = linesOf(text, room) * LINE + PARAGRAPH_AFTER;
    // Any row of a merged area may have to grow for its text.
    for (let at = r; at < r + (merge?.rowSpan ?? 1) && at < heights.length; at += 1) heights[at] = Math.max(heights[at]!, height);
  }));
  const heading = node.header ? heights[0] ?? 0 : 0;
  return heights.every((height, r) => height + (r === 0 ? 0 : heading) <= pageHeight);
}
