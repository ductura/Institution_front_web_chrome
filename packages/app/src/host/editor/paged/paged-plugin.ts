// ED-133: the page gaps on the sheet, as widgets between blocks; the document itself never changes.
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

import type { Block, Break } from "./paged";

export const PAGED_KEY = new PluginKey<Drawn>("ductura-paged");
export const GAP_CLASS = "ductura-page-gap";

export type Drawn = { readonly breaks: readonly Break[]; readonly pages: number; readonly align: "center" | "right" };

const NONE: Drawn = { breaks: [], pages: 0, align: "center" };

/**
 * One gap (prototype pages.js `gapEl`): the foot of the page that ends (`.pgb-f`, with its number), the band of the
 * ground between two sheets (`.pgb-g`), and the head of the next page (`.pgb-h`). `end` is the last foot only.
 */
export function gapElement(page: number | null, align: Drawn["align"], doc: Document = document, end = false): HTMLElement {
  const gap = doc.createElement("div");
  gap.className = GAP_CLASS;
  gap.contentEditable = "false";
  gap.setAttribute("aria-hidden", "true");
  gap.dataset.align = align;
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
export function pagedPlugin(): Plugin<Drawn> {
  return new Plugin<Drawn>({
    key: PAGED_KEY,
    state: {
      init: () => NONE,
      apply(tr: Transaction, was: Drawn) {
        const next = tr.getMeta(PAGED_KEY) as Drawn | undefined;
        if (next) return next;
        if (!tr.docChanged || was.breaks.length === 0) return was;
        return { ...was, breaks: was.breaks.map((b) => ({ ...b, pos: tr.mapping.map(b.pos, -1) })) };
      },
    },
    props: {
      decorations(state: EditorState) {
        const drawn = PAGED_KEY.getState(state);
        if (!drawn || drawn.pages === 0) return null;
        const size = state.doc.content.size;
        const widgets = drawn.breaks.map((b) => Decoration.widget(Math.max(0, Math.min(b.pos, size)),
          () => gapElement(b.page - 1, drawn.align), { side: -1, key: `page-${b.page}`, ignoreSelection: true }));
        widgets.push(Decoration.widget(size, () => gapElement(drawn.pages, drawn.align, document, true), { side: 1, key: "page-end", ignoreSelection: true }));
        return DecorationSet.create(state.doc, widgets);
      },
    },
  });
}

/** The top-level blocks as drawn now, each with its height and its margins; the gaps are not counted. */
export function measureBlocks(view: EditorView): Block[] {
  const out: Block[] = [];
  view.state.doc.forEach((node, offset) => {
    const dom = view.nodeDOM(offset);
    if (!(dom instanceof HTMLElement)) return;
    const style = window.getComputedStyle(dom);
    const height = dom.getBoundingClientRect().height + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
    out.push({ pos: offset, height, heading: node.type.name === "heading" });
  });
  return out;
}
