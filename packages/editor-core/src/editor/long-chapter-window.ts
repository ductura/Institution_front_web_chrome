/**
 * ED-DJELOMICNO-CRTANJE: partial drawing of a long chapter (Daniel 9. 12., WEB#1764: at most 20 ms a letter on 30 000+ words).
 *
 * A chapter of 30 000 words has about a thousand top-level blocks, and every letter laid out and moved the selection in
 * all of them. In a long chapter (`LONG_CHAPTER_MIN_BLOCKS` or more top-level blocks) only the blocks that are
 * "realized" are real DOM: the selection anchor, the head with `LONG_CHAPTER_NEAR` on each side, the first and the last
 * block, and the blocks near the screen (an IntersectionObserver reports them). Every other top-level paragraph is a
 * placeholder node view: an empty box of the remembered height (so the scrollbar, the page gaps and the position of
 * the other blocks stay), with an `aria-label` that holds the first words, for a screen reader. The placeholder
 * holds no text, so it is not found by find-in-page of the browser until it is drawn (the limit is stated in the PR).
 * Copying and selecting work on the document, not on the DOM, so a selection across placeholders copies all its text.
 *
 * The caret is never in a placeholder: the block with the selection is realized by the same transaction that moves
 * the selection (a decoration carrying `long-chapter-near`; the node view turns real when its outer decoration gets
 * the class and into a placeholder when it loses it). Realization is decorations and node views only: no step, no
 * document or evidence change. A short document gets no decoration and no placeholder; printing draws everything
 * (`beforeprint`). Without IntersectionObserver nothing is replaced. Decorating only the realized blocks (not a class
 * on every far block) matters: ProseMirror walks every decoration for each block on every key.
 */

import { Extension } from "@tiptap/core";
import { DOMSerializer, type Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, Selection, TextSelection, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type DecorationSource, type EditorView, type NodeView } from "@tiptap/pm/view";

export const LONG_CHAPTER_MIN_BLOCKS = 200;
/** Blocks before and after the one with the selection that stay realized (arrow keys, Enter, a click on the next line). */
export const LONG_CHAPTER_NEAR = 3;
export const LONG_CHAPTER_NEAR_CLASS = "long-chapter-near";
export const LONG_CHAPTER_PLACEHOLDER_CLASS = "long-chapter-placeholder";
export const LONG_CHAPTER_ATTRIBUTE = "data-long-chapter";
/** The IntersectionObserver margin: blocks this far above and below the screen are realized before they scroll in. */
export const LONG_CHAPTER_MARGIN = "80% 0px";
const EXCERPT_CHARS = 80;
const FALLBACK_HEIGHT = 48;

export const longChapterKey = new PluginKey<LongChapterState>("longChapterWindow");

/** `viewport` is the range of block indexes near the screen; null until the observer has reported (everything is realized). */
type Viewport = { readonly lo: number; readonly hi: number };
type LongChapterState = { selected: number; count: number; viewport: Viewport | null; set: DecorationSet; refreshing?: boolean };
type Meta = { viewport: Viewport | null };

/** Index of the top-level block that holds the selection head. */
export function selectedBlock(state: EditorState): number {
  const head = state.selection.$head;
  return head.depth === 0 ? Math.min(head.index(0), Math.max(0, state.doc.childCount - 1)) : head.index(0);
}

/** True when block `index` is realized: near the selection, first or last, in the viewport, or everything while `viewport` is null. */
export function isRealized(count: number, index: number, selected: number, viewport: Viewport | null, near: number = LONG_CHAPTER_NEAR): boolean {
  if (count < LONG_CHAPTER_MIN_BLOCKS) return true;
  if (viewport === null || index === 0 || index === count - 1) return true;
  return Math.abs(index - selected) <= near || (index >= viewport.lo && index <= viewport.hi);
}

