"use client";

// A sheet that is only read, cut into pages as the editor's: the same paper (sheet-geometry.ts), the same measures of a block and its lines
// (block-measure.ts) and the same page breaks (paged.ts). Only what is measured differs: the paragraphs React drew, not ProseMirror's.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

import { sheetFit, SHEET_TRUE_WIDTH } from "@/components/editor/layout/layout-settings";
import type { PageFormat } from "@/components/editor/pages/page-format";
import { isIntro, pageNumbers } from "@/components/editor/pages/page-label";
import { cssZoomOf } from "@ductura/ui";

import { blockBox, GAP_CLASS, insideWord, lineBoxes, lineTopIn, withoutCuts, type BlockBox } from "../../editor/paged/block-measure";
import { pageBreaks, reflowsOnPhone, type Block, type Line } from "../../editor/paged/paged";
import { markSheet, setPhoneSides, setSheetGeometry } from "../../editor/paged/sheet-geometry";

type Label = string | number | null;
/** A page ends before the drawn character `at` of a block (0: before the block itself). */
export type PageCut = { readonly at: number; readonly label: Label; readonly fill: number };
export type Pages = {
  /** The cuts by the id of the block they stand in or before. */
  readonly cuts: ReadonlyMap<string, readonly PageCut[]>;
  /** The foot of the last page; null while the sheet is not cut into pages. */
  readonly end: { readonly label: Label; readonly fill: number } | null;
};
export const NO_PAGES: Pages = { cuts: new Map(), end: null };

const WAIT_MS = 250;
/** Dearer than this, a measurement waits instead of holding up the next frame of the playback, or the next step by hand. */
const PLAYING_MS = 8;
const STEP_MS = 40;
/** How long one pass over a sheet already shown may read lines; what is left is read in the next task, and the old cuts stay until then. */
const READ_MS = 30;
/** What the reader set for reading; each can change how the lines break on a phone. */
const READING = ["data-reading-font", "data-reading-line-height", "data-reading-paragraph-gap", "data-reading-width", "data-reading-letter-spacing"];
/** A position is the block's place times this, plus the character; no paragraph is that long. */
const SPAN = 2 ** 24;
const ATOM = "[data-atom]";

type Unit = { readonly from: number; readonly length: number; readonly node: Node };

/** The drawn text of a paragraph, atoms (a citation, a note's number) as one character each, and where each part of it stands. */
export function drawnText(dom: HTMLElement): { text: string; units: Unit[] } {
  const units: Unit[] = [];
  let text = "";
  const add = (node: Node, part: string) => { if (part) { units.push({ from: text.length, length: part.length, node }); text += part; } };
  const walk = (container: Node) => {
    for (const node of container.childNodes) {
      if (node instanceof Text) add(node, node.data);
      else if (!(node instanceof HTMLElement) || node.classList.contains(GAP_CLASS)) continue;
      else if (node.matches(ATOM)) add(node, "\uFFFC");
      else walk(node);
    }
  };
  walk(dom);
  return { text, units };
}

/** What the lines of a paragraph depend on: its words and the elements around them. Not the gaps: a cut leaves the lines as they were. */
function linesKey(dom: HTMLElement): string {
  const parts: [string, string][] = [];
  for (const { node } of drawnText(dom).units) {
    let around = "";
    for (let el = node.parentElement; el && el !== dom; el = el.parentElement) around += `${el.tagName}.${el.className} `;
    const words = node.textContent ?? "";
    const last = parts.at(-1);
    if (last?.[0] === around && node instanceof Text) last[1] += words;
    else parts.push([around, words]);
  }
  return JSON.stringify([dom.className, parts]);
}

/** The lines of a paragraph and the drawn character each starts at, a word never cut (the editor's `linesOf`). */
function linesOf(dom: HTMLElement, box: BlockBox, base: number): Line[] {
  const { text, units } = drawnText(dom);
  const range = dom.ownerDocument.createRange();
  // The top of a character; a space the line's end swallowed has none, so the next character answers for it.
  const topAt = (at: number): number => {
    for (let i = at; i < text.length; i++) {
      const unit = units.find((u) => i < u.from + u.length)!;
      if (!(unit.node instanceof Text)) continue;
      range.setStart(unit.node, i - unit.from);
      range.setEnd(unit.node, i - unit.from + 1);
      const rect = [...range.getClientRects()].findLast((r) => r.height > 0);
      if (rect) return rect.top;
    }
    return Infinity;
  };
  const topOf = lineTopIn(dom, box);
  const out: Line[] = [];
  for (const line of lineBoxes(dom, `.${GAP_CLASS}, ${ATOM}`)) {
    let low = 0;
    let high = text.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (topAt(middle) >= line.top - 2) high = middle;
      else low = middle + 1;
    }
    let at = low;
    while (at > 0 && at < text.length && insideWord(text[at - 1]!, text[at]!)) at--;
    const top = topOf(line);
    if (!out.length || (base + at > out.at(-1)!.pos && top > out.at(-1)!.top)) out.push({ top, pos: base + at });
  }
  return out;
}

