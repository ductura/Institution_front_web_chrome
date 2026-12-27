// ED-KRUG-01: which tools the ring offers for the text it works on, and the one command each of them is. A tool the
// work cannot store, or a kind of block that would be refused or would lose something there, is left out; the
// right-click menu's "Pretvori u" still offers those, with its own warning.
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as PmNode } from "@tiptap/pm/model";
import { AllSelection, TextSelection, type EditorState } from "@tiptap/pm/state";
import type { RingItem } from "@ductura/ui";

import { convertTargets, currentKind, planConversion, type ConvertTarget } from "../../../../../editor-core/src/editor/convert-block";
import { askToConvert } from "../convert/ask-to-convert";
import { markerAvailable } from "../insert-blocks/insert-blocks-model";
import { unitRange, type Span } from "../selection-bubble/selection-unit";
import { hasUnderline } from "../toolbar/underline-tool";
import { ringHr as t } from "./messages.hr";

/** What the server confirmed for this work. */
export type RingWork = { readonly version: number | undefined; readonly underline: boolean };
export type RingTools = { readonly range: Span; readonly items: readonly RingItem[] };

/** With fewer tools than this there is no ring. */
export const MIN_TOOLS = 3;
const TEXT_BLOCKS = ["paragraph", "heading", "bulletItem", "orderedItem", "quote"];
const COLOURS = [["#f7dd6b", t.yellow], ["#b9e2b0", t.green], ["#b5d5f2", t.blue], ["#f3bfd2", t.pink]] as const;
const NO_MARK = "no-mark";
export const KINDS: Readonly<Record<string, ConvertTarget>> = {
  bullets: "bulletItem", numbers: "orderedItem", "no-list": "paragraph", h1: "heading1", h2: "heading2", h3: "heading3", text: "paragraph",
};

/** The marked text, or the sentence with the caret in it. The sentence is only pointed at: typing never replaces it. */
export function ringRange(state: EditorState): Span | null {
  const { selection, doc } = state;
  if (!(selection instanceof TextSelection || selection instanceof AllSelection)) return null;
  const { empty, from, to, $from } = selection;
  if (empty) return TEXT_BLOCKS.includes($from.parent.type.name) ? unitRange(state, "sentence") : null;
  return doc.textBetween(from, to, " ").trim() === "" ? null : { from, to };
}

/** The blocks of text the range touches, with their places. */
export function textBlocks(doc: PmNode, { from, to }: Span): { node: PmNode; pos: number }[] {
  const blocks: { node: PmNode; pos: number }[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true;
    if (from < pos + node.nodeSize - 1 && to > pos + 1) blocks.push({ node, pos });
    return false;
  });
  return blocks;
}

/** The value `read` gives for all the text of the range; undefined when it differs. */
function common<T>(doc: PmNode, { from, to }: Span, read: (node: PmNode) => T): T | undefined {
  const values = new Set<T>();
  doc.nodesBetween(from, to, (node) => { if (node.isText) values.add(read(node)); });
  return values.size === 1 ? [...values][0] : undefined;
}

const aa = (style?: RingItem["style"]) => ({ text: "Aa", ...(style && { style }) });

function kindItems(state: EditorState, all: readonly RingItem[]): RingItem[] {
  const now = currentKind(state);
  const targets = convertTargets(state);
  const items = all.flatMap((item): RingItem[] => {
    const target = KINDS[item.id]!;
    if (target === now) return [{ ...item, checked: true }];
    if (!targets.includes(target)) return [];
    // Only a table asks where its text came from, and the ring makes none.
    const plan = planConversion(state, target, () => "unknown");
    return plan.blocked === null && plan.losses.length === 0 ? [item] : [];
  });
  return items.length >= 2 ? items : [];
}

