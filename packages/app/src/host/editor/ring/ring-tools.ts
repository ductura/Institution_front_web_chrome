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
import type { ToolKey } from "../rules/profiles.ts";
import { removeObject } from "../selection-bubble/object-at-menu";
import { unitRange, type Span } from "../selection-bubble/selection-unit";
import { slashCommandsOf } from "../slash-commands";
import { tableHr } from "../table/messages.hr";
import { emptyTable, tableBeforeCaret } from "../table/table-commands";
import { clampCell, editAtCell, mergeAt, tableInUse, writeTable, type CellEdit } from "../table/table-edit";
import { requestToolbarAction, toolbarActionOffered } from "../toolbar/palette-request";
import { hasUnderline } from "../toolbar/underline-tool";
import { ringHr as t } from "./messages.hr";

/** What the server confirmed for this work. */
/** `profileTools`: what the faculty and the kind of work put first (ED-POB-103); unknown keeps the general order. */
export type RingWork = { readonly version: number | undefined; readonly underline: boolean; readonly profileTools?: readonly ToolKey[] | null; readonly workType?: string | undefined };
/** `cell`: the tools are for this cell of the table that the range is (ED-KRUG-02), and for nothing outside of it. */
export type RingTools = { readonly range: Span; readonly items: readonly RingItem[]; readonly block?: boolean; readonly cell?: { readonly row: number; readonly column: number }; readonly profileTools?: readonly ToolKey[]; readonly workType?: string };

/** With fewer tools than this there is no ring. */
export const MIN_TOOLS = 3;
const TEXT_BLOCKS = ["paragraph", "heading", "bulletItem", "orderedItem", "quote"];
const COLOURS = [["#f7dd6b", t.yellow], ["#b9e2b0", t.green], ["#b5d5f2", t.blue], ["#f3bfd2", t.pink]] as const;
const NO_MARK = "no-mark";
export const KINDS: Readonly<Record<string, ConvertTarget>> = {
  bullets: "bulletItem", numbers: "orderedItem", "no-list": "paragraph", h1: "heading1", h2: "heading2", h3: "heading3", text: "paragraph",
};

/** ED-KRUG-02: the table the ring puts in, as the prototype draws it. */
export const NEW_TABLE = { rows: 3, columns: 3 } as const;

