/**
 * The v5 editor (ED-OGL-POPISI): the v4 set, with a list item's level, a
 * paragraph's alignment and indent, the strike mark and an image's
 * alternative text. Blocks stay flat: the level is an attribute of an item,
 * never a list in a list. The v4 nodes are untouched; these are their copies.
 *
 * Keys in a list item: Tab one level deeper, Shift-Tab one level up (0..8);
 * Enter at the end opens an item of the same level; Backspace at the start of
 * a deeper item goes one level up first. Outside a list item Tab is left to
 * the editor (the code block, the table's cells) as in v4.
 *
 * Pasted HTML: an item of a nested `ul` or `ol` gets the depth of its list.
 */

import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { INDEX_TERM_ATTRS, keptNames, misplacedChapterMarks } from "./kept-fields";
import { cssSign, definitionStyle, itemMarker } from "../lists/numbering";
import { layoutCssText } from "../document/document/layout-css";
import { LAYOUT_BLOCKS, validateLayout, type ParagraphLayoutValue } from "../document/document/layout-v5";
import { isListMarker, PARAGRAPH_DEFINITIONS, validateSection } from "../document/document/section-v5";
import { Extension, Mark, mergeAttributes, Node, type Editor } from "@tiptap/core";
import { Fragment, Slice, type Node as PmNode } from "@tiptap/pm/model";

import { FIELD_LABELS } from "../document/document/fields";
import { isCrossReferenceForm, isDocumentColor, isUnderlineStyle, underlineCss, isFieldKind, isNodeId, isSourceId, MAX_LIST_LEVEL, MAX_PARAGRAPH_INDENT, PARAGRAPH_ALIGNMENTS, TABLE_CITATION_FIELDS, TABLE_FORMULA_FIELDS, textColorCss, type FieldKind } from "../document/document/schema";
import { attributeRule, validateMarksV4 } from "../document/document/validate-marks-v4";
import { TABLE_NOTE_FIELDS } from "../document/document/schema";
import { TABLE_ADDED_FIELDS_V5 } from "../document/document/validate-table-v4";
import { ORDERED_ITEM, OrderedItem } from "../lists/ordered-item";
import { copiedCellCitations } from "./paste-citations";
import { separateBreak, textBlockEnter } from "./text-block";
import { BULLET_ITEM, BulletItem } from "./bullet-item";
import { CROSS_REFERENCE } from "./atoms-v3";
import { Image, ParagraphV4, plainEnter, Table } from "./extensions-v4";
import { paragraphStyleLook } from "./paragraph-styles";

/** The deepest level in the editor (0 is the first). */
export const MAX_EDITOR_LIST_LEVEL = MAX_LIST_LEVEL;

const LIST_ITEMS: readonly string[] = [BULLET_ITEM, ORDERED_ITEM];

/** The depth of a pasted item: how many lists hold its list, at most the deepest level. */
export function pastedListLevel(element: HTMLElement): number {
  // No attribute is not level 0 (Number(null) is 0): only then is the depth of the lists counted.
  const attribute = element.getAttribute("data-level");
  const own = attribute === null || attribute.trim() === "" ? Number.NaN : Number(attribute);
  if (Number.isInteger(own) && own >= 0) return Math.min(own, MAX_EDITOR_LIST_LEVEL);
  let depth = -1;
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    if (node.tagName === "UL" || node.tagName === "OL") depth += 1;
  }
  return Math.max(0, Math.min(depth, MAX_EDITOR_LIST_LEVEL));
}

/** The level of an item: 0 while the attribute is `null` (absent). */
const levelOf = (node: PmNode): number => (node.attrs.level as number | null) ?? 0;

/** Level 0 is the absent field: written as `0`, the server would hold another document (contract v5 §9). */
const levelAttribute = {
  level: {
    default: null,
    parseHTML: (element: HTMLElement) => pastedListLevel(element) || null,
    renderHTML: (attributes: Record<string, unknown>) =>
      typeof attributes.level === "number" && attributes.level > 0 ? { "data-level": String(attributes.level) } : {},
  },
};

/** Enter at the end of an item: the next item of the same level; on an empty deeper item one level up. */
export function listItemEnterV5(editor: Editor): boolean {
  const { state } = editor;
  const { $from, empty } = state.selection;
  const item = $from.parent;
  if (!editor.isEditable || editor.view.composing || !empty || !LIST_ITEMS.includes(item.type.name)) return false;
  if (!item.content.size && levelOf(item) > 0) return shiftListLevel(editor, -1);
  return textBlockEnter(editor, item.type.name);
}

