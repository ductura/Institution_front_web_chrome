// ED-133 (prototype pages.js `pgToggle`, "List podijeljen na stranice"): the sheet is cut into A4 pages
// measured in the browser from the faculty's page format (font, size, spacing, margins). The cut falls
// between blocks, a heading stays with the text after it. Only a view: the document does not change and
// the exact break comes from the export. The choice is the person's, kept in this browser.
import { PAGE_WIDTH_CM, textHeightCm, type PageFormat } from "@/components/editor/pages/page-format";

const KEY = "ductura:editor:paged";
const EVENT = "ductura:paged";
const PT_CM = 0.03528;

export type Block = { readonly pos: number; readonly height: number; readonly heading: boolean; readonly intro?: boolean; readonly manual?: boolean };
export type Break = { readonly pos: number; readonly page: number; readonly fill?: number };

export type Geometry = {
  /** Pixels in a centimetre of the sheet as it is drawn now. */
  readonly px: number;
  /** Height of the text on one page, in pixels. */
  readonly textHeight: number;
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly font: string;
};

/**
 * ED-PAPIR-WORD: Word's single line is the font's own height (ascent, descent and gap), not one size for every font,
 * and each font falls back to a metric-compatible one, so a line breaks where Word breaks it on any computer.
 */
const FONTS: Record<string, { readonly single: number; readonly fallback: string }> = {
  "times new roman": { single: 1.15, fallback: '"Liberation Serif", "Tinos", Times, serif' },
  arial: { single: 1.15, fallback: '"Liberation Sans", "Arimo", Helvetica, sans-serif' },
  calibri: { single: 1.22, fallback: '"Carlito", sans-serif' },
  cambria: { single: 1.172, fallback: '"Caladea", serif' },
  georgia: { single: 1.136, fallback: '"Gelasio", serif' },
};
const SANS = /arial|calibri|helvetica|verdana|tahoma|segoe|open sans|roboto|sans/i;

export function fontOf(name: string): { readonly single: number; readonly stack: string } {
  const known = FONTS[name.trim().toLowerCase()];
  const fallback = known?.fallback ?? (SANS.test(name) ? FONTS.arial!.fallback : FONTS["times new roman"]!.fallback);
  return { single: known?.single ?? 1.15, stack: `"${name}", ${fallback}` };
}

/** The page in pixels for a text this wide: the text width is the page less its side margins. */
export function geometryOf(format: PageFormat, textWidthPx: number): Geometry {
  const px = textWidthPx / (PAGE_WIDTH_CM - format.margins.left - format.margins.right);
  const font = fontOf(format.font);
  return {
    px,
    textHeight: textHeightCm(format) * px,
    fontSize: format.size * PT_CM * px,
    lineHeight: Math.round(format.spacing * font.single * 1000) / 1000,
    font: font.stack,
  };
}

/** Break only between blocks. A large image or table extends a page without introducing phantom numbers.
 * Include the non-editable masthead on the first sheet. Leave actual empty paper above each footer. */
export function pageBreaks(blocks: readonly Block[], pageHeight: number, layout?: {
  firstUsed: number; fromIntro: boolean;
}): { breaks: Break[]; pages: number; endFill?: number; introPage?: number } {
  const breaks: Break[] = [];
  if (!(pageHeight > 0)) return { breaks, pages: 1 };
  let used = layout?.firstUsed ?? 0;
  let introPage: number | undefined;
  const fill = () => Math.max(0, Math.round(pageHeight - used));
  blocks.forEach((block, i) => {
    const intro = layout?.fromIntro && block.intro && introPage === undefined;
    const next = blocks[i + 1];
    const pair = block.heading && next && !next.heading && !next.manual && next.height <= pageHeight;
    const needed = block.height + (pair ? next.height : 0);
    const headingAtTop = blocks[i - 1]?.heading && !block.heading && (i === 1 || breaks.at(-1)?.pos === blocks[i - 1]?.pos);
    if (i > 0 && (blocks[i - 1]?.manual || intro || (!headingAtTop && !block.manual && used + needed > pageHeight + 0.5))) {
      breaks.push({ pos: block.pos, page: breaks.length + 2, ...(layout && { fill: fill() }) });
      used = 0;
    }
    if (intro) introPage = breaks.length + 1;
    used += block.height;
  });
  return { breaks, pages: breaks.length + 1, ...(layout && { endFill: fill(), introPage }) };
}

/**
 * ED-PAPIR-WORD (Daniel 19. 12.): new writers see the A4 page as Word lays it out, so what they see is what they export.
 * Continuous (0) and the readable manuscript sheets (2) stay explicit choices. The old "paper" value was the former
 * default, written whenever pages were switched back on, so it is read as A4 rather than as a deliberate choice.
 */
export type PageView = "continuous" | "paper" | "a4";
export function readPageView(): PageView {
  let stored: string | null = null;
  try { stored = window.localStorage.getItem(KEY); } catch { /* use the default */ }
  return stored === "0" ? "continuous" : stored === "2" ? "paper" : "a4";
}

export function keepPageView(view: PageView): void {
  try { window.localStorage.setItem(KEY, view === "continuous" ? "0" : view === "a4" ? "1" : "2"); } catch { /* this visit only */ }
  window.dispatchEvent(new CustomEvent<PageView>(EVENT, { detail: view }));
}

export function watchPageView(on: (value: PageView) => void): () => void {
  const heard = (event: Event) => on((event as CustomEvent<PageView>).detail);
  window.addEventListener(EVENT, heard);
  return () => window.removeEventListener(EVENT, heard);
}
