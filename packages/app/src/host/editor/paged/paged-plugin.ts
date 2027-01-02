// ED-133: the page gaps on the sheet, as widgets between blocks; the document itself never changes.
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, Selection, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

import { changesPlainTextOnly } from "../../../../../editor-core/src/editor/text-only-edit";
import { styleOf } from "../../../../../editor-core/src/editor/paragraph-styles";
import type { ParagraphLayoutValue } from "../../../../../editor-core/src/document/document/layout-v5";
import { LONG_CHAPTER_KEEPS, LONG_CHAPTER_KEPT_ATTRIBUTE, LONG_CHAPTER_PLACEHOLDER_CLASS, longChapterKey, readSelection } from "../../../../../editor-core/src/editor/long-chapter-window";
import { isIntro } from "@/components/editor/pages/page-label";
import { blockBox, GAP_CLASS, insideWord, lineBoxes, lineTopIn, type BlockBox } from "./block-measure";
import type { Block, Break, Line } from "./paged";
import type { RunningPage, RunningText } from "./running-pages";
import styles from "./Paged.module.css";

export const PAGED_KEY = new PluginKey<Drawn>("ductura-paged");
export { GAP_CLASS };

export type Drawn = { readonly breaks: readonly Break[]; readonly pages: number; readonly align: "center" | "right";
  readonly endFill?: number; readonly labels?: readonly (string | number | null)[]; readonly toc?: string | number | null;
  /** ED-POB-123: head and foot of each page, when a section of the work sets them. */
  readonly running?: readonly RunningPage[];
};

export function labelOf(drawn: Drawn, page: number) {
  return drawn.labels ? drawn.labels[page - 1] ?? null : page;
}

export { pageNumbers } from "@/components/editor/pages/page-label";

/** The widgets of a drawn state: built once, then moved with the positions while only plain text is typed. */
const widgetsOf = new WeakMap<Drawn, { readonly set: DecorationSet; readonly doc: PmNode }>();

const NONE: Drawn = { breaks: [], pages: 0, align: "center" };

/**
 * One gap (prototype pages.js `gapEl`): the foot of the page that ends (`.pgb-f`, with its number), the band of the
 * ground between two sheets (`.pgb-g`), and the head of the next page (`.pgb-h`). `end` is the last foot only.
 */
export function gapElement(page: string | number | null, align: Drawn["align"], doc: Document = document, end = false, fill = 0, inline = false,
  footer: RunningText | null = null, header: RunningText | null = null): HTMLElement {
  // Inside a paragraph the gap is an inline box a full line wide, so the paragraph goes on after it on the next page.
  const gap = doc.createElement(inline ? "span" : "div");
  gap.className = GAP_CLASS + " " + styles.gap;
  gap.contentEditable = "false";
  gap.setAttribute("aria-hidden", "true");
  gap.dataset.align = align;
  if (inline) {
    gap.dataset.inline = "";
    gap.setAttribute(LONG_CHAPTER_KEPT_ATTRIBUTE, "");
  }
  if (fill) gap.style.paddingTop = `${fill}px`;
  if (end) gap.dataset.end = "";
  const foot = doc.createElement("span");
  foot.className = `${GAP_CLASS}__f`;
  const places = (line: RunningText) => line.map((text) => {
    const place = doc.createElement("b");
    place.textContent = text;
    return place;
  });
  if (footer) {
    foot.dataset.running = "";
    foot.append(...places(footer));
  } else {
    const number = doc.createElement("b");
    number.textContent = page === null ? "" : String(page);
    foot.append(number);
  }
  const band = doc.createElement("span");
  band.className = `${GAP_CLASS}__g`;
  const head = doc.createElement("span");
  head.className = `${GAP_CLASS}__h`;
  if (header) {
    head.dataset.running = "";
    head.append(...places(header));
  }
  gap.append(foot, band, head);
  return gap;
}
// Keep the trailing paper OUTSIDE contenteditable. A large, non-editable
// decoration after the last paragraph can steal the caret on Ctrl+End/Enter.
function lastFooter(view: EditorView) {
  let foot: HTMLElement | undefined;
  let previous: Drawn | undefined;
  const update = () => {
    const pages = PAGED_KEY.getState(view.state);
    if (!pages?.pages) {
      foot?.remove();
      foot = previous = undefined;
      return;
    }
    const footer = pages.running?.[pages.pages - 1]?.footer ?? null;
    if (previous?.pages === pages.pages && labelOf(previous, pages.pages) === labelOf(pages, pages.pages) &&
        JSON.stringify(previous.running?.[pages.pages - 1]?.footer ?? null) === JSON.stringify(footer) &&
        previous.align === pages.align && previous.endFill === pages.endFill) return;
    previous = pages;
    foot?.remove();
    foot = gapElement(labelOf(pages, pages.pages), pages.align, view.dom.ownerDocument, true, pages.endFill, false, footer);
    foot.onmousedown = (event) => event.preventDefault();
    foot.onclick = () => {
      if (!view.editable || view.isDestroyed) return;
      view.dispatch(view.state.tr.setSelection(Selection.atEnd(view.state.doc)).scrollIntoView());
      view.focus();
    };
    view.dom.after(foot);
  };
  update();
  return { update, destroy: () => foot?.remove() };
}