const HEADING = /^H[1-3]$/;

/** Thrown when a pass has read lines for as long as one task may take; the next one goes on from the lines already known. */
class OutOfTime extends Error {}

/** The lines of the paragraphs already measured. A step changes a paragraph or two, and reading every line of a long work holds a phone up for half a second. */
export type KnownLines = WeakMap<HTMLElement, { drawn: string; height: number; lines: readonly Line[] }>;

/** The blocks of the sheet as drawn now, for the editor's `pageBreaks`. Only a plain paragraph is cut between its lines. */
export function measureBlocks(doms: readonly HTMLElement[], body: HTMLElement, known: KnownLines = new WeakMap(), budget = Infinity): Block[] {
  let until = Infinity;
  const linesFrom = (dom: HTMLElement, box: BlockBox, base: number): Line[] => {
    const drawn = linesKey(dom);
    let entry = known.get(dom);
    if (!entry || entry.drawn !== drawn || entry.height !== box.height) {
      // From the first line read, so every pass knows at least one paragraph more.
      if (until === Infinity) until = performance.now() + budget;
      else if (performance.now() > until) throw new OutOfTime();
      known.set(dom, (entry = { drawn, height: box.height, lines: linesOf(dom, box, 0) }));
    }
    return entry.lines.map((line) => ({ ...line, pos: base + line.pos }));
  };
  return doms.map((dom, i) => {
    const box = blockBox(dom);
    const heading = HEADING.test(dom.tagName);
    let lines: readonly Line[] | undefined;
    return {
      pos: i * SPAN, height: box.height, heading, manual: dom.dataset.rich === "pageBreak" && dom.dataset.diffBlock !== "removed",
      intro: heading && dom.tagName !== "H3" && isIntro(dom.textContent),
      ...(dom.matches("p:not([data-list-item])") && dom.parentElement === body && { lines: () => (lines ??= linesFrom(dom, box, i * SPAN)) }),
    };
  });
}

const blocksIn = (body: HTMLElement) =>
  [...body.querySelectorAll<HTMLElement>("[data-node-id]")].filter((dom) => !dom.parentElement?.closest("[data-node-id]"));

/** Fitting a page with CSS zoom rounds glyph widths before wrapping, which can move a word
 * across a cut. Measure the A4 lines at the sheet's own width, preserving text size (--tz).
 * Restore the fit before paint even if the line budget sends us to the next pass. */
export function measureAtPageWidth<T>(port: HTMLElement | null, fit: number, read: () => T): T {
  if (!port || fit === 1) return read();
  port.style.setProperty("--sheet-fit", "1");
  try {
    return read();
  } finally {
    port.style.setProperty("--sheet-fit", String(fit));
  }
}

/** Sets the paper's measures on the sheet around `body` and answers where its pages end. */
function measure(body: HTMLElement, format: PageFormat, whole: boolean, known: KnownLines, budget: number): Pages {
  const sheet = body.closest<HTMLElement>("article");
  const text = body.parentElement;
  if (!sheet || !text) return NO_PAGES;
  const a4 = whole || !reflowsOnPhone(window.innerWidth);
  const port = sheet.parentElement;
  const fit = port && a4 && !whole ? sheetFit(port.clientWidth) : 1;
  port?.style.setProperty("--sheet-fit", String(fit));
  markSheet(sheet, a4);
  // In the comparison two sheets share the window: each keeps the page's type at its true size and is one long sheet.
  const geometry = setSheetGeometry(sheet, format, a4, whole ? SHEET_TRUE_WIDTH : undefined);
  if (whole) delete sheet.dataset.pages;
  if (!geometry || whole) return NO_PAGES;
  if (!a4) setPhoneSides(sheet, text);
  const doms = blocksIn(body);
  const { breaks, pages, endFill = 0, introPage } = measureAtPageWidth(port, fit, () => {
    const above = (body.getBoundingClientRect().top - text.getBoundingClientRect().top) / (cssZoomOf(body) || 1) - (parseFloat(getComputedStyle(text).paddingTop) || 0);
    return withoutCuts(sheet, () => pageBreaks(measureBlocks(doms, body, known, budget), geometry.height,
      { firstUsed: Math.max(0, above), fromIntro: format.numberStart === "intro" }));
  });
  // The editor numbers the title page too; the record has none, but a page keeps the number it has there.
  const { labels } = pageNumbers(pages, introPage, format, true, false);
  const cuts = new Map<string, PageCut[]>();
  for (const { pos, page, fill = 0 } of breaks) {
    const id = doms[Math.floor(pos / SPAN)]!.dataset.nodeId!;
    cuts.set(id, [...(cuts.get(id) ?? []), { at: pos % SPAN, label: labels[page - 2] ?? null, fill }]);
  }
  // The notes stand at the foot of the last page, above its number.
  const notes = text.querySelector<HTMLElement>(":scope > [data-sheet-footnotes]");
  const taken = notes ? notes.offsetHeight + (parseFloat(getComputedStyle(body).marginBottom) || 0) : 0;
  return { cuts, end: { label: labels[pages - 1] ?? null, fill: Math.max(0, Math.round(endFill - taken)) } };
}