/** The decorations for `doc`: every realized block of a long document (see `isRealized`), nothing for a short one. */
export function nearBlocks(doc: PmNode, selected: number, near: number = LONG_CHAPTER_NEAR, viewport: Viewport | null = null, anchor: number = selected): DecorationSet {
  const count = doc.childCount;
  if (count < LONG_CHAPTER_MIN_BLOCKS) return DecorationSet.empty;
  const decorations: Decoration[] = [];
  let pos = 0;
  for (let index = 0; index < count; index++) {
    const end = pos + doc.child(index).nodeSize;
    if (index === anchor || isRealized(count, index, selected, viewport, near)) decorations.push(Decoration.node(pos, end, { class: LONG_CHAPTER_NEAR_CLASS }, { realized: true }));
    pos = end;
  }
  return DecorationSet.create(doc, decorations);
}

const isRealizedDecoration = (d: Decoration) => (d.spec as { realized?: boolean } | undefined)?.realized === true;

// --- the placeholder node view of a top-level paragraph --------------------------------------------------------------

type Size = { readonly height: number; readonly marginTop: number; readonly marginBottom: number };
let sizes = new WeakMap<PmNode, Size>();
let sizeSum = 0;
let sizeCount = 0;
let lastSize: Size | undefined;

/** A widget with this in its spec (a page that ends inside the paragraph) is drawn in the empty box too. */
export const LONG_CHAPTER_KEEPS = "longChapterKeeps";
/** On the element of such a widget: its height is no height of the text. */
export const LONG_CHAPTER_KEPT_ATTRIBUTE = "data-long-chapter-kept";
/** On the text while the heights are read: whoever draws such a widget gives it no size then (Paged.module.css). */
export const LONG_CHAPTER_READING_ATTRIBUTE = "data-long-chapter-reading";

function rememberSize(node: PmNode, dom: HTMLElement): void {
  if (!dom.isConnected) return;
  const style = window.getComputedStyle(dom);
  // The rect is in screen px; a zoomed page (the editor's scale above 1440 px) is divided back to CSS px for the placeholder.
  const zoom = (dom as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
  const size = { height: dom.getBoundingClientRect().height / (zoom > 0 ? zoom : 1), marginTop: parseFloat(style.marginTop) || 0, marginBottom: parseFloat(style.marginBottom) || 0 };
  if (!(size.height > 0)) return;
  sizes.set(node, size);
  lastSize = size;
  sizeSum += size.height;
  sizeCount += 1;
}

function sizeOf(node: PmNode): Size {
  return sizes.get(node) ??
    { height: sizeCount > 0 ? sizeSum / sizeCount : FALLBACK_HEIGHT, marginTop: lastSize?.marginTop ?? 0, marginBottom: lastSize?.marginBottom ?? 0 };
}

const remembered = new WeakMap<EditorView, EditorState>();
/**
 * Reads the heights of the real paragraphs once per drawing, before the first of them becomes an empty box. ProseMirror
 * draws most of the boxes anew without asking the old view of the paragraph, so a view cannot remember its own height
 * then; and reading after a box is put in would lay out the sheet again for every paragraph.
 * A page end drawn inside a paragraph has no size meanwhile: it has a height of its own and also breaks the line where it
 * stands, so the paragraph would be remembered a line too tall. The text keeps its height, so nothing scrolls.
 */
function rememberSizes(view: EditorView): void {
  if (remembered.get(view) === view.state) return;
  remembered.set(view, view.state);
  // Only a real paragraph can wrap around a page end. Hiding the ends in
  // empty boxes alone would force a layout of the whole chapter for nothing.
  const elements = controllers.get(view)?.elements;
  if (!elements) return;
  let kept = false;
  for (const [el, { drawn }] of elements) {
    if (drawn && el.childElementCount && el.querySelector(`[${LONG_CHAPTER_KEPT_ATTRIBUTE}]`)) {
      kept = true;
      break;
    }
  }
  const { minHeight } = view.dom.style;
  if (kept) {
    view.dom.style.minHeight = `${view.dom.offsetHeight}px`;
    view.dom.setAttribute(LONG_CHAPTER_READING_ATTRIBUTE, "");
  }
  for (const [el, { drawn }] of elements) if (drawn) rememberSize(drawn(), el as HTMLElement);
  if (kept) {
    view.dom.removeAttribute(LONG_CHAPTER_READING_ATTRIBUTE);
    view.dom.style.minHeight = minHeight;
  }
}

/** What the observer of one editor view keeps: the block elements it watches and the ones on the screen now. */
type Watch = { readonly getPos: () => number | undefined; /** The paragraph drawn in a real block; none for an empty box. */ readonly drawn?: () => PmNode };
type Controller = {
  readonly elements: Map<Element, Watch>;
  readonly visible: Set<Element>;
  observer: IntersectionObserver | null;
  resizer: ResizeObserver | null;
  width: number;
  attempts: number;
  flush: () => void;
  start: () => void;
  destroy: () => void;
};
const controllers = new WeakMap<EditorView, Controller>();

const supportsPlaceholders = () => typeof IntersectionObserver !== "undefined";

/**
 * Takes over a caret the browser has already moved. A click moves it at once, but the editor hears of it a moment later;
 * a drawing in between put the old caret back, and the text typed next went to where the caret stood before the click.
 */
export function readSelection(view: EditorView): void {
  if (!view.composing) (view as EditorView & { domObserver?: { flush?: () => void } }).domObserver?.flush?.();
}

/** Whether a button is held in the text now, as ProseMirror itself keeps it. */
const pressed = (view: EditorView): boolean => Boolean((view as EditorView & { input?: { mouseDown?: unknown } }).input?.mouseDown);

function dispatchViewport(view: EditorView, viewport: Viewport | null): void {
  const current = longChapterKey.getState(view.state)?.viewport ?? null;
  if (current === viewport || (current && viewport && current.lo === viewport.lo && current.hi === viewport.hi)) return;
  readSelection(view);
  view.dispatch(view.state.tr.setMeta(longChapterKey, { viewport } satisfies Meta).setMeta("addToHistory", false));
}

function blockIndex(view: EditorView, watch: Watch): number | null {
  const pos = watch.getPos();
  if (pos === undefined || pos < 0 || pos > view.state.doc.content.size) return null;
  const $pos = view.state.doc.resolve(pos);
  return $pos.depth === 0 ? $pos.index(0) : null;
}

function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let ancestor = el.parentElement; ancestor; ancestor = ancestor.parentElement) {
    const overflow = window.getComputedStyle(ancestor).overflowY;
    if (overflow === "auto" || overflow === "scroll" || overflow === "overlay") return ancestor;
  }
  return null;
}

