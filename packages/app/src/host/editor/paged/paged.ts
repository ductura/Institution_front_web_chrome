// ED-133 (prototype pages.js `pgToggle`, "List podijeljen na stranice"): the sheet is cut into A4 pages
// measured in the browser from the faculty's page format (font, size, spacing, margins). The cut falls
// between blocks, a heading stays with the text after it. Only a view: the document does not change and
// the exact break comes from the export. The choice is the person's, kept in this browser.
import { PAGE_WIDTH_CM, textHeightCm, type PageFormat } from "@/components/editor/pages/page-format";

const KEY = "ductura:editor:paged";
const EVENT = "ductura:paged";
/** Below this width of the text the pages are not drawn (the prototype's 640 px of sheet). */
export const MIN_WIDTH_PX = 640;
const PT_CM = 0.03528;

export type Block = { readonly pos: number; readonly height: number; readonly heading: boolean };
export type Break = { readonly pos: number; readonly page: number };

export type Geometry = {
  /** Pixels in a centimetre of the sheet as it is drawn now. */
  readonly px: number;
  /** Height of the text on one page, in pixels. */
  readonly textHeight: number;
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly font: string;
};

/** The page in pixels for a text this wide: the text width is the page less its side margins. */
export function geometryOf(format: PageFormat, textWidthPx: number): Geometry {
  const px = textWidthPx / (PAGE_WIDTH_CM - format.margins.left - format.margins.right);
  return {
    px,
    textHeight: textHeightCm(format) * px,
    fontSize: format.size * PT_CM * px,
    lineHeight: Math.round(format.spacing * 1.15 * 1000) / 1000,
    font: `"${format.font}", "Liberation Serif", Times, serif`,
  };
}

/**
 * Where page 2, 3, ... begin: before the first block that does not fit on the page. A heading at the end
 * of a page goes over with the block after it. A block taller than a page fills the pages it needs.
 */
export function pageBreaks(blocks: readonly Block[], pageHeight: number): { breaks: Break[]; pages: number } {
  const breaks: Break[] = [];
  if (!(pageHeight > 0)) return { breaks, pages: 1 };
  let used = 0;
  let page = 1;
  blocks.forEach((block, i) => {
    if (used > 0 && used + block.height > pageHeight + 0.5) {
      const prev = blocks[i - 1];
      const keep = prev?.heading && used - prev.height > 0 && breaks[breaks.length - 1]?.pos !== prev.pos;
      page += 1;
      breaks.push({ pos: keep ? prev.pos : block.pos, page });
      used = keep ? prev.height : 0;
    }
    used += block.height;
    while (used > pageHeight + 0.5) { used -= pageHeight; page += 1; }
  });
  return { breaks, pages: page };
}

/** On unless the person turned it off (prototype: `S.pgView !== false`). */
export function readPaged(): boolean {
  try { return window.localStorage.getItem(KEY) !== "0"; } catch { return true; }
}

export function keepPaged(on: boolean): void {
  try { window.localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* the choice lasts this visit */ }
  window.dispatchEvent(new CustomEvent<boolean>(EVENT, { detail: on }));
}

/** Follows the choice made in the view menu; returns the function that stops following. */
export function watchPaged(on: (value: boolean) => void): () => void {
  const heard = (event: Event) => on((event as CustomEvent<boolean>).detail);
  window.addEventListener(EVENT, heard);
  return () => window.removeEventListener(EVENT, heard);
}
