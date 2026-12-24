// ED-133: the page gaps on the sheet, as widgets between blocks; the document itself never changes.
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, Selection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

import { changesPlainTextOnly } from "../../../../../editor-core/src/editor/text-only-edit";
import { cssZoomOf } from "@ductura/ui";
import { isIntro } from "@/components/editor/pages/page-label";
import type { Block, Break, Line } from "./paged";
import styles from "./Paged.module.css";

export const PAGED_KEY = new PluginKey<Drawn>("ductura-paged");
export const GAP_CLASS = "ductura-page-gap";

export type Drawn = { readonly breaks: readonly Break[]; readonly pages: number; readonly align: "center" | "right";
  readonly endFill?: number; readonly labels?: readonly (string | number | null)[]; readonly toc?: string | number | null;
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
export function gapElement(page: string | number | null, align: Drawn["align"], doc: Document = document, end = false, fill = 0, inline = false): HTMLElement {
  // Inside a paragraph the gap is an inline box a full line wide, so the paragraph goes on after it on the next page.
  const gap = doc.createElement(inline ? "span" : "div");
  gap.className = GAP_CLASS + " " + styles.gap;
  gap.contentEditable = "false";
  gap.setAttribute("aria-hidden", "true");
  gap.dataset.align = align;
  if (inline) gap.dataset.inline = "";
  if (fill) gap.style.paddingTop = `${fill}px`;
  if (end) gap.dataset.end = "";
  const foot = doc.createElement("span");
  foot.className = `${GAP_CLASS}__f`;
  const number = doc.createElement("b");
  number.textContent = page === null ? "" : String(page);
  foot.append(number);
  const band = doc.createElement("span");
  band.className = `${GAP_CLASS}__g`;
  const head = doc.createElement("span");
  head.className = `${GAP_CLASS}__h`;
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
    if (previous?.pages === pages.pages && labelOf(previous, pages.pages) === labelOf(pages, pages.pages) &&
        previous.align === pages.align && previous.endFill === pages.endFill) return;
    previous = pages;
    foot?.remove();
    foot = gapElement(labelOf(pages, pages.pages), pages.align, view.dom.ownerDocument, true, pages.endFill);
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
      decorations(state: EditorState) {
        const drawn = PAGED_KEY.getState(state);
        if (!drawn?.breaks.length) return null;
        const built = widgetsOf.get(drawn);
        if (built && built.doc === state.doc) return built.set;
        const size = state.doc.content.size;
        const widget = (pos: number, page: number, fill = 0, inline = false) => {
          const label = labelOf(drawn, page);
          const key = ["page", page, label, drawn.align, fill, inline ? "i" : "b"].join("-");
          return Decoration.widget(Math.max(0, Math.min(pos, size)),
            () => gapElement(label, drawn.align, document, false, fill, inline), { side: -1, key, ignoreSelection: true });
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
  const tr = view.state.tr.setMeta(PAGED_KEY, same ? shown : drawn).setMeta("addToHistory", false);
  if (!same && typed && drawn.pages && view.hasFocus() && view.state.selection.empty) {
    const caret = view.coordsAtPos(view.state.selection.head);
    const box = view.dom.closest("article")?.closest("[data-work-scroll]")?.getBoundingClientRect();
    if (box && caret.bottom > box.top && caret.top < box.bottom) tr.scrollIntoView();
  }
  view.dispatch(tr);
}

const LETTER = /\p{L}/u;

/**
 * ED-PAPIR-WORD: the lines of a paragraph, as Word would cut it between pages. Each line is its top from the block's outer
 * top (the gaps already drawn inside it taken out) and the position where it starts. A line that starts inside a word
 * (a hyphenated break) is cut at the start of that word, so no word is split without its hyphen.
 */
function linesOf(view: EditorView, dom: HTMLElement, marginTop: number, zoom: number): Line[] {
  const box = dom.getBoundingClientRect();
  const gaps = [...dom.querySelectorAll<HTMLElement>(`.${GAP_CLASS}`)].map((gap) => gap.getBoundingClientRect());
  const tops: { top: number; left: number; bottom: number }[] = [];
  const walker = dom.ownerDocument.createTreeWalker(dom, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement?.closest(`.${GAP_CLASS}`) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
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
  tops.sort((a, b) => a.top - b.top);
  const doc = view.state.doc;
  const out: Line[] = [];
  for (const line of tops) {
    const middle = { top: (line.top + line.bottom) / 2, left: line.left + 1 };
    const hit = view.posAtCoords(middle);
    if (!hit) continue;
    let pos = hit.pos;
    while (pos > 0 && LETTER.test(doc.textBetween(pos - 1, pos)) && LETTER.test(doc.textBetween(pos, Math.min(pos + 1, doc.content.size)))) pos--;
    const above = gaps.reduce((sum, gap) => gap.top < line.top ? sum + gap.height : sum, 0);
    const lineTop = (line.top - box.top - above) / zoom + marginTop;
    if (!out.length || (pos > out.at(-1)!.pos && lineTop > out.at(-1)!.top)) out.push({ top: lineTop, pos });
  }
  return out;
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
  view.state.doc.forEach((node, offset, index) => {
    const dom = elements[index];
    if (!(dom instanceof HTMLElement)) return;
    const style = window.getComputedStyle(dom);
    // The rect is in screen px; under the editor's zoom (ED-TECNA-LJESTVICA) it is divided back, so the pages break the same at any width.
    const zoom = cssZoomOf(dom);
    const marginTop = parseFloat(style.marginTop) || 0;
    const inner = [...dom.querySelectorAll<HTMLElement>(`.${GAP_CLASS}`)].reduce((sum, gap) => sum + gap.getBoundingClientRect().height, 0);
    const height = (dom.getBoundingClientRect().height - inner) / zoom + marginTop + (parseFloat(style.marginBottom) || 0);
    const heading = node.type.name === "heading";
    // Only plain paragraphs split between pages; a list, a table, a figure or a code block stays whole, as in the export.
    const splits = node.type.name === "paragraph";
    let lines: readonly Line[] | undefined;
    out.push({ pos: offset, height, heading, manual: node.type.name === "pageBreak",
      intro: heading && Number(node.attrs.level ?? 1) <= 2 && isIntro(node.textContent),
      ...(splits && { lines: () => (lines ??= linesOf(view, dom, marginTop, zoom)) }) });
  });
  return out;
}