/** Backspace at the start of an item: a deeper item goes one level up, the first level becomes a paragraph. */
export function listItemBackspaceV5(editor: Editor): boolean {
  const { $from, empty } = editor.state.selection;
  if (!empty || !LIST_ITEMS.includes($from.parent.type.name) || $from.parentOffset !== 0) return false;
  if (levelOf($from.parent) > 0) return shiftListLevel(editor, -1);
  return editor.commands.setNode("paragraph");
}

/**
 * Tab (+1) and Shift-Tab (-1): every list item the selection touches moves one
 * level, kept in 0..8. False, so the key goes on, when the selection is not in
 * a list item (a table cell, a code block, a paragraph keep their own Tab).
 */
export function shiftListLevel(editor: Editor, by: 1 | -1): boolean {
  const { state } = editor;
  const { from, to, $from, $to } = state.selection;
  if (!LIST_ITEMS.includes($from.parent.type.name)) return false;
  const items: { pos: number; node: PmNode }[] = [];
  // nodesBetween includes the next block's opening token even when no text in it is selected.
  // A caret at that same position still acts on its own item.
  const end = from !== to && $to.depth === 1 && $to.parentOffset === 0 ? $to.before(1) : to;
  state.doc.nodesBetween(from, end, (node, pos) => {
    if (LIST_ITEMS.includes(node.type.name)) items.push({ pos, node });
    return !node.isTextblock;
  });
  return editor.commands.command(({ tr, dispatch }) => {
    if (dispatch) {
      for (const { pos, node } of items) {
        const level = Math.max(0, Math.min(MAX_EDITOR_LIST_LEVEL, levelOf(node) + by));
        // setNodeMarkup keeps the id: the item is the same block at another level.
        if (level !== levelOf(node)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, level: level || null });
      }
      if (tr.docChanged) separateBreak(tr);
    }
    // The key is taken in a list item even at the edge, so focus never leaves the sheet.
    return true;
  });
}

const listKeys = (editor: Editor) => ({
  Tab: () => shiftListLevel(editor, 1),
  "Shift-Tab": () => shiftListLevel(editor, -1),
  Enter: () => listItemEnterV5(editor),
  Backspace: () => listItemBackspaceV5(editor),
});

export const BulletItemV5 = BulletItem.extend({
  addAttributes() {
    return { ...this.parent?.(), ...levelAttribute, listStyle: {
      default: null,
      parseHTML: () => undefined,
      renderHTML: (attrs: Record<string, unknown>) => {
        // The student's own sign is an attribute of its own, and goes before the style.
        const marker = itemMarker(attrs);
        return marker ? { style: `list-style-type:"${cssSign(marker)} "` } : {};
      },
    } };
  },
  addKeyboardShortcuts() {
    return { ...this.parent?.(), ...listKeys(this.editor) };
  },
});

export const OrderedItemV5 = OrderedItem.extend({
  addAttributes() {
    return { ...this.parent?.(), ...levelAttribute, listStyle: addedField, start: addedField };
  },
  addKeyboardShortcuts() {
    return { ...this.parent?.(), ...listKeys(this.editor) };
  },
});

const isAlignment = (value: unknown): boolean => (PARAGRAPH_ALIGNMENTS as readonly unknown[]).includes(value);

/**
 * Shift+Enter (v5 §2.23): a new line inside the block, in a code block the newline character it keeps as text.
 * Where neither has a place (a selection over two blocks, a selected object) it still answers as Enter.
 */
function lineBreak(editor: Editor): boolean {
  const { state, view } = editor;
  const { $from, $to } = state.selection;
  const node = state.schema.nodes.hardBreak!;
  if (!$from.parent.isTextblock || !$from.sameParent($to)) return plainEnter(editor);
  const code = $from.parent.type.spec.code === true;
  if (!code && !$from.parent.type.contentMatch.matchType(node)) return plainEnter(editor);
  const tr = code ? state.tr.insertText("\n") : state.tr.replaceSelectionWith(node.create(), false);
  view.dispatch(tr.scrollIntoView());
  return true;
}

