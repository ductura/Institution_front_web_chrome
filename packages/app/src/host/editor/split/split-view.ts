// ED-POB-71 (E3): the second view of the student's work. It is a bare ProseMirror view over the same text, with a state
// of its own: it only listens to the main editor and never dispatches to it. The writing record, the save, the pace and
// the device lock are all attached to the main editor, so nothing done here can reach them.
import { getTextBetween, getTextSerializersFromSchema, type Editor } from "@tiptap/core";
import { DOMSerializer, type Node as PmNode } from "@tiptap/pm/model";
import { AllSelection, EditorState, Plugin, PluginKey, TextSelection, type Selection } from "@tiptap/pm/state";
import { Mapping } from "@tiptap/pm/transform";
import { Decoration, DecorationSet, EditorView, type DirectEditorProps, type MarkView, type NodeView } from "@tiptap/pm/view";

import { footnoteWords, type FootnoteLike } from "../../../../../editor-core/src/document/citation/footnote-words.ts";
import { citationLabel } from "../../../../../../src/lib/document/citation-label.ts";
import { afterTyping } from "../../../../../../src/components/editor/use-editor-read";
import { codeViewPlugin } from "../code-block/code-view";
import { formulaViewPlugin } from "../formula/formula-view";
import { imageViewPlugin } from "../image/image-view";
import { citationLabelKey, copySerializer, type LabelStyle } from "../sources-mention/citation-labels";
import { sheetPrikazi, showCaptions } from "../toc/SheetToc";
import { splitHr as t } from "./messages.hr";

type LoadAttachment = NonNullable<ReturnType<Parameters<typeof imageViewPlugin>[0]>>;

/** What the main sheet draws over the text as part of the work itself: numbers and labels, never marks or advice. */
const DRAWN = ["chapterNumbers$", "footnoteNumbers$", "crossReferenceLabels$", "citationLabels$", "orderedItemNumbers$"];
/** Attributes that make a mark in the main text a button; here nothing opens, so they are left out. */
const ACTIONS = ["role", "tabindex", "aria-label"];

const drawnKey = new PluginKey<DecorationSet>("splitDrawn");

/** The main sheet's numbers and labels as this view draws them, read from its state without changing it. */
function drawnBy(state: EditorState): DecorationSet {
  const kept: Decoration[] = [];
  for (const plugin of state.plugins) {
    const { key } = plugin as unknown as { key: string };
    if (!DRAWN.some((name) => key.startsWith(name))) continue;
    const set = plugin.props.decorations?.call(plugin, state);
    if (!(set instanceof DecorationSet)) continue;
    for (const one of set.find()) {
      const attrs = { ...(one as unknown as { type: { attrs?: Record<string, string> } }).type.attrs };
      for (const name of ACTIONS) delete attrs[name];
      kept.push(Decoration.node(one.from, one.to, attrs, one.spec));
    }
  }
  return DecorationSet.create(state.doc, kept);
}

const specOf = (decorations: readonly Decoration[], name: "number" | "text"): string => {
  const found = decorations.map(({ spec }) => (spec as Record<string, unknown> | undefined)?.[name]).find((value) => value !== undefined);
  return found === undefined ? "" : String(found);
};

/** A link keeps its look but leads nowhere: a click here must not leave the page of writing. It opens from the main text. */
const linkView = (): MarkView => ({ dom: document.createElement("a") });

/** Ctrl+A means this text: the browser alone would take the whole page, since nothing here is editable. */
function selectAll(view: EditorView, event: KeyboardEvent): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "a") return false;
  event.preventDefault();
  view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)));
  return true;
}

/**
 * A copy right after the selection comes before the browser tells the view of it. The view would then copy its
 * older selection, or leave it to the browser, which takes what is drawn: links without their address. So it is read here.
 */
function readSelection(view: EditorView): boolean {
  const drawn = view.dom.ownerDocument.getSelection();
  if (!(view.state.selection instanceof TextSelection) || !drawn?.anchorNode || !drawn.focusNode || drawn.isCollapsed) return false;
  if (!view.dom.contains(drawn.anchorNode) || !view.dom.contains(drawn.focusNode)) return false;
  const at = (node: Node, offset: number) => view.state.doc.resolve(view.posAtDOM(node, offset));
  view.dispatch(view.state.tr.setSelection(TextSelection.between(at(drawn.anchorNode, drawn.anchorOffset), at(drawn.focusNode, drawn.focusOffset))));
  return false;
}

function footnoteView(node: PmNode, view: EditorView, decorations: readonly Decoration[]): NodeView {
  const dom = document.createElement("span");
  const sup = document.createElement("sup");
  dom.setAttribute("data-footnote", "");
  dom.setAttribute("role", "img");
  dom.append(sup);
  const show = (next: PmNode, around: readonly Decoration[]) => {
    const number = specOf(around, "number");
    sup.textContent = number;
    const words = footnoteWords(next.attrs as FootnoteLike, (cited) => citationLabel(cited, (view.state.doc.attrs.sources ?? []) as unknown[]));
    dom.setAttribute("aria-label", t.footnote(number, words));
    dom.title = words;
  };
  show(node, decorations);
  return { dom, ignoreMutation: () => true, update: (next, around) => next.type === node.type && (show(next, around), true) };
}

function referenceView(node: PmNode, decorations: readonly Decoration[]): NodeView {
  const dom = document.createElement("span");
  dom.setAttribute("data-cross-reference", "");
  dom.textContent = specOf(decorations, "text");
  return { dom, ignoreMutation: () => true, update: (next, around) => next.type === node.type && ((dom.textContent = specOf(around, "text")), true) };
}

