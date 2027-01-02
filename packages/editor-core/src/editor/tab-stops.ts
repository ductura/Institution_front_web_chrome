// ED-POB-121: tab stops of a paragraph on the sheet (§2.18 `layout.tabStops`). The Tab key writes a tab character
// in a paragraph that has stops; the width of each one is measured and drawn as a decoration, nothing is stored.
// Measured as one line: a tabbed paragraph that wraps is not laid out stop by stop on its later lines.
import { Extension } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

import type { TabStop } from "../document/document/layout-v5";
import { styleOf } from "./paragraph-styles";

const PX_PER_TWIP = 96 / 1440;
/** Where Word puts a stop when the paragraph names none further right. */
const DEFAULT_STEP = 709 * PX_PER_TWIP;
const BORDERS = { dots: "dotted", dashes: "dashed", line: "solid" } as const;

export type TabSegment = { readonly full: number; readonly toDecimal: number };

/** The width of each tab of one line, in CSS pixels: `x` is where the first one starts. */
export function tabWidths(stops: readonly TabStop[], x: number, segments: readonly TabSegment[], limit: number) {
  let at = x;
  return segments.map(({ full, toDecimal }) => {
    const stop = stops.find((s) => s.position * PX_PER_TWIP > at + 0.5);
    const to = Math.min(stop ? stop.position * PX_PER_TWIP : (Math.floor(at / DEFAULT_STEP) + 1) * DEFAULT_STEP, limit);
    const before = { left: 0, center: full / 2, right: full, decimal: toDecimal }[stop?.align ?? "left"];
    const width = Math.max(1, to - at - before);
    at += width + full;
    return { width, leader: stop?.leader };
  });
}

export function tabStopsOf(doc: PmNode, node: PmNode): readonly TabStop[] | null {
  if (node.type.name !== "paragraph") return null;
  return node.attrs.layout?.tabStops ?? styleOf(doc, node)?.layout?.tabStops ?? null;
}

function measure(view: EditorView): Decoration[] {
  const found: Decoration[] = [];
  const { doc } = view.state;
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const stops = tabStopsOf(doc, node);
    const dom = stops && view.nodeDOM(pos);
    if (!stops || !(dom instanceof HTMLElement) || !dom.offsetWidth) return false;
    const tabs: number[] = [];
    node.forEach((child, offset) => {
      for (let i = child.text?.indexOf("\t") ?? -1; i >= 0; i = child.text!.indexOf("\t", i + 1)) tabs.push(pos + 1 + offset + i);
    });
    if (!tabs.length) return false;
    const box = dom.getBoundingClientRect();
    const scale = box.width / dom.offsetWidth || 1;
    const css = getComputedStyle(dom);
    const padding = parseFloat(css.paddingLeft) || 0;
    const width = (from: number, to: number) => {
      if (to <= from) return 0;
      const range = document.createRange();
      const start = view.domAtPos(from, 1);
      const end = view.domAtPos(to, -1);
      range.setStart(start.node, start.offset);
      range.setEnd(end.node, end.offset);
      return range.getBoundingClientRect().width / scale;
    };
    const segments = tabs.map((tab, i) => {
      const to = tabs[i + 1] ?? pos + node.nodeSize - 1;
      const comma = doc.textBetween(tab + 1, to, "", "\u0000").indexOf(",");
      return { full: width(tab + 1, to), toDecimal: width(tab + 1, comma < 0 ? to : tab + 1 + comma) };
    });
    const x = (view.coordsAtPos(tabs[0]!, 1).left - box.left) / scale - padding;
    const limit = dom.clientWidth - padding - (parseFloat(css.paddingRight) || 0);
    tabWidths(stops, x, segments, limit).forEach((tab, i) => {
      const leader = tab.leader ? `;border-bottom:1px ${BORDERS[tab.leader]} currentColor` : "";
      const style = `display:inline-block;overflow:clip;white-space:pre;line-height:1;width:${tab.width.toFixed(2)}px${leader}`;
      found.push(Decoration.inline(tabs[i]!, tabs[i]! + 1, { nodeName: "span", "data-tab-stop": "", style }, { style }));
    });
    return false;
  });
  return found;
}

const key = new PluginKey<DecorationSet>("tabStops");
const same = (a: readonly Decoration[], b: readonly Decoration[]) =>
  a.length === b.length && a.every((d, i) => d.from === b[i]!.from && d.spec.style === b[i]!.spec.style);

const plugin = () => new Plugin<DecorationSet>({
  key,
  state: {
    init: () => DecorationSet.empty,
    apply: (tr, set) => {
      const next = tr.getMeta(key) as Decoration[] | undefined;
      return next ? DecorationSet.create(tr.doc, next) : set.map(tr.mapping, tr.doc);
    },
  },
  props: {
    decorations: (state) => key.getState(state),
    handleKeyDown: (view, event) => {
      if (event.key !== "Tab" || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || !view.editable) return false;
      const { $from } = view.state.selection;
      if (!tabStopsOf(view.state.doc, $from.parent)) return false;
      event.preventDefault();
      view.dispatch(view.state.tr.insertText("\t").scrollIntoView());
      return true;
    },
  },
  view: (view) => {
    let frame = 0;
    const draw = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (view.isDestroyed || view.composing) return;
        const next = measure(view);
        const drawn = key.getState(view.state)!.find().sort((a, b) => a.from - b.from);
        if (!same(next, drawn)) view.dispatch(view.state.tr.setMeta(key, next).setMeta("addToHistory", false));
      });
    };
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(draw);
    resize?.observe(view.dom);
    draw();
    return {
      update: (_view, before) => { if (before.doc !== view.state.doc) draw(); },
      destroy: () => { cancelAnimationFrame(frame); resize?.disconnect(); },
    };
  },
});

/** Ahead of the block's own Tab (indent at the start of a paragraph), which a paragraph with stops does not need. */
export const TabStops = Extension.create({ name: "tabStops", priority: 200, addProseMirrorPlugins: () => [plugin()] });
