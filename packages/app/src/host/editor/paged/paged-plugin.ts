// ED-133: the page gaps on the sheet, as widgets between blocks; the document itself never changes.
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

import { changesPlainTextOnly } from "../../../../../editor-core/src/editor/text-only-edit";
import { cssZoomOf } from "@ductura/ui";
import { isIntro, pageLabel } from "@/components/editor/pages/page-label";
import type { Block, Break } from "./paged";
import styles from "./Paged.module.css";

export const PAGED_KEY = new PluginKey<Drawn>("ductura-paged");
export const GAP_CLASS = "ductura-page-gap";

export type Drawn = { readonly breaks: readonly Break[]; readonly pages: number; readonly align: "center" | "right";
  readonly endFill?: number; readonly labels?: readonly (string | number | null)[]; readonly toc?: string | number | null;
};

export function labelOf(drawn: Drawn, page: number) {
  return drawn.labels ? drawn.labels[page - 1] ?? null : page;
}

/** The contents and the feet share one projection, including the pages with no printed number. */
export function pageNumbers(pages: number, intro: number | undefined, format: {numberStart: "all" | "intro"; known: {numbering: boolean}; romanFront?: boolean}, cover: boolean, toc: boolean) {
  const all = format.numberStart === "all" && format.known.numbering;
  const prefix = all ? Number(cover) + Number(toc) : format.romanFront && toc ? 1 : 0;
  const first = format.numberStart === "intro" ? (intro ?? Infinity) + prefix : 1;
  return {
    labels: Array.from({ length: pages }, (_, i) => pageLabel(i + 1 + prefix, first, format.romanFront)),
    toc: toc && prefix ? pageLabel(prefix, first, format.romanFront) : null,
  };
}

/** The widgets of a drawn state: built once, then moved with the positions while only plain text is typed. */
const widgetsOf = new WeakMap<Drawn, { readonly set: DecorationSet; readonly doc: PmNode }>();

const NONE: Drawn = { breaks: [], pages: 0, align: "center" };

/**
 * One gap (prototype pages.js `gapEl`): the foot of the page that ends (`.pgb-f`, with its number), the band of the
 * ground between two sheets (`.pgb-g`), and the head of the next page (`.pgb-h`). `end` is the last foot only.
 */
export function gapElement(page: string | number | null, align: Drawn["align"], doc: Document = document, end = false, fill = 0): HTMLElement {
  const gap = doc.createElement("div");
  gap.className = GAP_CLASS + " " + styles.gap;
  gap.contentEditable = "false";
  gap.setAttribute("aria-hidden", "true");
  gap.dataset.align = align;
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
export function pagedPlugin(): Plugin<Drawn> {
  return new Plugin<Drawn>({
    key: PAGED_KEY,
    state: {
      init: () => NONE,
      apply(tr: Transaction, was: Drawn) {
        const next = tr.getMeta(PAGED_KEY) as Drawn | undefined;
        if (next) return next;
        if (!tr.docChanged || !was.pages) return was;
        const moved: Drawn = { ...was, breaks: was.breaks.map((b) => ({ ...b, pos: tr.mapping.map(b.pos, -1) })) };
        const built = widgetsOf.get(was);
        if (built && built.doc === tr.before && changesPlainTextOnly(tr)) widgetsOf.set(moved, { set: built.set.map(tr.mapping, tr.doc), doc: tr.doc });
        return moved;
      },
    },
    props: {
      decorations(state: EditorState) {
        const drawn = PAGED_KEY.getState(state);
        if (!drawn || drawn.pages === 0) return null;
        const built = widgetsOf.get(drawn);
        if (built && built.doc === state.doc) return built.set;
        const size = state.doc.content.size;
        const widget = (pos: number, page: number, fill = 0, end = false) => {
          const label = labelOf(drawn, page);
          const key = [end ? "end" : "page", page, label, drawn.align, fill].join("-");
          return Decoration.widget(Math.max(0, Math.min(pos, size)),
            () => gapElement(label, drawn.align, document, end, fill), { side: end ? 1 : -1, key, ignoreSelection: true });
        };
        const widgets = drawn.breaks.map((b) => widget(b.pos, b.page - 1, b.fill));
        widgets.push(widget(size, drawn.pages, drawn.endFill, true));
        const set = DecorationSet.create(state.doc, widgets);
        widgetsOf.set(drawn, { set, doc: state.doc });
        return set;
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
    // The rect is in screen px; under the editor's zoom (ED-TECNA-LJESTVICA) it is divided back, so the pages break the same at any width.
    const height = dom.getBoundingClientRect().height / cssZoomOf(dom) + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
    const heading = node.type.name === "heading";
    out.push({ pos: offset, height, heading, manual: node.type.name === "pageBreak",
      intro: heading && Number(node.attrs.level ?? 1) <= 2 && isIntro(node.textContent) });
  });
  return out;
}