/** The table as the work stores it, without the cells' editing; its number is written in by `showCaptions`. */
function tableView(node: PmNode): NodeView {
  const { dom } = DOMSerializer.renderSpec(document, node.type.spec.toDOM!(node));
  return { dom, ignoreMutation: () => true };
}

/** The formula view of the main sheet without its "double click to edit" hint. */
function formulas(): Plugin {
  const plugin = formulaViewPlugin(() => {}, () => false);
  const views = plugin.props.nodeViews!;
  for (const [name, make] of Object.entries(views)) {
    views[name] = (...args) => {
      const view = make(...args);
      (view.dom as HTMLElement).removeAttribute("title");
      return view;
    };
  }
  return plugin;
}

function plugins(state: EditorState, load: LoadAttachment): Plugin[] {
  const { nodes } = state.schema;
  return [
    new Plugin<DecorationSet>({
      key: drawnKey,
      state: { init: () => drawnBy(state), apply: (tr, old) => (tr.getMeta(drawnKey) as DecorationSet | undefined) ?? old },
      props: {
        decorations: (own) => drawnKey.getState(own),
        nodeViews: {
          footnote: (node, view, _pos, decorations) => footnoteView(node, view, decorations),
          crossReference: (node, _view, _pos, decorations) => referenceView(node, decorations),
          table: (node) => tableView(node),
        },
      },
    }),
    ...(nodes.formula ? [formulas()] : []),
    ...(nodes.image ? [imageViewPlugin(() => load)] : []),
    ...(nodes.codeBlock ? [codeViewPlugin(() => undefined)] : []),
  ];
}

/**
 * A copy from here is the copy the main text would give: the texts of the citations go with it, in the style the main
 * sheet shows at that moment, and the plain text is put together as the main editor does it (Tiptap reads its own
 * selection for that, so its plugin cannot be used here).
 */
function copiesAsMain(editor: Editor, own: () => EditorView): Pick<DirectEditorProps, "clipboardSerializer" | "clipboardTextSerializer"> {
  const { schema } = editor;
  const shown = () => citationLabelKey.get(editor.state)?.spec.labelStyle?.() as LabelStyle | undefined;
  return {
    clipboardSerializer: copySerializer(schema, () => shown()!.style, () => (shown() ? own().state.doc : undefined)),
    clipboardTextSerializer: (_slice, { state: { doc, selection } }) => getTextBetween(
      doc, { from: selection.from, to: selection.to }, { textSerializers: getTextSerializersFromSchema(schema) }),
  };
}

export type SplitView = { readonly view: EditorView; readonly destroy: () => void };

/**
 * Draws `editor`'s text once more in `host`, read only, and follows it: after a lone change at once, while the person
 * types once typing pauses (`afterTyping`), so a letter costs the second view nothing. `onText` is told of each new text.
 */
export function openSplitView(host: HTMLElement, editor: Editor, load: LoadAttachment, onText: (doc: PmNode) => void): SplitView {
  const start = editor.state;
  const view: EditorView = new EditorView({ mount: host }, {
    state: EditorState.create({ schema: start.schema, doc: start.doc, plugins: plugins(start, load) }),
    editable: () => false,
    attributes: {
      role: "textbox", "aria-multiline": "true", "aria-readonly": "true", "aria-label": t.text,
      tabindex: "0", spellcheck: "false", class: "manuscript",
    },
    // A selection is this view's own; a change of the text from here is refused, whatever asks for it.
    dispatchTransaction: (tr) => { if (!tr.docChanged) view.updateState(view.state.apply(tr)); },
    markViews: { link: linkView },
    ...copiesAsMain(editor, () => view),
    handleDOMEvents: {
      keydown: selectAll,
      copy: readSelection,
      // Text dragged from here would be moved into the main text as a paste without a source.
      dragstart: (_view, event) => { event.preventDefault(); return true; },
    },
  });

  let seen = start;
  let moved = new Mapping();
  const captions = () => showCaptions(view, sheetPrikazi(view.state.doc));
  const follow = () => {
    if (editor.isDestroyed || view.isDestroyed) return;
    const next = editor.state;
    const mapping = moved;
    moved = new Mapping();
    const old = seen;
    seen = next;
    const drawn = drawnBy(next);
    const own = view.state;
    const tr = own.tr.setMeta(drawnKey, drawn);
    if (next.doc !== old.doc) {
      tr.replaceWith(0, own.doc.content.size, next.doc.content);
      // The sources stand beside the text; a copy from here names them as they are now.
      for (const [name, value] of Object.entries(next.doc.attrs)) if (own.doc.attrs[name] !== value) tr.setDocAttribute(name, value);
      tr.setSelection(place(tr.doc, own.selection, mapping));
    }
    view.updateState(own.apply(tr));
    captions();
    if (next.doc !== old.doc) onText(next.doc);
  };
  const reads = afterTyping(follow);
  const onTransaction = ({ transaction }: { transaction: { docChanged: boolean; mapping: Mapping; getMeta: (key: string) => unknown; selectionSet: boolean } }) => {
    if (transaction.docChanged) {
      moved.appendMapping(transaction.mapping);
      reads.textChanged();
    } else if (!transaction.selectionSet) reads.otherChanged(); // e.g. another citation style; the caret draws nothing here
  };
  editor.on("transaction", onTransaction);
  captions();
  onText(start.doc);
  return {
    view,
    destroy: () => {
      editor.off("transaction", onTransaction);
      reads.cancel();
      view.destroy();
    },
  };
}

/** This view's own selection, moved with the text it stood in. */
function place(doc: PmNode, selection: Selection, mapping: Mapping): Selection {
  const at = (pos: number) => doc.resolve(Math.min(Math.max(mapping.map(pos), 0), doc.content.size));
  return TextSelection.between(at(selection.anchor), at(selection.head));
}