/** The tools for the place, always in the prototype's order; null when there is no ring there. */
export function ringTools(editor: Editor, work: RingWork): RingTools | null {
  if (editor.isDestroyed || !editor.isEditable) return null;
  const { state } = editor;
  const range = ringRange(state);
  if (!range) return null;
  const { doc, schema } = state;
  const blocks = textBlocks(doc, range);
  const takes = (name: string) => {
    const type = schema.marks[name];
    return type !== undefined && blocks.length > 0 && blocks.every(({ node }) => node.type.allowsMarkType(type));
  };
  const on = (name: string) => common(doc, range, (node) => node.marks.some((mark) => mark.type.name === name)) === true;
  const items: RingItem[] = [];
  if (takes("bold")) items.push({ id: "bold", label: t.bold, style: { fontWeight: 700, fontSize: 19.5 }, sample: aa({ fontWeight: 700 }), checked: on("bold") });
  if (takes("italic")) items.push({ id: "italic", label: t.italic, style: { fontStyle: "italic" }, sample: aa({ fontStyle: "italic" }), checked: on("italic") });
  if (takes("underline") && hasUnderline(editor, work.underline, work.version)) {
    items.push({ id: "underline", label: t.underline, style: { textDecoration: "underline 1.2px", textUnderlineOffset: 4 }, sample: aa({ textDecoration: "underline", textUnderlineOffset: 5 }), checked: on("underline") });
  }
  // As in the bubble, a heading takes no colour.
  if (takes("highlight") && markerAvailable(editor, work.version) && blocks.every(({ node }) => node.type.name !== "heading")) {
    const now = common(doc, range, (node) => (node.marks.find((mark) => mark.type.name === "highlight")?.attrs.color as string | undefined) ?? NO_MARK);
    items.push({ id: "mark", label: t.mark, mark: COLOURS[0][0], sample: aa(), items: [
      ...COLOURS.map(([id, label]): RingItem => ({ id, label, mark: id, sample: aa(), checked: id === now })),
      { id: NO_MARK, label: t.noMark, sample: aa(), checked: now === NO_MARK },
    ] });
  }
  // A block inside a box would take the whole box apart.
  if (blocks.every(({ node, pos }) => TEXT_BLOCKS.includes(node.type.name) && doc.resolve(pos).depth === 0)) {
    const now = currentKind(state);
    const small = (text: string): RingItem["sample"] => ({ text, style: { fontSize: 26 } });
    const lists = kindItems(state, [
      { id: "bullets", label: `•  ${t.bullets}`, name: t.bullets, sample: small("• Aa") },
      { id: "numbers", label: `1.  ${t.numbers}`, name: t.numbers, sample: small("1. Aa") },
      ...(now === null || ["paragraph", "bulletItem", "orderedItem"].includes(now) ? [{ id: "no-list", label: t.noList, sample: small("Aa") }] : []),
    ]);
    if (lists.length > 0) items.push({ id: "list", label: `•  ${t.list}`, name: t.list, sample: small("• Aa"), items: lists });
    const headings = kindItems(state, [
      { id: "h1", label: t.h1, style: { fontSize: 25, fontWeight: 600 }, sample: aa({ fontSize: 44, fontWeight: 700 }) },
      { id: "h2", label: t.h2, style: { fontSize: 22, fontWeight: 600 }, sample: aa({ fontSize: 35, fontWeight: 700 }) },
      { id: "h3", label: t.h3, style: { fontSize: 20, fontWeight: 600, fontStyle: "italic" }, sample: aa({ fontSize: 28, fontWeight: 700, fontStyle: "italic" }) },
      { id: "text", label: t.text, sample: small("Aa") },
    ]);
    if (headings.length > 0) items.push({ id: "heading", label: t.heading, style: { fontSize: 25, fontWeight: 600 }, sample: aa({ fontSize: 42, fontWeight: 700 }), items: headings });
  }
  return items.length >= MIN_TOOLS ? { range, items } : null;
}

/** Does the chosen tool: one command and one step of undo. False when the place no longer takes it. */
export function applyTool(editor: Editor, work: RingWork, opened: Span, { id }: RingItem): boolean {
  // Read again at the moment of the change: the work may have been locked or changed while the ring was open.
  const now = ringTools(editor, work);
  const item = now?.items.flatMap((one) => one.items ?? [one]).find((one) => one.id === id);
  if (!now || !item || now.range.from !== opened.from || now.range.to !== opened.to) return false;
  const kind = KINDS[id];
  if (kind) {
    if (!item.checked) askToConvert(editor, kind);
    return true;
  }
  const colour = id === NO_MARK || id.startsWith("#");
  if (colour && item.checked) return true;
  const { anchor, head } = editor.state.selection;
  const whole = editor.state.selection instanceof AllSelection;
  const chain = editor.chain().focus(undefined, { scrollIntoView: false }).command(({ tr }) => { closeHistory(tr); return true; }).setTextSelection(now.range);
  if (id === NO_MARK) chain.unsetHighlight();
  else if (colour) chain.setHighlight(id);
  else if (item.checked) chain.unsetMark(id);
  else chain.setMark(id);
  // The caret goes back where it was, so the sentence is never left selected under the next key.
  return chain.command(({ tr }) => {
    tr.setSelection(whole ? new AllSelection(tr.doc) : TextSelection.create(tr.doc, anchor, head));
    return true;
  }).run();
}