function controllerFor(view: EditorView): Controller | null {
  if (!supportsPlaceholders()) return null;
  const existing = controllers.get(view);
  if (existing) return existing;
  let pending: ReturnType<typeof setTimeout> | undefined;
  // From beforeprint to afterprint the whole work stays drawn: the observer reports the newly drawn blocks and would fold it again.
  let printing = false;
  const c: Controller = {
    elements: new Map(), visible: new Set(), observer: null, resizer: null, width: 0, attempts: 0, start: () => {},
    flush() {
      if (view.isDestroyed || printing) return;
      let lo = Infinity;
      let hi = -1;
      for (const el of c.visible) {
        const watch = c.elements.get(el);
        const index = watch ? blockIndex(view, watch) : null;
        if (index === null) continue;
        lo = Math.min(lo, index);
        hi = Math.max(hi, index);
      }
      if (hi >= 0) dispatchViewport(view, { lo, hi });
    },
    destroy() {
      if (pending !== undefined) clearTimeout(pending);
      c.observer?.disconnect();
      c.resizer?.disconnect();
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
      controllers.delete(view);
    },
  };
  const onBeforePrint = () => {
    if (view.isDestroyed) return;
    printing = true;
    dispatchViewport(view, { lo: 0, hi: Math.max(0, view.state.doc.childCount - 1) });
  };
  const onAfterPrint = () => {
    printing = false;
    c.flush();
  };
  // The observer's root is the scroll container of the text, not the page: an ancestor that scrolls clips what it holds
  // before `rootMargin` is applied, so with the page as the root the margin would not reach the blocks below the scroller's edge.
  // The editor may not be in the page yet when its first block is drawn; the observer starts as soon as it is.
  c.start = () => {
    if (c.observer || view.isDestroyed) return;
    if (!view.dom.isConnected) {
      // All paragraphs arrive in one mount. Count retries per editor, not per paragraph.
      if (pending === undefined && c.attempts++ < 200) {
        pending = setTimeout(() => {
          pending = undefined;
          c.start();
        }, 50);
      }
      return;
    }
    c.observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) c.visible.add(entry.target); else c.visible.delete(entry.target);
      }
      c.flush();
    }, { root: scrollParent(view.dom), rootMargin: LONG_CHAPTER_MARGIN });
    for (const el of c.elements.keys()) c.observer.observe(el);
  };
  if (typeof ResizeObserver !== "undefined") {
    c.resizer = new ResizeObserver(() => {
      const width = view.dom.getBoundingClientRect().width;
      if (c.width > 0 && Math.abs(width - c.width) > 1) {
        // The remembered heights belong to the old width: draw everything again, the observer then settles the window.
        sizes = new WeakMap();
        sizeSum = 0;
        sizeCount = 0;
        lastSize = undefined;
        dispatchViewport(view, null);
        // The observer reports changes only: settle again from what it last saw, once the real blocks are laid out.
        requestAnimationFrame(() => c.flush());
      }
      c.width = width;
    });
    c.resizer.observe(view.dom);
  }
  window.addEventListener("beforeprint", onBeforePrint);
  window.addEventListener("afterprint", onAfterPrint);
  controllers.set(view, c);
  return c;
}