/** A new line inside a paragraph, heading, list item or quote; no attributes, and no mark is written on it. */
export const HardBreak = Node.create({
  name: "hardBreak",
  group: "inline",
  inline: true,
  selectable: false,
  atom: true,
  linebreakReplacement: true,
  parseHTML: () => [{ tag: "br" }],
  renderHTML: ({ HTMLAttributes }) => ["br", HTMLAttributes],
  renderText: () => "\n",
  // What `textContent` and a comment anchor count for it, the same character the stored text has.
  extendNodeSchema: (extension) => (extension.name === "hardBreak" ? { leafText: () => "\n" } : {}),
});

/** The v5 paragraph: alignment (null is left) and indent 1..5 (null is none), written as data attributes (no inline style). */
export const ParagraphV5 = ParagraphV4.extend({
  addKeyboardShortcuts() {
    return { ...this.parent?.(), "Shift-Enter": () => lineBreak(this.editor) };
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          // §2.24: "left" set by hand overrides a style, so it is told apart from no alignment.
          if (element.hasAttribute("data-align-left")) return "left";
          const align = element.getAttribute("data-align") ?? element.style?.textAlign ?? null;
          return isAlignment(align) && align !== "left" ? align : null;
        },
        renderHTML: (attributes: Record<string, unknown>) =>
          ({ "data-align": isAlignment(attributes.align) ? attributes.align : "left", ...(attributes.align === "left" && { "data-align-left": "" }) }),
      },
      indent: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          if (element.hasAttribute("data-indent-none")) return 0;
          if (element.hasAttribute("data-indent-styled")) return null;
          const indent = Number(element.getAttribute("data-indent"));
          return Number.isInteger(indent) && indent > 0 ? Math.min(indent, MAX_PARAGRAPH_INDENT) : null;
        },
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.indent === 0 ? { "data-indent-none": "" }
            : typeof attributes.indent === "number" && attributes.indent > 0 ? { "data-indent": String(attributes.indent) } : {},
      },
      // §2.24: the id of a named style; it travels with cut and paste, and only an id is read back.
      style: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const style = element.getAttribute("data-style");
          return isSourceId(style) ? style : null;
        },
        renderHTML: ({ style }: Record<string, unknown>) => (style ? { "data-style": style as string } : {}),
      },
    };
  },
});

export const Strike = Mark.create({
  name: "strike",
  parseHTML: () => [{ tag: "s" }, { tag: "del" }, { tag: "strike" }, { style: "text-decoration=line-through" }],
  renderHTML: ({ HTMLAttributes }) => ["s", HTMLAttributes, 0],
  addCommands() {
    return { toggleStrike: () => ({ commands }) => commands.toggleMark(this.name) };
  },
});

/** A line under the text of its own kind or color (§3). It and the plain `underline` take each other off. */
export const UnderlineStyled = Mark.create({
  name: "underlineStyle",
  excludes: "underline underlineStyle",
  addAttributes() {
    return {
      style: {
        isRequired: true,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-underline-style"),
        renderHTML: () => ({}),
      },
      color: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-underline-color"),
        renderHTML: () => ({}),
      },
    };
  },
  // Only what this editor copied; a value the validator refuses is no mark and the text stays.
  parseHTML: () => [{ tag: "span[data-underline-style]", getAttrs: (element: HTMLElement) => {
    const color = element.getAttribute("data-underline-color");
    const style = element.getAttribute("data-underline-style");
    return validateMarksV4([{ type: "underlineStyle", style, ...(color === null ? {} : { color }) }], "$", [], 5) ? null : false;
  } }],
  renderHTML: ({ mark, HTMLAttributes }) => {
    const { style, color } = mark.attrs;
    if (!isUnderlineStyle(style)) return ["span", HTMLAttributes, 0];
    const named = isDocumentColor(color) ? color : null;
    const css = underlineCss(style, named);
    return ["span", { ...HTMLAttributes, "data-underline-style": style, ...(named ? { "data-underline-color": named } : {}),
      style: `text-decoration-line:underline;text-decoration-style:${css.textDecorationStyle}${"textDecorationColor" in css ? `;text-decoration-color:${css.textDecorationColor}` : ""}` }, 0];
  },
});

