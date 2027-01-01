/**
 * One item of a numbered list (contract v4 §2.2, SRV#754): a flat text block
 * of the same level as a paragraph and a bullet item, never a wrapper, with
 * no attribute but its id and no nesting (an item holds no block, a list in a
 * list does not exist). The number is its position in a run of consecutive
 * items (`numbering.ts`), drawn by a decoration, never stored.
 *
 * Keys: Mod-Shift-7 turns the block into an item and back; "1. " or "1) " at
 * the start of a block makes it an item. Enter at the end of an item opens
 * the next item; Enter on an empty item or Backspace at the start of an item
 * gives a paragraph back. Tab and Shift-Tab are left alone.
 */

import { InputRule, mergeAttributes, Node, type Editor } from "@tiptap/core";
import { INDENT_STEP_CM } from "./indent-step";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { markerRemoval, markerToBlock, textBlockEnter } from "../editor/text-block";
import { changesPlainTextOnly } from "../editor/text-only-edit";
import { orderedListNumbers } from "./numbering";

export const ORDERED_ITEM = "orderedItem";

const markerKey = new PluginKey<null>("orderedItemMarker");
const numbersKey = new PluginKey<DecorationSet>("orderedItemNumbers");

/** "1. " or "1) " typed at the start of a block (any number, as in Word). */
export const ORDERED_MARKER = /^\s*(\d{1,3})[.)]\s$/;

export const OrderedItem = Node.create({
  name: ORDERED_ITEM,
  group: "block",
  content: "inline*",

  parseHTML() {
    return [
      { tag: 'p[data-block="ordered-item"]', priority: 60 },
      // An item of `ol` is read through its paragraph, as for the bullet item.
      { tag: "ol > li", getAttrs: (element) => (element.querySelector(":scope > p") ? false : null) },
      { tag: "ol > li > p", priority: 60 },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["p", mergeAttributes(HTMLAttributes, { "data-block": "ordered-item" }), 0];
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Shift-7": () => this.editor.commands.toggleNode(this.name, "paragraph"),
      Enter: () => orderedItemEnter(this.editor),
      Backspace: () => orderedItemBackspace(this.editor),
    };
  },

  addProseMirrorPlugins() {
    return [markerRemoval(markerKey), numbersPlugin()];
  },

  addInputRules() {
    return [
      new InputRule({
        find: ORDERED_MARKER,
        handler: ({ state, range }) => (markerToOrderedItem(state.tr, range.from, range.to, this.type) ? undefined : null),
      }),
    ];
  },
});

/** The input rule's change for "1. " (`markerToBlock`). */
export function markerToOrderedItem(tr: Transaction, from: number, to: number, item: Parameters<typeof markerToBlock>[3]): boolean {
  return markerToBlock(tr, from, to, item, markerKey);
}

/** Enter in an item: the next item; on an empty one a paragraph. */
export function orderedItemEnter(editor: Editor): boolean {
  return textBlockEnter(editor, ORDERED_ITEM);
}

/** Backspace at the start of an item: a paragraph with the same text. */
export function orderedItemBackspace(editor: Editor): boolean {
  const { $from, empty } = editor.state.selection;
  if (!empty || $from.parent.type.name !== ORDERED_ITEM || $from.parentOffset !== 0) return false;
  return editor.commands.setNode("paragraph");
}

/** A number of five or more characters ("1.1.1", "(viii)") needs more room than the usual 2.25em, so that it
 * stays on one line and clear of the text. Nine levels of "1.1" make 17, a start of 32767 a few more. */
const LONG_NUMBERS = Array.from({ length: 44 }, (_, i) => i + 5);
/** A paragraph's named style (v5 §2.24, `paragraph-styles.ts` writes the attributes). It holds wherever the text is
 * drawn: the editors, and the reading and printed paragraphs (`data-p`) the engine's drawing is copied into. */
const STYLED = ":is(.ProseMirror p, [data-p], [data-p] p)";
const STYLED_RULES = [
  ["bold", "font-weight: bold"], ["italic", "font-style: italic"], ["underline", "text-decoration: underline"],
  ["smallcaps", "font-variant-caps: small-caps"], ["letterspacing", "letter-spacing: var(--styled-letter-spacing)"],
  ...["left", "center", "right", "justify"].map((align) => [`align="${align}"`, `text-align: ${align}`]),
].map(([name, rule]) => `${STYLED}[data-styled-${name}] { ${rule}; }`)
  // The editors' own indent rules above already read `data-indent`; a copied paragraph has none of them.
  .concat([1, 2, 3, 4, 5].map((step) => `[data-p][data-indent-styled][data-indent="${step}"] { margin-inline-start: ${step * 1.5}em; }`))
  .join("\n");

/** Left indent and the number before the text; also printed (the number is in `data-number`). A deeper level (v5) is set
 * in, and its bullet drawn, only here, for every sheet; a look gives `--list-step` and `--list-base`, never the margin. */
