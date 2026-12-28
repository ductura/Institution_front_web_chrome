// How tall a block of the sheet is and where its lines stand, with the page gaps already drawn inside it taken out. Read from the
// drawn elements only, so the editor's text (paged-plugin.ts) and the replay's (shared/work-paper/pages.ts) are measured the same way.
import { cssZoomOf } from "@ductura/ui";

export const GAP_CLASS = "ductura-page-gap";

export type BlockBox = { readonly height: number; readonly marginTop: number; readonly zoom: number };
/** A drawn line in screen px. */
export type LineBox = { readonly top: number; readonly left: number; readonly bottom: number };

/**
 * Reads the sheet as if no page were cut inside a paragraph. A gap drawn there starts a new line, so after the lines moved
 * (a turned phone, a font that arrived) it would stand in the middle of one and the page would go on being cut there.
 * The sheet keeps its height meanwhile: a shorter one would scroll the reader up.
 */
export function withoutCuts<T>(sheet: HTMLElement, read: () => T): T {
  // A placeholder has no text to rewrap. Its gap is a direct child and blockBox
  // already subtracts that height. Keep this selector in sync with Paged.module.css.
  if (!sheet.querySelector(`:not(.long-chapter-placeholder) > .${GAP_CLASS}[data-inline]`)) return read();
  const { minHeight } = sheet.style;
  sheet.style.minHeight = `${Math.ceil(sheet.getBoundingClientRect().height / (cssZoomOf(sheet) || 1))}px`;
  sheet.dataset.measuring = "";
  try {
    return read();
  } finally {
    delete sheet.dataset.measuring;
    sheet.style.minHeight = minHeight;
  }
}

/** The block's height with its margins; the gaps are not counted. */
export function blockBox(dom: HTMLElement): BlockBox {
  const style = window.getComputedStyle(dom);
  // The rect is in screen px; under the editor's zoom (ED-TECNA-LJESTVICA) it is divided back, so the pages break the same at any width.
  const zoom = cssZoomOf(dom);
  const marginTop = parseFloat(style.marginTop) || 0;
  const inner = [...dom.querySelectorAll<HTMLElement>(`.${GAP_CLASS}`)].reduce((sum, gap) => sum + gap.getBoundingClientRect().height, 0);
  const height = (dom.getBoundingClientRect().height - inner) / zoom + marginTop + (parseFloat(style.marginBottom) || 0);
  return { height, marginTop, zoom };
}

/** The lines the block's text is drawn in, from the top; `skip` names what is no text of a line, the gaps always. */
export function lineBoxes(dom: HTMLElement, skip = `.${GAP_CLASS}`): LineBox[] {
  const tops: { top: number; left: number; bottom: number }[] = [];
  const walker = dom.ownerDocument.createTreeWalker(dom, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement?.closest(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const range = dom.ownerDocument.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (!rect.height) continue;
      const line = tops.find((t) => Math.abs(t.top - rect.top) < 2);
      if (!line) tops.push({ top: rect.top, left: rect.left, bottom: rect.bottom });
      else if (rect.left < line.left) line.left = rect.left;
    }
  }
  return tops.sort((a, b) => a.top - b.top);
}

/** A line's top from the block's outer top, as if no gap were drawn above it. */
export function lineTopIn(dom: HTMLElement, { marginTop, zoom }: BlockBox): (line: LineBox) => number {
  const box = dom.getBoundingClientRect();
  const gaps = [...dom.querySelectorAll<HTMLElement>(`.${GAP_CLASS}`)].map((gap) => gap.getBoundingClientRect());
  return (line) => {
    const above = gaps.reduce((sum, gap) => gap.top < line.top ? sum + gap.height : sum, 0);
    return (line.top - box.top - above) / zoom + marginTop;
  };
}

const LETTER = /\p{L}/u;
/** A line that starts inside a word (a hyphenated break) is cut at the start of that word, so no word is split without its hyphen. */
export const insideWord = (before: string, after: string) => LETTER.test(before) && LETTER.test(after);