export function pagedPlugin(): Plugin<Drawn> {
  return new Plugin<Drawn>({
    key: PAGED_KEY,
    view: lastFooter,
    state: {
      init: () => NONE,
      apply(tr: Transaction, was: Drawn) {
        const next = tr.getMeta(PAGED_KEY) as Drawn | undefined;
        if (next) return next;
        if (!tr.docChanged || !was.breaks.length) return was;
        const moved: Drawn = { ...was, breaks: was.breaks.map((b) => ({ ...b, pos: tr.mapping.map(b.pos, -1) })) };
        const built = widgetsOf.get(was);
        if (built && built.doc === tr.before && changesPlainTextOnly(tr)) widgetsOf.set(moved, { set: built.set.map(tr.mapping, tr.doc), doc: tr.doc });
        return moved;
      },
    },
    props: {
      handleDOMEvents: {
        mousedown(view, event) {
          if (!view.editable || view.composing || event.button !== 0 || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return false;
          const gap = event.target instanceof Element && event.target.closest(`.${GAP_CLASS}[data-inline]`);
          if (!gap || !view.dom.contains(gap)) return false;
          // The browser may put the caret in the heading for a non-editable page foot.
          // The widget already knows the exact break. Leave touch scrolling and selection gestures alone.
          const pos = view.posAtDOM(gap, 0);
          if (pos < 0 || !view.state.doc.resolve(pos).parent.inlineContent) return false;
          event.preventDefault();
          view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)));
          view.focus();
          return true;
        },
      },
      decorations(state: EditorState) {
        const drawn = PAGED_KEY.getState(state);
        if (!drawn?.breaks.length) return null;
        const built = widgetsOf.get(drawn);
        if (built && built.doc === state.doc) return built.set;
        const size = state.doc.content.size;
        const widget = (pos: number, page: number, fill = 0, inline = false) => {
          const label = labelOf(drawn, page);
          const foot = drawn.running?.[page - 1]?.footer ?? null;
          const head = drawn.running?.[page]?.header ?? null;
          const key = ["page", page, label, drawn.align, fill, inline ? "i" : "b", JSON.stringify([foot, head])].join("-");
          return Decoration.widget(Math.max(0, Math.min(pos, size)),
            () => gapElement(label, drawn.align, document, false, fill, inline, foot, head), { side: -1, key, ignoreSelection: true, [LONG_CHAPTER_KEEPS]: inline });
        };
        const widgets = drawn.breaks.map((b) => widget(b.pos, b.page - 1, b.fill, b.inline));
        const set = DecorationSet.create(state.doc, widgets);
        widgetsOf.set(drawn, { set, doc: state.doc });
        return set;
      },
    },
  });
}

/**
 * Draws measured pages, `typed` when the text changed since the last measure. ED-POB-18: the pages already shown are not
 * drawn again, which would lay out the whole sheet anew and stop the typing on a long work. The contents still read the
 * page of each heading then, so with `contents` they are told with the state already shown.
 */
export function showPages(view: EditorView, drawn: Drawn, { typed, contents }: { typed: boolean; contents: boolean }) {
  const shown = PAGED_KEY.getState(view.state);
  const same = shown !== undefined && JSON.stringify(shown) === JSON.stringify(drawn);
  if (same && !(typed && contents)) return;
  readSelection(view);
  const tr = view.state.tr.setMeta(PAGED_KEY, same ? shown : drawn).setMeta("addToHistory", false);
  if (!same && typed && drawn.pages && view.hasFocus() && view.state.selection.empty) {
    const caret = view.coordsAtPos(view.state.selection.head);
    const box = view.dom.closest("article")?.closest("[data-work-scroll]")?.getBoundingClientRect();
    if (box && caret.bottom > box.top && caret.top < box.bottom) tr.scrollIntoView();
  }
  view.dispatch(tr);
}

/**
 * ED-PAPIR-WORD: the lines of a paragraph, as Word would cut it between pages. Each line is its top from the block's outer
 * top (the gaps already drawn inside it taken out) and the position where it starts. A line that starts inside a word
 * (a hyphenated break) is cut at the start of that word, so no word is split without its hyphen.
 */
function linesOf(view: EditorView, dom: HTMLElement, box: BlockBox, node: PmNode, offset: number): Line[] {
  const topOf = lineTopIn(dom, box);
  const doc = view.state.doc;
  const out: Line[] = [];
  for (const line of lineBoxes(dom)) {
    const middle = { top: (line.top + line.bottom) / 2, left: line.left + 1 };
    const hit = view.posAtCoords(middle);
    if (!hit) continue;
    let pos = hit.pos;
    while (pos > 0 && insideWord(doc.textBetween(pos - 1, pos), doc.textBetween(pos, Math.min(pos + 1, doc.content.size)))) pos--;
    const lineTop = topOf(line);
    if (!out.length || (pos > out.at(-1)!.pos && lineTop > out.at(-1)!.top)) out.push({ top: lineTop, pos });
  }
  if (out.length) firstLine.set(view, out[0]!.top - box.marginTop);
  measuredLines.set(node, { height: box.height, lines: out.map(({ top, pos }) => ({ top, pos: pos - offset })) });
  return out;
}