/** A sheet wider than its window opens with the text in view: what does not fit is the paper's margins, on both sides alike. */
function centre(sheet: Element): void {
  let port = sheet.parentElement;
  while (port && !(port.scrollWidth > port.clientWidth && /auto|scroll/.test(getComputedStyle(port).overflowX))) port = port.parentElement;
  if (!port) return;
  const paper = sheet.getBoundingClientRect();
  port.scrollTo({ left: port.scrollLeft + paper.left + paper.width / 2 - port.getBoundingClientRect().left - port.clientWidth / 2, behavior: "instant" });
}

const same = (a: Pages, b: Pages) => JSON.stringify([[...a.cuts], a.end]) === JSON.stringify([[...b.cuts], b.end]);

/**
 * The pages of the sheet whose text stands in `body`. Measured before the browser paints, so a step never shows the old cuts; a
 * long work whose measuring would hold the playback up is measured a moment later, as the editor does while one types.
 * `drawn` is anything that changes the text on the sheet, `zoom` the reader's text size; `onPaged` hears that the cuts moved the text.
 */
export function usePages(body: RefObject<HTMLElement | null>, { format, whole, zoom, playing, drawn, onPaged }: {
  format: PageFormat; whole: boolean; zoom: number; playing: boolean; drawn: readonly unknown[]; onPaged?: (() => void) | undefined;
}): Pages {
  const [pages, setPages] = useState(NO_PAGES);
  const cost = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const room = useRef("");
  const known = useRef<KnownLines>(new WeakMap());
  // Kept over the steps: observing anew answers with every size once, and only a new one calls for another pass.
  const sizes = useRef(new WeakMap<Element, string>());
  const run = useRef(() => {});
  run.current = () => {
    if (!body.current) return;
    const started = performance.now();
    let next: Pages | undefined;
    try {
      next = measure(body.current, format, whole, known.current, room.current ? READ_MS : Infinity);
    } catch (error) {
      if (!(error instanceof OutOfTime)) throw error;
    }
    cost.current = performance.now() - started;
    const sheet = body.current.closest("article");
    const now = `${zoom} ${sheet?.parentElement?.clientWidth}`;
    // Only when the room or the size changed: where the reader scrolled to stays.
    if (sheet && now !== room.current) centre(sheet);
    room.current = now;
    if (next) setPages((was) => (same(was, next) ? was : next));
    else later(0);
  };
  const later = useCallback((ms = WAIT_MS) => {
    timer.current ??= setTimeout(() => { timer.current = undefined; run.current(); }, ms);
  }, []);
  // The same words break elsewhere in another room, size, format or font.
  const afresh = useCallback(() => { known.current = new WeakMap(); later(); }, [later]);
  useLayoutEffect(() => { known.current = new WeakMap(); }, [format, whole, zoom]);
  useLayoutEffect(() => {
    if (cost.current > (playing ? PLAYING_MS : STEP_MS)) later();
    else run.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `drawn` is the caller's list of what is on the sheet
  }, [format, whole, zoom, playing, later, ...drawn]);
  useEffect(() => () => { clearTimeout(timer.current); timer.current = undefined; }, []);
  // What changes the sheet without a step: the room it has, a table or an image that finished loading, the fonts, the reading settings.
  useEffect(() => {
    const text = body.current;
    const port = text?.closest("article")?.parentElement;
    if (!text || !port || typeof ResizeObserver === "undefined") return;
    const resize = new ResizeObserver((entries) => {
      let changed = false;
      let resized = false;
      for (const { target, contentRect } of entries) {
        // Only the port's width counts: the cuts change its height and must not call for another pass.
        const size = target === port ? String(contentRect.width) : `${contentRect.width} ${contentRect.height}`;
        if (sizes.current.get(target) !== size) {
          changed = true;
          resized ||= target === port;
        }
        sizes.current.set(target, size);
      }
      if (resized) afresh();
      else if (changed) later();
    });
    resize.observe(port);
    text.querySelectorAll("[data-rich]").forEach((rich) => resize.observe(rich));
    return () => resize.disconnect();
  }, [body, later, afresh, ...drawn]);
  useEffect(() => {
    const reading = new MutationObserver(afresh);
    reading.observe(document.documentElement, { attributes: true, attributeFilter: READING });
    window.addEventListener("resize", afresh);
    void document.fonts?.ready.then(afresh);
    // A font asked for later than this breaks the lines elsewhere too.
    document.fonts?.addEventListener?.("loadingdone", afresh);
    return () => {
      reading.disconnect();
      window.removeEventListener("resize", afresh);
      document.fonts?.removeEventListener?.("loadingdone", afresh);
    };
  }, [afresh]);
  const paged = useRef(onPaged);
  paged.current = onPaged;
  useLayoutEffect(() => { if (pages.end) paged.current?.(); }, [pages]);
  return pages;
}
