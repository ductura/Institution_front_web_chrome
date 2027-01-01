/**
 * The named paragraph styles of a work (docs/contracts/document-schema-v5.md §2.24): applying, saving and removing
 * them, each one undo step, and how the sheet draws them. A key the paragraph carries itself wins over its style, so
 * a change of a style reaches every paragraph of it and leaves the formatting done by hand.
 */
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { PARAGRAPH_STYLE_MARKS, markV4Type, type MarkV4, type ParagraphStyle } from "../document/document/schema";
import { validateParagraphStyles } from "../document/document/validate-paragraph-styles-v5";

export type ParagraphStyleLook = Omit<ParagraphStyle, "id" | "name">;

export const paragraphStylesOf = (doc: PmNode): readonly ParagraphStyle[] => (doc.attrs.paragraphStyles as ParagraphStyle[] | null) ?? [];

/** The style a paragraph names; none when the work no longer holds it. */
export const styleOf = (doc: PmNode, paragraph: PmNode): ParagraphStyle | undefined =>
  paragraphStylesOf(doc).find(({ id }) => id === paragraph.attrs.style);

/** The selected paragraphs; a selection ending exactly at the start of the next one leaves that one alone. */
function selectedParagraphs(editor: Editor): { node: PmNode; pos: number }[] {
  const { doc, selection } = editor.state;
  const found: { node: PmNode; pos: number }[] = [];
  doc.nodesBetween(selection.from, selection.to, (node, pos) => {
    if (node.type.name !== "paragraph") return;
    if (selection.empty || pos + 1 !== selection.to) found.push({ node, pos });
    return false;
  });
  return found;
}

/** The selected paragraphs that may carry a style: the part of a definition may not (§2.24). */
const stylable = (editor: Editor) => selectedParagraphs(editor).filter(({ node }) => !node.attrs.definition);

/** Whether a style can be taken from, or given to, what is selected. */
export const canStyleSelection = (editor: Editor): boolean => stylable(editor).length > 0;

const writable = (editor: Editor) => !editor.isDestroyed && editor.isEditable && "paragraphStyles" in editor.state.doc.attrs;

function send(editor: Editor, tr: Transaction): void {
  if (!tr.docChanged) return;
  if (editor.state.storedMarks) tr.setStoredMarks(editor.state.storedMarks);
  editor.view.dispatch(tr);
}

/** Gives the selected paragraphs a style of the work, or none; false when there is nothing to give it to. */
export function applyParagraphStyle(editor: Editor, id: string | null): boolean {
  if (!writable(editor) || (id !== null && !paragraphStylesOf(editor.state.doc).some((style) => style.id === id))) return false;
  // The part of a definition is a style of its own (§2.24), so it takes no named one.
  const paragraphs = selectedParagraphs(editor).filter(({ node }) => id === null || !node.attrs.definition);
  if (paragraphs.length === 0) return false;
  const tr = closeHistory(editor.state.tr);
  for (const { node, pos } of paragraphs) if (node.attrs.style !== id) tr.setNodeMarkup(pos, undefined, { ...node.attrs, style: id });
  send(editor, tr);
  return true;
}

/** Adds a style, or changes the one with its id; false when the format refuses the list that would give. */
export function saveParagraphStyle(editor: Editor, style: ParagraphStyle): boolean {
  if (!writable(editor)) return false;
  const old = paragraphStylesOf(editor.state.doc);
  const known = old.some(({ id }) => id === style.id);
  const next = validateParagraphStyles(known ? old.map((s) => (s.id === style.id ? style : s)) : [...old, style], []);
  if (!next) return false;
  if (JSON.stringify(next) !== JSON.stringify(old)) send(editor, closeHistory(editor.state.tr).setDocAttribute("paragraphStyles", next));
  return true;
}

/**
 * Saves the look of the first selected paragraph as a style and gives the paragraph that style, in one undo step. What
 * the style now carries is taken off the paragraph, so a later change of the style reaches it too.
 */
export function saveStyleFromSelection(editor: Editor, id: string, name: string): boolean {
  const look = selectedStyleLook(editor);
  const [first] = stylable(editor);
  if (!writable(editor) || !look || !first) return false;
  const old = paragraphStylesOf(editor.state.doc);
  const style = { id, name, ...look };
  const next = validateParagraphStyles(old.some((s) => s.id === id) ? old.map((s) => (s.id === id ? style : s)) : [...old, style], []);
  if (!next) return false;
  const tr = closeHistory(editor.state.tr).setDocAttribute("paragraphStyles", next)
    .setNodeMarkup(first.pos, undefined, { ...first.node.attrs, style: id, align: null, indent: null, layout: null });
  for (const mark of look.marks ?? []) tr.removeMark(first.pos + 1, first.pos + first.node.nodeSize - 1, editor.schema.marks[markV4Type(mark)]);
  send(editor, tr);
  return true;
}