/** The marked text, the sentence with the caret in it, or the empty line with the caret (a range of no length). The sentence is only pointed at: typing never replaces it. */
export function ringRange(state: EditorState): Span | null {
  const { selection, doc } = state;
  if (!(selection instanceof TextSelection || selection instanceof AllSelection)) return null;
  const { empty, from, to, $from } = selection;
  if (empty && $from.parent.content.size === 0) return TEXT_BLOCKS.includes($from.parent.type.name) && $from.depth === 1 ? { from, to } : null;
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

/** Three by three little boxes, `on` in the ring's own accent: which part of a table the tool is about. */
const grid = (...on: number[]): RingItem["sample"] => ({ text: "", style: {
  display: "block", width: 55, height: 43,
  background: Array.from({ length: 9 }, (_, n) => {
    const ink = on.includes(n) ? "var(--ring-accent)" : "color-mix(in srgb, currentColor 75%, transparent)";
    return `linear-gradient(${ink} 0 0) ${n % 3 * 19}px ${Math.floor(n / 3) * 15}px / 17px 13px no-repeat`;
  }).join(", "),
} });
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

const small = (text: string): RingItem["sample"] => ({ text, style: { fontSize: 26 } });

function listTool(state: EditorState): RingItem[] {
  const now = currentKind(state);
  const items = kindItems(state, [
    { id: "bullets", label: `•  ${t.bullets}`, name: t.bullets, sample: small("• Aa") },
    { id: "numbers", label: `1.  ${t.numbers}`, name: t.numbers, sample: small("1. Aa") },
    ...(now === null || ["paragraph", "bulletItem", "orderedItem"].includes(now) ? [{ id: "no-list", label: t.noList, sample: small("Aa") }] : []),
  ]);
  return items.length > 0 ? [{ id: "list", label: `•  ${t.list}`, name: t.list, sample: small("• Aa"), items }] : [];
}

function headingTool(state: EditorState): RingItem[] {
  const items = kindItems(state, [
    { id: "h1", label: t.h1, style: { fontSize: 25, fontWeight: 600 }, sample: aa({ fontSize: 44, fontWeight: 700 }) },
    { id: "h2", label: t.h2, style: { fontSize: 22, fontWeight: 600 }, sample: aa({ fontSize: 35, fontWeight: 700 }) },
    { id: "h3", label: t.h3, style: { fontSize: 20, fontWeight: 600, fontStyle: "italic" }, sample: aa({ fontSize: 28, fontWeight: 700, fontStyle: "italic" }) },
    { id: "text", label: t.text, sample: small("Aa") },
  ]);
  return items.length > 0 ? [{ id: "heading", label: t.heading, style: { fontSize: 25, fontWeight: 600 }, sample: aa({ fontSize: 42, fontWeight: 700 }), items }] : [];
}

/** ED-KRUG-02: what an empty line can become. A table, a picture and a formula stand here only while the toolbar itself offers them. */
function lineTools(editor: Editor): RingItem[] {
  const offered = slashCommandsOf(editor);
  return [
    ...headingTool(editor.state),
    ...(offered.tablica ? [{ id: "table", label: t.table, sample: grid(0, 1, 2) }] : []),
    ...(offered.slika ? [{ id: "image", label: t.image, sample: { text: t.image, style: { fontSize: 24 } } }] : []),
    ...(toolbarActionOffered("formula") ? [{ id: "formula", label: t.formula, style: { fontStyle: "italic" }, sample: { text: "k ⁄ n", style: { fontSize: 28, fontStyle: "italic" } } }] : []),
    ...listTool(editor.state),
    // Keep the original one-press 3 × 3 action. The size picker also fits in Svi alati.
    ...(offered.tablica ? [{ id: "table-grid", label: t.tableGrid, name: t.gridName, sample: grid(0, 1, 3, 4) }] : []),
  ];
}

/** Puts in what the empty line was chosen for, by the toolbar's own ways: the picture and the formula ask in their windows. */
function insertAtLine(editor: Editor, id: string): boolean {
  if (id === "formula") return requestToolbarAction("formula");
  if (id === "image") { slashCommandsOf(editor).slika?.(); return true; }
  if (!insertRingTable(editor, NEW_TABLE.rows, NEW_TABLE.columns)) return false;
  const drawn = tableBeforeCaret(editor);
  requestAnimationFrame(() => drawn?.querySelector<HTMLElement>("[data-row]")?.focus());
  return true;
}

/** The grid checks its original document and selection; also check the live toolbar offer at commit. */
export function insertRingTable(editor: Editor, rows: number, columns: number): boolean {
  if (editor.isDestroyed || !editor.isEditable || !slashCommandsOf(editor).tablica) return false;
  const range = ringRange(editor.state);
  if (!range || range.from !== range.to) return false;
  const before = editor.state.doc;
  const table = emptyTable({ rows, columns });
  if (!table || !editor.chain().focus(undefined, { scrollIntoView: false }).command(({ tr }) => { closeHistory(tr); return true; }).insertTable(table).run()) return false;
  if (editor.isDestroyed || editor.state.doc.eq(before)) return false;
  // What is typed in the first cell at once is a step of its own.
  editor.view.dispatch(closeHistory(editor.state.tr));
  return true;
}

/** The tools for the place, always in the prototype's order; null when there is no ring there. */
export function ringTools(editor: Editor, work: RingWork): RingTools | null {
  if (editor.isDestroyed || !editor.isEditable) return null;
  const { state } = editor;
  const range = ringRange(state);
  if (!range) return null;
  if (range.from === range.to) {
    const items = lineTools(editor);
    return items.length >= MIN_TOOLS ? { range, items, ...(work.profileTools && { profileTools: work.profileTools }), ...(work.workType && { workType: work.workType }) } : null;
  }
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
    items.push(...listTool(state), ...headingTool(state));
  }
  return items.length >= MIN_TOOLS ? { range, items } : null;
}

/** The table's own line edits, by the ring's names for them. */
export const CELL_EDITS: Readonly<Record<string, CellEdit>> = { "row-add": "rowAdd", "column-add": "columnAdd", "row-remove": "rowDelete", "column-remove": "columnDelete" };
const REMOVE_TABLE = "table-remove";
const ALIGNMENTS = [["left", t.left], ["center", t.center], ["right", t.right]] as const;
type UsedCell = NonNullable<ReturnType<typeof tableInUse>>;

/** A merged cell is drawn using the alignment of its first column, as in the exports. */
function columnOf({ table, cell }: UsedCell) {
  return mergeAt(table, cell)?.column ?? cell.column;
}

/** Preview and write must agree. The canonical default (all left) is an absent field. */
export function alignAtCell(used: UsedCell, id: string) {
  const choice = ALIGNMENTS.find(([value]) => id === `align-${value}`);
  if (!choice || !("columnAligns" in used.target.attrs)) return null;
  const [value, label] = choice;
  const column = columnOf(used);
  const { table } = used;
  const current = table.columnAligns?.[column] ?? "left";
  const aligns = table.rows[0]!.map((_, i) => i === column ? value : table.columnAligns?.[i] ?? "left");
  return {
    table: current === value ? table : { ...table, columnAligns: aligns.some(a => a !== "left") ? aligns : undefined },
    said: t.aligned(column + 1, label),
  };
}