/** The lines of a paragraph as last drawn, with positions from its start; a text node never changes, so they hold for its height. */
const measuredLines = new WeakMap<PmNode, { readonly height: number; readonly lines: readonly Line[] }>();
/** How far below the top of its paragraph the letters of a first line stand, as last measured; the lines reckoned below start there too. */
const firstLine = new WeakMap<EditorView, number>();
/** The paragraphs of the last measure whose lines were only reckoned. */
const reckoned = new WeakMap<EditorView, Set<PmNode>>();

/**
 * ED-POB-18: a paragraph far from the screen is an empty box without lines (long-chapter-window.ts), but a page can still end
 * inside it. Its lines are those last measured. One never measured has as many lines as fit its height, so the pages come
 * out right; where in the text each starts is only near, and is measured once the paragraph is drawn (`drawsReckoned`).
 */
function farLines(view: EditorView, dom: HTMLElement, box: BlockBox, node: PmNode, offset: number): Line[] {
  const known = measuredLines.get(node);
  if (known && Math.abs(known.height - box.height) < 1) return known.lines.map(({ top, pos }) => ({ top, pos: pos + offset }));
  const style = window.getComputedStyle(dom);
  const line = parseFloat(style.lineHeight);
  const text = box.height - box.marginTop - (parseFloat(style.marginBottom) || 0);
  const count = line > 0 ? Math.round(text / line) : 0;
  const first = box.marginTop + (firstLine.get(view) ?? 0);
  reckoned.get(view)?.add(node);
  return Array.from({ length: count }, (_, i) => ({ top: first + i * (text / count), pos: offset + 1 + Math.floor(node.content.size * i / count) }));
}

/** True when a page ends inside a paragraph that is now drawn, at a place that was only reckoned. */
export function drawsReckoned(view: EditorView): boolean {
  const nodes = reckoned.get(view);
  const viewport = longChapterKey.getState(view.state)?.viewport;
  if (!nodes?.size || !viewport) return false;
  for (let i = viewport.lo; i <= Math.min(viewport.hi, view.state.doc.childCount - 1); i++) if (nodes.has(view.state.doc.child(i))) return true;
  return false;
}

/**
 * ED-POB-18: the elements of the top-level blocks in one pass over the sheet. `view.nodeDOM` looks for each block from the
 * start of the document, so on 300 pages asking it for every block took longer than measuring them. The view's own mark on
 * an element says which block it draws; a block that is not next in the sheet is still asked for the slow way.
 */
export function blockElements(view: EditorView): (Node | null)[] {
  type Drawing = { readonly node?: PmNode; readonly nodeDOM?: Node };
  const out: (Node | null)[] = [];
  let next = view.dom.firstElementChild;
  view.state.doc.forEach((node, offset) => {
    let at = next;
    let drawing: Drawing | undefined;
    // Only the page gaps and other widgets stand between two blocks.
    while (at && !(drawing = (at as Element & { pmViewDesc?: Drawing }).pmViewDesc)?.node) at = at.nextElementSibling;
    if (at && drawing?.node === node && drawing.nodeDOM) {
      out.push(drawing.nodeDOM);
      next = at.nextElementSibling;
    } else out.push(view.nodeDOM(offset));
  });
  return out;
}

/** The top-level blocks as drawn now, each with its height and its margins; the gaps are not counted. */
export function measureBlocks(view: EditorView): Block[] {
  const out: Block[] = [];
  const elements = blockElements(view);
  reckoned.set(view, new Set());
  view.state.doc.forEach((node, offset, index) => {
    const dom = elements[index];
    if (!(dom instanceof HTMLElement)) return;
    const box = blockBox(dom);
    const heading = node.type.name === "heading";
    // Only plain paragraphs split between pages; a list, a table, a figure or a code block stays whole, as in the export.
    const flow = { ...styleOf(view.state.doc, node)?.layout, ...(node.attrs.layout as ParagraphLayoutValue | null | undefined) };
    const splits = node.type.name === "paragraph" && !flow.keepTogether;
    let lines: readonly Line[] | undefined;
    out.push({ pos: offset, height: box.height, heading, manual: node.type.name === "pageBreak",
      ...(flow.keepWithNext && { keepNext: true }), ...((flow.pageBreakBefore || (heading && node.attrs.section)) && { breakBefore: true }), ...(flow.widowControl === false && { loose: true }),
      intro: heading && Number(node.attrs.level ?? 1) <= 2 && isIntro(node.textContent),
      ...(splits && { lines: () => (lines ??= dom.classList.contains(LONG_CHAPTER_PLACEHOLDER_CLASS) ? farLines(view, dom, box, node, offset) : linesOf(view, dom, box, node, offset)) }) });
  });
  return out;
}