/** Takes a style out of the work and off its paragraphs; their own formatting stays. */
export function removeParagraphStyle(editor: Editor, id: string): boolean {
  if (!writable(editor)) return false;
  const old = paragraphStylesOf(editor.state.doc);
  const next = old.filter((style) => style.id !== id);
  if (next.length === old.length) return false;
  const tr = closeHistory(editor.state.tr).setDocAttribute("paragraphStyles", next.length > 0 ? next : null);
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "paragraph" && node.attrs.style === id) tr.setNodeMarkup(pos, undefined, { ...node.attrs, style: null });
    return !node.isTextblock;
  });
  send(editor, tr);
  return true;
}

/** What the first selected paragraph looks like, as a style would write it: its own keys over its style's. */
export function selectedStyleLook(editor: Editor): ParagraphStyleLook | null {
  const [first] = stylable(editor);
  if (!first) return null;
  const { doc } = editor.state;
  const style = styleOf(doc, first.node);
  const { align, indent, layout } = first.node.attrs;
  // A mark counts when the whole of the paragraph's text has it.
  const texts: PmNode[] = [];
  first.node.forEach((child) => { if (child.isText) texts.push(child); });
  const own: MarkV4[] = (texts[0]?.marks ?? []).filter((mark) => texts.every((text) => mark.isInSet(text.marks)))
    .map((mark) => (mark.type.name === "letterSpacing" ? { type: "letterSpacing", twips: mark.attrs.twips as number } : mark.type.name) as MarkV4);
  const marks = PARAGRAPH_STYLE_MARKS.flatMap((name) =>
    [own, style?.marks ?? []].flatMap((list) => list.filter((mark) => markV4Type(mark) === name)).slice(0, 1));
  const merged = { ...style?.layout, ...(layout as ParagraphStyle["layout"] | null) };
  const look: ParagraphStyleLook = {};
  if (align ?? style?.align) look.align = align ?? style?.align;
  if ((indent ?? style?.indent) !== undefined && (indent ?? style?.indent) !== null) look.indent = indent ?? style?.indent;
  if (Object.keys(merged).length > 0) look.layout = merged;
  if (marks.length > 0) look.marks = marks;
  return look;
}

/** The attributes a paragraph gets from its style, for the keys it does not carry. `layout` is not drawn yet, its own neither.
 * Never an inline `style`: when the browser edits across paragraphs the editor reads the DOM back, and the marks' parse
 * rules would take `font-weight` and the like for the student's own. The sheet draws these attributes instead. */
function drawn(style: ParagraphStyle, paragraph: PmNode): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const mark of style.marks ?? []) {
    const type = markV4Type(mark);
    attrs[`data-styled-${type.toLowerCase()}`] = "";
    if (typeof mark !== "string" && mark.type === "letterSpacing") attrs.style = `--styled-letter-spacing:${mark.twips / 20}pt`;
  }
  if (paragraph.attrs.align === null && style.align) attrs["data-styled-align"] = style.align;
  // The sheet's indent rule reads `data-indent`, which the paragraph writes only for an indent of its own.
  // `data-indent-styled` keeps it out of the paragraph's own indent when the editor reads its DOM back.
  if (paragraph.attrs.indent === null && style.indent) Object.assign(attrs, { "data-indent": String(style.indent), "data-indent-styled": "" });
  return attrs;
}

/** A copy that keeps only a paragraph's content (the reader, the print) takes what its named style put on it. */
export function carryParagraphStyle(from: Element, to: HTMLElement): void {
  const indent = from.hasAttribute("data-indent-styled");
  for (const { name, value } of from.attributes) {
    if (name.startsWith("data-styled-") || (indent && (name === "data-indent" || name === "data-indent-styled"))) to.setAttribute(name, value);
  }
  const spacing = (from as HTMLElement).style.getPropertyValue("--styled-letter-spacing");
  if (spacing) to.style.setProperty("--styled-letter-spacing", spacing);
}

function decorations(doc: PmNode): DecorationSet {
  if (paragraphStylesOf(doc).length === 0) return DecorationSet.empty;
  const found: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "paragraph") return !node.isTextblock;
    const style = styleOf(doc, node);
    if (style) found.push(Decoration.node(pos, pos + node.nodeSize, drawn(style, node)));
    return false;
  });
  return DecorationSet.create(doc, found);
}

export function paragraphStyleLook(): Plugin<DecorationSet> {
  const plugin: Plugin<DecorationSet> = new Plugin<DecorationSet>({
    state: {
      init: (_, state) => decorations(state.doc),
      apply: (tr, old) => (tr.docChanged ? decorations(tr.doc) : old),
    },
    props: { decorations: (state) => plugin.getState(state) },
  });
  return plugin;
}