function watch(view: EditorView, el: HTMLElement, getPos: () => number | undefined, drawn?: () => PmNode): void {
  const c = controllerFor(view);
  if (!c) return;
  c.elements.set(el, { getPos, drawn });
  if (c.observer) c.observer.observe(el); else c.start();
}

function unwatch(view: EditorView, el: Element): void {
  const c = controllers.get(view);
  if (!c) return;
  c.observer?.unobserve(el);
  c.elements.delete(el);
  c.visible.delete(el);
}

type Options = { placeholderLabel: string };

/** True when this top-level block must be drawn as a placeholder now: a long chapter, observer available, not realized. */
function isFar(view: EditorView, decorations: readonly Decoration[]): boolean {
  if (!supportsPlaceholders()) return false;
  if (view.state.doc.childCount < LONG_CHAPTER_MIN_BLOCKS) return false;
  return !decorations.some(isRealizedDecoration);
}

function excerpt(node: PmNode): string {
  const text = node.textContent.replace(/\s+/g, " ").trim();
  return text.length > EXCERPT_CHARS ? `${text.slice(0, EXCERPT_CHARS)}…` : text;
}

/** The widgets inside the paragraph that its empty box draws too. */
function keptWidgets(view: EditorView, node: PmNode, inside: DecorationSource): { readonly key: string; readonly draw: () => HTMLElement }[] {
  const kept: { key: string; draw: () => HTMLElement }[] = [];
  inside.forEachSet((set) => {
    for (const widget of set.find(0, node.content.size, (spec) => spec[LONG_CHAPTER_KEEPS] === true)) kept.push({
      key: String(widget.spec.key),
      draw: () => (widget as unknown as { type: { toDOM: (view: EditorView, getPos: () => number | undefined) => HTMLElement } }).type.toDOM(view, () => undefined),
    });
  });
  return kept;
}

class PlaceholderView implements NodeView {
  readonly dom: HTMLElement;
  private kept = "";
  constructor(private node: PmNode, private view: EditorView, getPos: () => number | undefined, label: string, inside: DecorationSource) {
    rememberSizes(view);
    const size = sizeOf(node);
    const el = document.createElement("div");
    el.className = LONG_CHAPTER_PLACEHOLDER_CLASS;
    el.setAttribute("contenteditable", "false");
    el.setAttribute("role", "group");
    const text = excerpt(node);
    el.setAttribute("aria-label", text ? `${label}: ${text}` : label);
    // Padding, so that a page end drawn in the box adds its own height, as it does in the text.
    el.style.paddingBottom = `${size.height}px`;
    el.style.marginTop = `${size.marginTop}px`;
    el.style.marginBottom = `${size.marginBottom}px`;
    this.dom = el;
    this.keep(inside);
    watch(view, el, getPos);
  }
  private keep(inside: DecorationSource): void {
    const widgets = keptWidgets(this.view, this.node, inside);
    const kept = widgets.map(({ key }) => key).join(" ");
    if (kept === this.kept) return;
    this.kept = kept;
    this.dom.replaceChildren(...widgets.map(({ draw }) => {
      const el = draw();
      el.style.display = "block";
      return el;
    }));
  }
  update(node: PmNode, decorations: readonly Decoration[], inside: DecorationSource): boolean {
    // A realized block, another kind of block or other content: PM builds the view again.
    if (!node.eq(this.node) || !isFar(this.view, decorations)) return false;
    this.keep(inside);
    return true;
  }
  ignoreMutation(): boolean { return true; }
  stopEvent(): boolean { return false; }
  destroy(): void { unwatch(this.view, this.dom); }
}

