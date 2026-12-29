import type { Node as DocumentNode } from "@tiptap/pm/model";

import type { Sheet } from "./page-jump";

/** One block's words on a thumbnail. */
export type TileLine = { readonly heading: boolean; readonly text: string };

/** A sheet's thumbnail holds no more than it can show. */
const LINES = 12;
const CHARS = 160;

function linesOf(doc: DocumentNode, from: number, to: number): TileLine[] {
  const lines: TileLine[] = [];
  if (to <= from) return lines;
  doc.nodesBetween(from, to, (node, pos) => {
    if (lines.length >= LINES) return false;
    if (!node.isTextblock) return true;
    const text = doc.textBetween(Math.max(from, pos + 1), Math.min(to, pos + node.nodeSize - 1), " ").trim();
    if (text) lines.push({ heading: node.type.name === "heading", text: text.slice(0, CHARS) });
    return false;
  });
  return lines;
}

/**
 * IDE-V10: the words on each sheet, from the document and the places where the pages were cut, so a long work's
 * paragraphs that are not drawn are there too. The title page and the contents hold none of the document. When the
 * sheets and the cuts do not agree, no sheet gets words rather than another sheet's words.
 */
export function tileLines(doc: DocumentNode, breaks: readonly { readonly pos: number }[], sheets: readonly Sheet[]): TileLine[][] {
  const body = sheets.filter((sheet) => sheet.kind === "body");
  if (body.length !== breaks.length + 1) return sheets.map(() => []);
  const cuts = [0, ...breaks.map((b) => b.pos), doc.content.size];
  let at = 0;
  return sheets.map((sheet) => {
    if (sheet.kind !== "body") return [];
    const from = cuts[at++]!;
    return linesOf(doc, from, cuts[at]!);
  });
}

/** Find the first character on the next visual line, including in justified paragraphs. */
function lineEnd(range: Range, text: Text, from: number, bottom: number) {
  let left = from + 1;
  let right = text.length;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    range.setStart(text, mid);
    range.setEnd(text, mid + 1);
    const box = range.getBoundingClientRect();
    if (box.top + box.height / 2 < bottom) left = mid + 1;
    else right = mid;
  }
  return left;
}

/** Use the editor's measured A4 layout, including the cover, contents, inline
 * cuts and blank space. No cloned editor DOM, extra image loads or export. */
export function drawTile(canvas: HTMLCanvasElement, start: Element): boolean {
  const article = start.closest("article[data-pages]");
  if (!article || start.closest(".long-chapter-placeholder")) return false;
  const doc = article.ownerDocument;
  const walker = doc.createTreeWalker(article, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  walker.currentNode = start;
  const items: (Text | Element)[] = [];
  let footer: Element | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Element) {
      if (node.classList.contains("ductura-page-gap")) {
        footer = node.querySelector(".ductura-page-gap__f");
        break;
      }
      if (node.classList.contains("long-chapter-placeholder")) return false;
      if (node.matches("td, th, canvas")) items.push(node);
    } else if (node instanceof Text && node.data.trim() && !node.parentElement?.closest("button, [hidden], script, style")) {
      items.push(node);
    }
  }
  if (!footer) return false;
  const { left, width } = article.getBoundingClientRect();
  const top = start.getBoundingClientRect().top;
  const height = footer.getBoundingClientRect().bottom - top;
  if (width <= 0 || height <= 0) return false;
  if (footer.firstElementChild?.firstChild instanceof Text) items.push(footer.firstElementChild.firstChild);
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  canvas.width = 210;
  ctx.scale(canvas.width / width, canvas.height / height);
  ctx.translate(-left, -top);
  ctx.fillStyle = ctx.strokeStyle = getComputedStyle(canvas).color;
  ctx.textBaseline = "middle";
  const range = doc.createRange();
  for (const item of items) {
    if (item instanceof Element) {
      const box = item.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      if (item instanceof HTMLCanvasElement) {
        if (!item.width || !item.height || item.hidden) continue;
        // The editor keeps the original pixels behind a cropped image's frame.
        const frame = item.parentElement;
        ctx.save();
        if (frame && getComputedStyle(frame).overflow === "hidden") {
          const clip = frame.getBoundingClientRect();
          ctx.beginPath();
          ctx.rect(clip.x, clip.y, clip.width, clip.height);
          ctx.clip();
        }
        ctx.drawImage(item, box.x, box.y, box.width, box.height);
        ctx.restore();
      } else ctx.strokeRect(box.x, box.y, box.width, box.height);
      continue;
    }
    range.selectNodeContents(item);
    const boxes = Array.from(range.getClientRects()).filter((box) => box.width && box.height);
    if (!boxes.length || !item.parentElement) continue;
    const style = getComputedStyle(item.parentElement);
    let from = 0;
    for (const [i, box] of boxes.entries()) {
      if (from >= item.length) break;
      const to = i === boxes.length - 1 ? item.length : lineEnd(range, item, from, box.bottom);
      const words = item.data.slice(from, to).trim();
      from = to;
      if (!words) continue;
      ctx.font = `${style.fontStyle} ${style.fontWeight} ${box.height}px ${style.fontFamily}`;
      ctx.fillText(words, box.left, box.top + box.height / 2, box.width);
    }
  }
  return true;
}
