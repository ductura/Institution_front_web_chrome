// ED-133 (prototype pages.js `pgToggle`, "List podijeljen na stranice"): the sheet is cut into A4 pages
// measured in the browser from the faculty's page format (font, size, spacing, margins). The cut falls
// between blocks, a heading stays with the text after it. Only a view: the document does not change and
// the exact break comes from the export. The choice is the person's, kept in this browser.
import { BREAKPOINTS } from "@/components/editor/layout/layout-settings";
import { PAGE_WIDTH_CM, textHeightCm, type PageFormat } from "@/components/editor/pages/page-format";

const KEY = "ductura:editor:paged";
const EVENT = "ductura:paged";
const PT_CM = 0.03528;

/** One line of a paragraph: its top from the block's outer top (gaps not counted) and the position where it starts. */
export type Line = { readonly top: number; readonly pos: number };
export type Block = { readonly pos: number; readonly height: number; readonly heading: boolean; readonly intro?: boolean; readonly manual?: boolean;
  /** ED-POB-119, as the paragraph or its style sets them. A paragraph that keeps its lines together has no `lines`. */
  readonly keepNext?: boolean; readonly breakBefore?: boolean;
  /** Widow and orphan control turned off: a single line may stay on a page. */
  readonly loose?: boolean;
  /** The lines of a paragraph that may be split across pages, measured only when a page would cut it. */
  readonly lines?: () => readonly Line[];
};
/** `inline`: the cut falls between two lines of one paragraph, not between blocks. */
export type Break = { readonly pos: number; readonly page: number; readonly fill?: number; readonly inline?: boolean };

/** Word's widow and orphan control: at least two lines of a split paragraph stay on each page. */
const KEEP = 2;

const keepOf = (block: Block) => (block.loose ? 1 : KEEP);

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

/** Break between blocks, and inside a paragraph between its lines as Word does (two lines at least on each side).
 * A heading, and a block set to stay with the next one, keeps with the first lines of the text after it. A large image or table extends a page without
 * introducing phantom numbers. Include the non-editable masthead on the first sheet. Leave actual empty paper above each footer. */
export function pageBreaks(blocks: readonly Block[], pageHeight: number, layout?: {
  firstUsed: number; fromIntro: boolean;
}): { breaks: Break[]; pages: number; endFill?: number; introPage?: number } {
  const breaks: Break[] = [];
  if (!(pageHeight > 0)) return { breaks, pages: 1 };
  let used = layout?.firstUsed ?? 0;
  let introPage: number | undefined;
  const fill = () => Math.max(0, Math.round(pageHeight - used));
  const cut = (pos: number, inline?: boolean) => {
    breaks.push({ pos, page: breaks.length + 2, ...(layout && { fill: fill() }), ...(inline && { inline }) });
    used = 0;
  };
  /** Place a paragraph that does not fit, cutting it between lines; false when not even two lines fit here. */
  const split = (block: Block): boolean => {
    const lines = block.lines?.() ?? [];
    const keep = keepOf(block);
    if (lines.length < 2 * keep) return false;
    let start = 0;
    let base = 0;
    while (used + block.height - base > pageHeight + 0.5) {
      let k = -1;
      for (let j = start + keep; j <= lines.length - keep; j++) {
        if (lines[j]!.top - base <= pageHeight - used + 0.5) k = j; else break;
      }
      if (k < 0) {
        if (start === 0) return false;
        break;
      }
      used += lines[k]!.top - base;
      cut(lines[k]!.pos, true);
      base = lines[k]!.top;
      start = k;
    }
    used += block.height - base;
    return true;
  };
  /** The height a heading needs below it: the whole next block, or only its first lines when the whole would not fit. */
  const keptWith = (next: Block, room: number) => {
    if (next.height <= room || !next.lines) return next.height;
    const lines = next.lines();
    const keep = keepOf(next);
    return lines.length >= 2 * keep ? lines[keep]!.top : next.height;
  };
  const keeps = (block: Block) => block.heading || block.keepNext === true;
  // Keep a chapter heading, any immediate subheadings, and the first lines of the
  // next paragraph together. Check each group once, even in a long outline.
  let groupEnd = 0;
  let groupAtTop = false;
  let end = blocks.length;
  while (end && blocks[end - 1]!.manual) end--;
  for (let i = 0; i < end; i++) {
    const block = blocks[i]!;
    const intro = layout?.fromIntro && block.intro && introPage === undefined;
    const groupStart = keeps(block) && i >= groupEnd;
    const headingAtTop = groupAtTop && i === groupEnd && !block.heading;
    let needed = block.height;
    if (groupStart) {
      groupEnd = i + 1;
      while (groupEnd < end) {
        const next = blocks[groupEnd]!;
        if (!keeps(next) || next.breakBefore || (layout?.fromIntro && next.intro && introPage === undefined && !intro)) break;
        if (needed + next.height > pageHeight) {
          // A heading at the end of a full group starts the next group, so it is never left alone.
          let heads = groupEnd;
          while (heads > i && blocks[heads - 1]!.heading) heads--;
          if (heads > i) while (groupEnd > heads) needed -= blocks[--groupEnd]!.height;
          break;
        }
        needed += next.height;
        groupEnd++;
      }
      const next = blocks[groupEnd];
      if (next && !next.heading && !next.manual && !next.breakBefore) needed += keptWith(next, pageHeight - used - needed);
    }
    const forced = i > 0 && (blocks[i - 1]?.manual || intro || (block.breakBefore === true && used > 0));
    const over = !block.heading && !block.manual && used + block.height > pageHeight + 0.5;
    // A masthead can leave too little room even when the work starts with a
    // plain paragraph. Try splitting here first, then move it and retry only
    // if a fresh sheet can hold its first legal fragment.
    const canCut = i > 0 || (used > 0 && (
      (groupStart && needed <= pageHeight + 0.5) ||
      (over && block.lines && keptWith(block, pageHeight) <= pageHeight + 0.5)
    ));
    if (forced || (canCut && !headingAtTop && !block.manual && used + needed > pageHeight + 0.5)) {
      if (!forced && over && split(block)) continue;
      cut(block.pos);
    }
    if (groupStart) groupAtTop = i === 0 || breaks.at(-1)?.pos === block.pos;
    if (intro) introPage = breaks.length + 1;
    if (!block.heading && !block.manual && used + block.height > pageHeight + 0.5 && split(block)) continue;
    used += block.height;
  }
  // Trailing markers can still take up room while editing, but no text follows them.
  for (let i = end; i < blocks.length; i++) used += blocks[i]!.height;
  return { breaks, pages: breaks.length + 1, ...(layout && { endFill: fill(), introPage }) };
}

export type PageView = "continuous" | "paper" | "a4";

/** FAK-21: a work opens as pages with its title page, on a computer and on a phone. */
export const DEFAULT_PAGE_VIEW: PageView = "a4";

/** Phones keep the readable text size: the pages and the title page follow it, the A4 page is not scaled down. */
export const reflowsOnPhone = (viewportWidth: number) => viewportWidth > 0 && viewportWidth <= BREAKPOINTS.phone;

/** The person's own choice always holds; without one, the default. */
export function readPageView(): PageView {
  let stored: string | null = null;
  try { stored = window.localStorage.getItem(KEY); } catch { /* use the default */ }
  if (stored === null) return DEFAULT_PAGE_VIEW;
  return stored === "0" ? "continuous" : stored === "1" ? "a4" : "paper";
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