/** ED-KRUG-02: the tools for the cell with the cursor. What the table would refuse (its last row or column) is left out. */
export function cellTools(editor: Editor, version?: number): RingTools | null {
  const used = editor.isDestroyed || !editor.isEditable ? null : tableInUse(editor);
  const node = used && editor.state.doc.nodeAt(used.target.pos);
  if (!used || !node) return null;
  const able = (item: RingItem) => (editAtCell(used.table, CELL_EDITS[item.id]!, used.cell) ? [item] : []);
  const lines = [
    ...able({ id: "row-remove", label: t.row, sample: grid(3, 4, 5) }),
    ...able({ id: "column-remove", label: t.column, sample: grid(1, 4, 7) }),
  ];
  const whole = grid(0, 1, 2, 3, 4, 5, 6, 7, 8);
  const items: RingItem[] = [
    ...able({ id: "row-add", label: t.addRow, name: t.newRow, sample: grid(6, 7, 8) }),
    ...able({ id: "column-add", label: t.addColumn, name: t.newColumn, sample: grid(2, 5, 8) }),
    lines.length > 0
      ? { id: "remove", label: t.remove, sample: { text: t.remove, style: { fontSize: 24 } }, items: [...lines, { id: REMOVE_TABLE, label: t.wholeTable, sample: whole }] }
      : { id: REMOVE_TABLE, label: t.remove, name: t.removeTable, sample: whole },
  ];
  if (version === 5 && "columnAligns" in node.attrs) {
    const current = used.table.columnAligns?.[columnOf(used)] ?? "left";
    items.push({ id: "column-align", label: t.align, name: t.alignColumn, sample: { text: t.alignColumn, style: { fontSize: 17 } },
      items: ALIGNMENTS.map(([value, label]) => ({
        id: `align-${value}`, label, checked: current === value, sample: { text: label, style: { fontSize: 20 } },
      })),
    });
  }
  return items.length >= MIN_TOOLS ? { range: { from: used.target.pos, to: used.target.pos + node.nodeSize }, items, cell: used.cell } : null;
}

/** Does the tool chosen for a cell, in one step of undo, and says what was done; null when the cell is no longer there. */
export function applyCellTool(editor: Editor, opened: RingTools, { id }: RingItem, version?: number): string | null {
  const now = cellTools(editor, version);
  const used = tableInUse(editor);
  const same = now?.cell && opened.cell && now.range.from === opened.range.from && now.cell.row === opened.cell.row && now.cell.column === opened.cell.column;
  if (!same || !used || !now.items.flatMap((one) => one.items ?? [one]).some((one) => one.id === id)) return null;
  if (id === REMOVE_TABLE) return removeObject(editor, { pos: used.target.pos, node: editor.state.doc.nodeAt(used.target.pos)! }) ? t.tableRemoved : null;
  const action = CELL_EDITS[id];
  const aligned = alignAtCell(used, id);
  const done = action && editAtCell(used.table, action, used.cell);
  const table = aligned?.table ?? done?.table;
  if (!table || (table !== used.table && !writeTable(editor, table, used.target))) return null;
  // The writing goes on in the same cell, or in the one that took its place; one under a merged cell is not drawn, that cell is.
  const next = clampCell(table, used.cell);
  const { row, column } = mergeAt(table, next) ?? next;
  const at = used.grid.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${column}"]`);
  if (at && document.activeElement !== at) at.focus({ preventScroll: true });
  if (aligned) return aligned.said;
  if (!done) return null;
  const said = { rowAdd: tableHr.rowAdded, columnAdd: tableHr.columnAdded, rowDelete: tableHr.rowDeleted, columnDelete: tableHr.columnDeleted }[action];
  return `${said(done.line + 1)} ${tableHr.editDone(done.table.rows.length, done.table.rows[0]!.length)}`;
}

/** Does the chosen tool: one command and one step of undo. False when the place no longer takes it. */
export function applyTool(editor: Editor, work: RingWork, opened: Span, { id }: RingItem): boolean {
  // Read again at the moment of the change: the work may have been locked or changed while the ring was open.
  const now = ringTools(editor, work);
  const item = now?.items.flatMap((one) => one.items ?? [one]).find((one) => one.id === id);
  if (!now || !item || now.range.from !== opened.from || now.range.to !== opened.to) return false;
  if (["table", "image", "formula"].includes(id)) return insertAtLine(editor, id);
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