/** Small capitals and the space between letters are read only from the editor's own HTML, never a pasted page's. */
export const SmallCaps = Mark.create({
  name: "smallCaps",
  parseHTML: () => [{ tag: "span[data-small-caps]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", { ...HTMLAttributes, "data-small-caps": "", style: "font-variant-caps:small-caps" }, 0],
});

export const LetterSpacing = Mark.create({
  name: "letterSpacing",
  addAttributes() {
    return { twips: {
      default: 20,
      parseHTML: (element: HTMLElement) => Number(element.getAttribute("data-letter-spacing")),
      renderHTML: ({ twips }: Record<string, unknown>) => ({ "data-letter-spacing": String(twips), style: `letter-spacing:${Number(twips) / 20}pt` }),
    } };
  },
  // A pasted value the validator refuses is no mark: the text stays.
  parseHTML: () => [{ tag: "span[data-letter-spacing]", getAttrs: (element: HTMLElement) =>
    validateMarksV4([{ type: "letterSpacing", twips: Number(element.getAttribute("data-letter-spacing")) }], "$", [], 5) ? null : false }],
  renderHTML: ({ HTMLAttributes }) => ["span", HTMLAttributes, 0],
});

/** The color of the text by name (§2.18). */
export const TextColor = Mark.create({
  name: "textColor",
  addAttributes() {
    return {
      color: {
        isRequired: true,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-text-color"),
        renderHTML: ({ color }) =>
          isDocumentColor(color) ? { "data-text-color": color, style: `color:${textColorCss(color)}` } : {},
      },
    };
  },
  parseHTML: () => [
    { tag: "span[data-text-color]", getAttrs: (element) => (isDocumentColor(element.getAttribute("data-text-color")) ? null : false) },
  ],
  renderHTML: ({ HTMLAttributes }) => ["span", HTMLAttributes, 0],
});

/** Only what this editor copied is a field again: a plain `data-field` is common on other pages, whose text must stay. */
const FIELD_HTML_ATTRIBUTE = "data-ductura-field";

/** The field (ED-POB-132): taken from a document and from a copy of one. No command writes it yet, and the sheet shows its name. */
export const Field = Node.create({
  name: "field",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      field: {
        isRequired: true,
        parseHTML: (element: HTMLElement) => element.getAttribute(FIELD_HTML_ATTRIBUTE),
        renderHTML: (attributes: Record<string, unknown>) => ({ [FIELD_HTML_ATTRIBUTE]: attributes.field }),
      },
    };
  },
  parseHTML: () => [
    { tag: `span[${FIELD_HTML_ATTRIBUTE}]`, getAttrs: (element) => (isFieldKind(element.getAttribute(FIELD_HTML_ATTRIBUTE)) ? null : false) },
  ],
  renderHTML: ({ node, HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes), FIELD_LABELS[node.attrs.field as FieldKind]],
});

/** An attribute of an atom that v5 adds: absent by default, set by a command and never read from HTML. */
const addedField = { default: null, rendered: false, parseHTML: () => undefined };

/** The one added field of a table that a copy carries (R-79): without it a copied table would lose its sources. */
const copiedCitations = { ...addedField, parseHTML: (element: HTMLElement) => {
  try {
    const own = copiedCellCitations(element, JSON.parse(element.getAttribute("data-fields") ?? ""))?.map(({ text: _, ...cited }) => cited);
    return own?.length ? own : undefined;
  } catch { return undefined; }
} };

/** The v5 table: the v4 atom with the widths of its columns and its look. */
export const TableV5 = Table.extend({
  addAttributes() {
    return { ...this.parent?.(), ...Object.fromEntries([...TABLE_ADDED_FIELDS_V5, ...TABLE_NOTE_FIELDS, ...TABLE_FORMULA_FIELDS, ...TABLE_CITATION_FIELDS].map((field) => [field, addedField])), cellCitations: copiedCitations };
  },
});

/** The v5 image: the v4 atom with the alternative text, the text beside it and the table of a chart. */
export const ImageV5 = Image.extend({
  // A picture is dragged to another place, also within its group (ED-POB-141).
  draggable: true,
  addAttributes() {
    return { ...this.parent?.(), alt: addedField, wrap: addedField, chartSource: addedField, usageRight: addedField, group: addedField, license: addedField, scale: addedField, annotations: addedField };
  },
});

const indexData = (name: string) => `data-index-${name.toLowerCase()}`;

/**
 * The entry of the index at a text (§2.22), set by index-terms.ts. Its words go to the DOM and back, because the browser changes text by
 * itself and ProseMirror then reads the marks from what it finds there.
 */