class RealBlockView implements NodeView {
  readonly dom: HTMLElement;
  readonly contentDOM: HTMLElement;
  constructor(private node: PmNode, private view: EditorView, getPos: () => number | undefined) {
    const spec = node.type.spec.toDOM;
    const rendered = DOMSerializer.renderSpec(document, spec ? spec(node) : ["p", 0]);
    this.dom = rendered.dom as HTMLElement;
    this.contentDOM = rendered.contentDOM as HTMLElement;
    watch(view, this.dom, getPos, () => this.node);
  }
  update(node: PmNode, decorations: readonly Decoration[]): boolean {
    if (node.type !== this.node.type || !node.sameMarkup(this.node)) return false;
    if (isFar(this.view, decorations)) return false;
    this.node = node;
    return true;
  }
  destroy(): void { unwatch(this.view, this.dom); }
}

// Collapsing the first viewport creates hundreds of placeholders at once.
// Resolving every position separately scans the preceding siblings each time.
// A ProseMirror document is immutable, so the top-level offsets remain valid
// for this document only. Nested paragraphs must still be drawn by ProseMirror.
const topLevelOffsets = new WeakMap<PmNode, Set<number>>();
function isTopLevel(doc: PmNode, pos: number): boolean {
  if (doc.childCount < LONG_CHAPTER_MIN_BLOCKS) return doc.resolve(pos).depth === 0;
  let offsets = topLevelOffsets.get(doc);
  if (!offsets) {
    const starts = new Set<number>();
    doc.forEach((_node, offset) => { starts.add(offset); });
    topLevelOffsets.set(doc, starts);
    offsets = starts;
  }
  return offsets.has(pos);
}

function paragraphView(label: string) {
  return (node: PmNode, view: EditorView, getPos: () => number | undefined, decorations: readonly Decoration[], inside: DecorationSource): NodeView => {
    // undefined: ProseMirror draws the paragraph itself (nested paragraphs, no observer).
    const drawnByProseMirror = undefined as unknown as NodeView;
    if (!supportsPlaceholders()) return drawnByProseMirror;
    // nearBlocks decorates only top-level blocks. On initial open every long chapter
    // paragraph in that set can skip resolving its position through preceding siblings.
    if (decorations.some(isRealizedDecoration)) return new RealBlockView(node, view, getPos);
    const pos = getPos();
    if (pos === undefined || pos > view.state.doc.content.size) return drawnByProseMirror;
    if (!isTopLevel(view.state.doc, pos)) return drawnByProseMirror;
    return isFar(view, decorations) ? new PlaceholderView(node, view, getPos, label, inside) : new RealBlockView(node, view, getPos);
  };
}

