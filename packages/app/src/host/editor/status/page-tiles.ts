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

/** Coalesce late image decoding, edits and replacement of page cuts while the dialog is open. */
export function watchSheets(article: HTMLElement, refresh: () => void) {
  let frame: number | undefined;
  function schedule() {
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      refresh();
    });
  }
  const changes = new MutationObserver(schedule);
  changes.observe(article, {
    subtree: true, childList: true, characterData: true,
    attributeFilter: ["hidden", "width", "height", "style", "class", "data-pages", "data-end"],
  });
  const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(schedule);
  resize?.observe(article);
  article.addEventListener("load", schedule, true);
  return () => {
    changes.disconnect();
    resize?.disconnect();
    article.removeEventListener("load", schedule, true);
    if (frame !== undefined) cancelAnimationFrame(frame);
  };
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
  const head = start.getBoundingClientRect();
  const foot = footer.getBoundingClientRect();
  const style = getComputedStyle(article);
  const zoom = width / (parseFloat(style.getPropertyValue("--pg-w")) || width);
  const margin = (name: string) => (parseFloat(style.getPropertyValue(name)) || 0) * zoom;
  // Compact view collapses the head and hides the foot. Reconstruct their
  // margins around the text area, excluding the inter-page band.
  const top = head.top - (start !== article && !head.height ? margin("--pg-mt") : 0);
  const bottom = foot.height ? foot.bottom
    : (footer.parentElement?.querySelector(".ductura-page-gap__g") ?? footer.parentElement!)
      .getBoundingClientRect().top + margin("--pg-mb");
  const height = bottom - top;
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
    // One layout read per text run. At thumbnail scale approximate where
    // words wrap by the measured widths, keeping every line in its real box.
    const chars = Array.from(item.data);
    let remaining = boxes.reduce((sum, box) => sum + box.width, 0);
    let from = 0;
    for (const [i, box] of boxes.entries()) {
      const count = Math.round((chars.length - from) * box.width / remaining);
      const to = i === boxes.length - 1 ? chars.length : from + count;
      remaining -= box.width;
      const words = chars.slice(from, to).join("").trim();
      from = to;
      if (!words) continue;
      ctx.font = `${style.fontStyle} ${style.fontWeight} ${box.height}px ${style.fontFamily}`;
      ctx.fillText(words, box.left, box.top + box.height / 2, box.width);
    }
  }
  return true;
}