export const IndexTerm = Mark.create({
  name: "indexTerm",
  inclusive: false,
  addAttributes() {
    return Object.fromEntries(INDEX_TERM_ATTRS.map((name) => [name, {
      default: null,
      parseHTML: (element: HTMLElement) => element.getAttribute(indexData(name)),
      renderHTML: (attributes: Record<string, unknown>) =>
        attributes[name] == null ? {} : { [indexData(name)]: attributes[name] },
    }]));
  },
  parseHTML: () => [{
    tag: "span[data-index-mark]",
    // Words no document takes are not an entry.
    getAttrs: (element) => (INDEX_TERM_ATTRS.every((name) => {
      const value = element.getAttribute(indexData(name));
      return value === null || attributeRule("indexTerm", name)(value);
    }) ? null : false),
  }],
  renderHTML: ({ HTMLAttributes }) => ["span", { ...HTMLAttributes, "data-index-mark": "" }, 0],
});

/**
 * Fields the editor keeps but that no longer fit their block, or the document
 * would be refused: highlighted lines the code block does not have are cut off,
 * and a heading that is no longer a chapter is no longer an appendix or unnumbered. A note's id
 * stays with one note: a copy of it, or one that names a block, has none.
 */
function fitKeptAttrs(): Plugin {
  return new Plugin({
    key: new PluginKey("fitKeptAttrs"),
    appendTransaction(transactions, oldState, state) {
      if (!transactions.some((tr) => tr.docChanged)) return null;
      const tr = state.tr;
      const blockIds = new Set<string>();
      const notes: { pos: number; node: PmNode; id: string }[] = [];
      state.doc.descendants((node, pos) => {
        if (typeof node.attrs.nodeId === "string") blockIds.add(node.attrs.nodeId.toLowerCase());
        if (node.type.name === "footnote" && typeof node.attrs.id === "string") notes.push({ pos, node, id: node.attrs.id.toLowerCase() });
        const off = node.type.name === "heading" ? misplacedChapterMarks(node.attrs) : null;
        if (off) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...off });
        const ranges = node.attrs.highlightLines as readonly { from: number; to: number }[] | null | undefined;
        if (node.type.name !== "codeBlock" || !ranges) return;
        const lines = node.textContent.split("\n").length;
        if (ranges.every((range) => range.to <= lines)) return;
        const fitting = ranges.flatMap((range) => (range.from > lines ? [] : [{ from: range.from, to: Math.min(range.to, lines) }]));
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, highlightLines: fitting.length > 0 ? fitting : null });
      });
      for (const { pos, node } of repeatedNotes(notes, blockIds, transactions, oldState.doc)) {
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, id: null });
      }
      return tr.docChanged ? tr : null;
    },
  });
}

/** The notes whose id another node has: the note that had it before the change keeps it. */
function repeatedNotes(
  notes: readonly { pos: number; node: PmNode; id: string }[],
  blockIds: ReadonlySet<string>,
  transactions: readonly Transaction[],
  before: PmNode,
) {
  if (new Set(notes.map((note) => note.id)).size === notes.length && !notes.some((note) => blockIds.has(note.id))) return [];
  const held = new Map<number, string>();
  before.descendants((node, pos) => {
    if (node.type.name !== "footnote" || typeof node.attrs.id !== "string") return;
    let at = pos;
    for (const tr of transactions) {
      const result = tr.mapping.mapResult(at);
      if (result.deleted) return;
      at = result.pos;
    }
    held.set(at, node.attrs.id.toLowerCase());
  });
  const owner = new Map<string, number>();
  for (const { pos, id } of notes) if (!owner.has(id) || held.get(pos) === id) owner.set(id, pos);
  return notes.filter(({ pos, id }) => blockIds.has(id) || owner.get(id) !== pos);
}

/**
 * Marks the editor as v5 for code that has only the editor (`isEditorV5`), and
 * keeps the fields of the document, the heading and the code block that v5 adds.
 */