export const LongChapterWindow = Extension.create<Options>({
  name: "longChapterWindow",

  addOptions() {
    return { placeholderLabel: "" };
  },

  addProseMirrorPlugins() {
    const label = this.options.placeholderLabel;
    return [
      new Plugin<LongChapterState>({
        key: longChapterKey,
        state: {
          init(_config, state) {
            const selected = selectedBlock(state);
            return { selected, count: state.doc.childCount, viewport: null, set: nearBlocks(state.doc, selected) };
          },
          apply(tr, value, old, state) {
            // Keep the fixed end of a selection in the DOM even after it scrolls out of view.
            const anchor = state.selection.$anchor.index(0);
            const selected = selectedBlock(state);
            const count = state.doc.childCount;
            const meta = tr.getMeta(longChapterKey) as Meta | undefined;
            const viewport = meta ? meta.viewport : value.viewport;
            // Typing inside a block keeps its decorations (mapped); a moved caret, a changed number of blocks or window redraws them.
            if (!value.refreshing && selected === value.selected && anchor === old.selection.$anchor.index(0) && count === value.count && viewport === value.viewport) {
              return tr.docChanged ? { ...value, set: value.set.map(tr.mapping, tr.doc) } : value;
            }
            const clipped = viewport && count > 0 ? { lo: Math.min(viewport.lo, count - 1), hi: Math.min(viewport.hi, count - 1) } : viewport;
            const set = nearBlocks(state.doc, selected, LONG_CHAPTER_NEAR, clipped, anchor);
            // Far paragraphs and short documents both lack decorations. On crossing the
            // threshold, force ProseMirror to update reused paragraph views once.
            // Appended transactions run before the view receives the updated state.
            const crossed = (count < LONG_CHAPTER_MIN_BLOCKS) !== (value.count < LONG_CHAPTER_MIN_BLOCKS);
            if ((crossed || (value.refreshing && tr.getMeta("appendedTransaction"))) && supportsPlaceholders()) {
              const refresh: Decoration[] = [];
              state.doc.forEach((node, pos) => {
                if (node.type.name === "paragraph") refresh.push(Decoration.node(pos, pos + node.nodeSize, {}, { refresh: count >= LONG_CHAPTER_MIN_BLOCKS }));
              });
              return { selected, count, viewport: clipped, set: set.add(state.doc, refresh), refreshing: true };
            }
            return { selected, count, viewport: clipped, set };
          },
        },
        props: {
          handleDOMEvents: {
            // A click (or an arrow) moves the browser's caret at once, but the next key can arrive before the editor hears
            // of it, and Enter then split the paragraph the caret had left. So the caret is read before each key is handled.
            // A key of an input method (229) is left alone, as ProseMirror itself leaves it. This runs before
            // `keepArrowedBlock` lets go of a selected block, so a caret that strayed from it is still not believed.
            keydown(view, event) {
              if (!event.isComposing && event.keyCode !== 229) readSelection(view);
              return false;
            },
            // A window that closes gives the focus back, and the browser then puts the caret at the start of the work.
            // ProseMirror puts its own back 20 ms later; whatever read the caret meanwhile believed the browser if the text
            // had been clicked just before, and the command changed the first paragraph. So it is put back at once.
            // A press in the text brings its own caret, which is left alone.
            focus(view) {
              if (view.editable && !view.composing && !pressed(view)) view.focus();
              return false;
            },
          },
          handleKeyDown(view, event) {
            // A native selectionchange may arrive after the next key, in a short work
            // too, and what is typed then lands at the old caret. Move the model caret
            // in this event instead.
            if ((event.key !== "Home" && event.key !== "End") || Boolean(event.ctrlKey) === Boolean(event.metaKey) ||
                event.altKey || event.defaultPrevented ||
                event.isComposing || view.composing || !view.editable) return false;
            const { state } = view;
            if (!(state.selection instanceof TextSelection)) return false;
            const target = event.key === "Home" ? Selection.atStart(state.doc) : Selection.atEnd(state.doc);
            if (!(target instanceof TextSelection)) return false;
            const selection = event.shiftKey ? TextSelection.create(state.doc, state.selection.anchor, target.head) : target;
            view.dispatch(state.tr.setSelection(selection).scrollIntoView());
            return true;
          },
          decorations(state) {
            return longChapterKey.getState(state)?.set ?? DecorationSet.empty;
          },
          attributes(state): { [name: string]: string } {
            return state.doc.childCount >= LONG_CHAPTER_MIN_BLOCKS ? { [LONG_CHAPTER_ATTRIBUTE]: "" } : {};
          },
          nodeViews: { paragraph: paragraphView(label) },
        },
        view(view) {
          controllerFor(view);
          // A plugin view is also destroyed when the plugins are reconfigured (registerPlugin); the node views then still
          // use this controller, so it ends only with the editor view itself.
          return { destroy: () => queueMicrotask(() => { if (view.isDestroyed) controllers.get(view)?.destroy(); }) };
        },
      }),
    ];
  },
});