const NUMBER_STYLE = `
.ProseMirror { --indent-step-cm: ${INDENT_STEP_CM}; }
.ProseMirror p.ordered-item { position: relative; padding-left: var(--number-space, 2.25em); margin: 0.15em 0; }
.ProseMirror p.ordered-item::before { content: attr(data-number); position: absolute; left: 0; width: var(--number-space, 2.25em); white-space: nowrap; text-align: right; padding-right: 0.5em; box-sizing: border-box; font-variant-numeric: tabular-nums; }
${LONG_NUMBERS.map((size) => `.ProseMirror p.ordered-item[data-number-size="${size}"] { --number-space: ${size * 0.5 + 0.75}em; }`).join("\n")}
${[1, 2, 3, 4, 5, 6, 7, 8].map((level) => `.ProseMirror p[data-level="${level}"] { --list-level: ${level}; }`).join("\n")}
.ProseMirror p[data-level] { --list-in: calc(var(--list-step, min(7%, 1.5em)) * var(--list-level)); }
.ProseMirror p.ordered-item[data-level] { margin-inline-start: var(--list-in); }
.editor-surface .ProseMirror p[data-block="bullet-item"][data-level] { margin-inline-start: calc(var(--list-base, 26px) + var(--list-in)); }
.editor-surface .ProseMirror p[data-block="bullet-item"]:is([data-level="1"], [data-level="4"], [data-level="7"]) { list-style-type: circle; }
.editor-surface .ProseMirror p[data-block="bullet-item"]:is([data-level="2"], [data-level="5"], [data-level="8"]) { list-style-type: square; }
.ProseMirror p[data-align="center"] { text-align: center; }
.ProseMirror p[data-align="right"] { text-align: right; }
.ProseMirror p[data-align="justify"] { text-align: justify; }
.ProseMirror p[data-indent="1"] { margin-inline-start: 1.5em; }
.ProseMirror p[data-indent="2"] { margin-inline-start: 3em; }
.ProseMirror p[data-indent="3"] { margin-inline-start: 4.5em; }
.ProseMirror p[data-indent="4"] { margin-inline-start: 6em; }
.ProseMirror p[data-indent="5"] { margin-inline-start: 7.5em; }
${STYLED_RULES}
.ProseMirror p.ordered-item { --list-gutter: var(--number-space, 2.25em); --indent-floor: 0px; }
.ProseMirror p.ordered-item::before { text-indent: 0; white-space: nowrap; }
`;
const adopted = new WeakSet<Document>();
/**
 * EDITOR-CORE-CSP-STIL: the rules go in once per document as a constructed stylesheet (CSSOM); the page policy
 * (style-src 'self') refuses a <style> element. Without constructed sheets (a test DOM) nothing is added.
 */
export function installNumberStyle(doc: Document | undefined = globalThis.document): void {
  const Sheet = doc?.defaultView?.CSSStyleSheet;
  if (!doc || !Sheet || !("adoptedStyleSheets" in doc) || adopted.has(doc)) return;
  const sheet = new Sheet();
  sheet.replaceSync(NUMBER_STYLE);
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
  adopted.add(doc);
}

/** The numbers of a document's top-level blocks, by position. */
export function numberLabels(doc: PmNode): { pos: number; label: string }[] {
  const blocks: { type: string; level: unknown; listStyle: unknown; start: unknown; pos: number }[] = [];
  doc.forEach((node, offset) => blocks.push({ type: node.type.name, level: node.attrs.level, listStyle: node.attrs.listStyle, start: node.attrs.start, pos: offset }));
  // Only the v5 editor's item has a `level` (extensions-v5.ts); v1 to v4 number as before.
  const levels = doc.type.schema.nodes[ORDERED_ITEM]?.spec.attrs?.level !== undefined;
  const labels = orderedListNumbers(blocks, { levels });
  return blocks.flatMap((block, i) => (labels[i] === null ? [] : [{ pos: block.pos, label: labels[i]! }]));
}

function numbersPlugin(): Plugin<DecorationSet> {
  const build = (doc: PmNode): DecorationSet =>
    DecorationSet.create(
      doc,
      numberLabels(doc).map(({ pos, label }) =>
        Decoration.node(pos, pos + doc.nodeAt(pos)!.nodeSize, { "data-number": label, class: "ordered-item", ...(label.length >= LONG_NUMBERS[0]! && { "data-number-size": String(label.length) }) }),
      ),
    );
  return new Plugin<DecorationSet>({
    key: numbersKey,
    state: { init: (_config, state) => build(state.doc), apply: (tr, old) => (!tr.docChanged ? old : changesPlainTextOnly(tr) ? old.map(tr.mapping, tr.doc) : build(tr.doc)) },
    props: { decorations: (state) => numbersKey.getState(state) },
    view: (view) => {
      installNumberStyle(view.dom.ownerDocument);
      return {};
    },
  });
}