export const SchemaV5Marker = Extension.create({
  name: "schemaV5",
  // §2.18: the five text blocks keep their paragraph formatting; `null` is none. It is drawn by CSSOM (the page policy
  // allows that), and travels as data, so that cut and paste does not lose it.
  addGlobalAttributes() {
    // §2.24: the student's named styles, on the document node like the cover.
    const styles = { types: ["doc"], attributes: { paragraphStyles: { default: null, rendered: false } } };
    // The shorthand commands of the formulas of the whole work (server v5 §2.27), `null` without them.
    const macros = { types: ["doc"], attributes: { formulaMacros: { default: null, rendered: false } } };
    const groups = { types: ["doc"], attributes: { bibliographyGroups: { default: null, rendered: false } } };
    return [styles, macros, groups, { types: [...LAYOUT_BLOCKS], attributes: { layout: {
      default: null,
      parseHTML: (element: HTMLElement) => clipboardLayout(element.getAttribute("data-layout")),
      renderHTML: ({ layout }: Record<string, unknown>) =>
        (layout ? { "data-layout": JSON.stringify(layout), style: layoutCssText(layout as ParagraphLayoutValue) } : {}),
    } } },
    // ED-POB-40: the form of a reference is data only until the editor offers it.
    { types: [CROSS_REFERENCE], attributes: { form: dataAttribute("form", (value) => (isCrossReferenceForm(value) ? value : null)) } },
    // ED-POB-39: the id a cross reference names a note by; the editor sets none yet.
    { types: ["footnote"], attributes: { id: {
      default: null,
      parseHTML: (element: HTMLElement) => {
        const id = element.getAttribute("data-footnote-id");
        return isNodeId(id) ? id : null;
      },
      renderHTML: ({ id }: Record<string, unknown>) => (id ? { "data-footnote-id": id } : {}),
    } } },
    // §2.19 to §2.22: data only too, on the one block that has each.
    { types: ["paragraph"], attributes: { definition: {
      ...dataAttribute("definition", (value) => ((PARAGRAPH_DEFINITIONS as readonly unknown[]).includes(value) ? value : null)),
      // Drawn here, so that every view of the editor shows a term and its description alike.
      renderHTML: ({ definition }: Record<string, unknown>) => {
        const look = definitionStyle(definition);
        if (!look) return {};
        return { "data-definition": definition as string,
          style: look.fontWeight ? `font-weight:${look.fontWeight}` : `padding-inline-start:${look.paddingInlineStart}` };
      },
    } } },
    { types: ["heading"], attributes: { section: dataAttribute("section", (value) => clipboardJson(value, validateSection), JSON.stringify) } },
    { types: [BULLET_ITEM], attributes: {
      marker: dataAttribute("marker", (value) => (isListMarker(value) ? value : null)),
      checked: dataAttribute("checked", (value) => (value === "true" ? true : value === "false" ? false : null)),
    } },
    ...["heading", "codeBlock"].map((type) => ({
      types: [type],
      attributes: Object.fromEntries(keptNames(type).map((name) => [name, addedField])),
    }))];
  },
  addProseMirrorPlugins: () => [paragraphStyleLook(), fitKeptAttrs()],
  addKeyboardShortcuts() {
    return { Enter: () => definitionEnter(this.editor) };
  },
});

/** §2.21: Enter at the end of a term opens its description, and at the end of a description the next term; on an empty
 * one it leaves the list. Anywhere else it is the ordinary Enter. */
function definitionEnter(editor: Editor): boolean {
  const { $from, empty } = editor.state.selection;
  const kind: unknown = $from.parent.attrs.definition;
  if (!empty || $from.parent.type.name !== "paragraph" || !kind || $from.parentOffset !== $from.parent.content.size) return false;
  if ($from.parent.content.size === 0) return editor.commands.updateAttributes("paragraph", { definition: null });
  // One transaction: a caller that captures it gets the split and the new kind together.
  return editor.commands.command(({ tr, commands }) => {
    if (!commands.splitBlock()) return false;
    tr.setNodeAttribute(tr.selection.$from.before(), "definition", kind === "term" ? "description" : "term");
    return true;
  });
}

/** An attribute that only the clipboard reads and writes, as `data-<name>`; `null` is absent. */
function dataAttribute(name: string, read: (value: string | null) => unknown, write: (value: unknown) => string = String) {
  return {
    default: null,
    parseHTML: (element: HTMLElement) => read(element.getAttribute(`data-${name}`)),
    renderHTML: (attributes: Record<string, unknown>) =>
      (attributes[name] == null ? {} : { [`data-${name}`]: write(attributes[name]) }),
  };
}

/** Only a value the validator takes; anything else pasted in is nothing. */
function clipboardJson<T>(value: string | null, validate: (value: unknown, path: string, errors: []) => T) {
  if (value === null) return null;
  try {
    return validate(JSON.parse(value), "", []);
  } catch {
    return null;
  }
}

/** Only a value the validator takes; anything else pasted in is no formatting. */
function clipboardLayout(value: string | null) {
  if (value === null) return null;
  try {
    return validateLayout(JSON.parse(value), "", []);
  } catch {
    return null;
  }
}

export function isEditorV5(editor: Pick<Editor, "extensionManager">): boolean {
  return editor.extensionManager.extensions.some((extension) => extension.name === "schemaV5");
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    strike: { toggleStrike: () => ReturnType };
  }
}
