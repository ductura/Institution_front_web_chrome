// A rectangle of table cells from pasted HTML, for a paste into an existing table. parse5 is about 55 kB (gzip)
// and only this needs it, so this file loads on demand (table-reader.ts) and nothing else may import it directly.
import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";
import { isAllowedText } from "../document/document/forbidden";
import { MAX_TABLE_CELLS, MAX_TABLE_CELL_CODE_POINTS } from "../document/document/schema";
import { missingPicture } from "./word-paste";

const squash = (text: string | null | undefined): string => (text ?? "").replace(/\s+/gu, " ").trim();

type ClipNode = DefaultTreeAdapterTypes.ChildNode;
type ClipElement = DefaultTreeAdapterTypes.Element;
const attribute = (node: ClipElement, name: string) => node.attrs.find(a => a.name === name)?.value;
const elements = (node: ClipElement) => node.childNodes.filter((child): child is ClipElement => "tagName" in child);
const forbidden = new Set(["svg", "math", "iframe", "object", "embed", "video", "audio", "input", "select", "textarea"]);
const breaks = new Set(["br", "p", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6"]);

// Only a plain data tree is inspected. No clipboard markup, including stylesheet URLs,
// custom elements and picture sources, is ever given to the browser's HTML parser.
function clipboardTable(html: string): ClipElement | null {
  const pending: ClipNode[] = parseFragment(html).childNodes.slice();
  let table: ClipElement | null = null;
  while (pending.length) {
    const node = pending.pop()!;
    if ("value" in node && squash(node.value)) return null;
    if (!("tagName" in node)) continue;
    if (forbidden.has(node.tagName) || attribute(node, "data-atom") !== undefined) return null;
    if (node.tagName === "table") {
      if (table) return null;
      table = node;
    } else if (node.tagName === "img") return null;
    else if (!["style", "script", "title", "xml"].includes(node.tagName)) {
      for (const child of node.childNodes) pending.push(child);
    }
  }
  return table;
}

function clipboardCell(cell: ClipElement): string | null {
  const pending: (ClipNode | " ")[] = cell.childNodes.slice().reverse();
  const parts: string[] = [];
  while (pending.length) {
    const node = pending.pop()!;
    if (node === " ") parts.push(node);
    else if ("value" in node) parts.push(node.value);
    else if ("tagName" in node) {
      if (node.tagName === "img") {
        parts.push(missingPicture(squash(attribute(node, "alt") || attribute(node, "aria-label"))));
      } else {
        if (breaks.has(node.tagName)) pending.push(" ");
        for (let i = node.childNodes.length - 1; i >= 0; i--) pending.push(node.childNodes[i]!);
      }
    }
  }
  const value = squash(parts.join(""));
  return !value || isAllowedText(value, MAX_TABLE_CELL_CODE_POINTS) ? value : null;
}

/** Preserve every position in a rectangular range, including blank cells and rows. */
export function htmlCellRange(html: string): string[][] | null {
  if (html.length > 2_000_000 || !/<table[\s>]/iu.test(html) || html.includes("\0") || /<\/?template/iu.test(html)) return null;
  const table = clipboardTable(html);
  if (!table) return null;
  const pending = [table];
  while (pending.length) {
    const node = pending.pop()!;
    if ((node !== table && node.tagName === "table") || forbidden.has(node.tagName)
      || ["caption", "script", "style", "template"].includes(node.tagName)
      || attribute(node, "data-atom") !== undefined || attribute(node, "hidden") !== undefined) return null;
    for (const child of elements(node)) pending.push(child);
  }
  const sections = elements(table);
  // HTMLTableElement.rows presents headers first and footers last, regardless of source order.
  const trs = ["thead", "tbody", "tfoot"].flatMap(kind => sections.filter(section => section.tagName === kind)
    .flatMap(section => elements(section).filter(child => child.tagName === "tr")));
  const width = trs[0] && elements(trs[0]).length;
  if (!width || trs.length * width > MAX_TABLE_CELLS) return null;
  const rows: string[][] = [];
  for (const tr of trs) {
    const cells = elements(tr);
    if (cells.length !== width) return null;
    const row: string[] = [];
    for (const cell of cells) {
      if ((cell.tagName !== "th" && cell.tagName !== "td") || (attribute(cell, "rowspan") ?? "1") !== "1"
        || (attribute(cell, "colspan") ?? "1") !== "1") return null;
      const text = clipboardCell(cell);
      if (text === null) return null;
      row.push(text);
    }
    rows.push(row);
  }
  return rows.some(row => row.some(text => text !== "")) ? rows : null;
}
