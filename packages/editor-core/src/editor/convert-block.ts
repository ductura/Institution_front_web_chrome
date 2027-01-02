/**
 * ED-POB-99 "Pretvori u": the whole blocks the selection touches become another kind of block, in one step.
 *
 * `planConversion` never changes anything. It says what the new form cannot carry, so the student sees it first:
 *   - `blocked`: content of the work or the record of where text came from would be gone (a citation in a heading,
 *     text that was not typed here in a table, whose cells keep no origin). There is no transaction then.
 *   - `losses`: the look, a setting of the block or a link to it goes (alignment, colours, the section a heading starts,
 *     a cross-reference without its target).
 * All text stays, in its order. A block that only changes its kind keeps its id, so comments and origin stay with it.
 */
import type { Node as PmNode, NodeType } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { AllSelection, NodeSelection, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";

import { BOX_KINDS, MAX_TABLE_CELLS, TABLE_LOOK_FIELDS, type BoxKind, type TableCellCitation } from "../document/document/schema";
import { canBeHeading } from "./citation";
import { commentHighlightKey } from "./comment-anchor";
import { crossReferenceTargets } from "./cross-references";
import { validBlockAtom } from "./extensions-v4";
import { blockAtomToAttrs } from "./interop-v4";

export type ConvertTarget = "paragraph" | "heading1" | "heading2" | "heading3" | "bulletItem" | "orderedItem" | "quote" | "table" | `box:${BoxKind}`;
export type Loss = "marks" | "align" | "listMarker" | "level" | "variant" | "references" | "comments" | "tableLook" | "tableSizes" | "tableHeader" | "tableCaption" | "divider" | "tableOrigin" | "cellOrigin" | "section" | "definition";
export type Blocked = "nothing" | "otherBlock" | "atoms" | "origin" | "originUnknown" | "tableInvalid";
/** Where the text of a range came from, as the sheet's record says. The cells of a table keep no such record. */
export type OriginIn = (from: number, to: number) => "typed" | "other" | "unknown";
export type Conversion =
  | { readonly blocked: Blocked }
  | { readonly blocked: null; readonly losses: readonly Loss[]; readonly tr: Transaction; readonly tablePos: number | null; readonly split?: TableSplit };
/** What stands between the columns: a tab, a semicolon, the sign |, or nothing (every line is one cell). */
export const SEPARATORS = ["tab", "semicolon", "pipe", "line"] as const;
export type Separator = (typeof SEPARATORS)[number];
export type TableSplit = { readonly separator: Separator; readonly rows: readonly (readonly string[])[] };

const TEXT_BLOCKS: readonly string[] = ["paragraph", "heading", "bulletItem", "orderedItem", "quote"];
const REFERABLE: readonly string[] = ["heading", "box", "table"];
/** What one kind of block alone holds (§2.19, §2.20); it is named as itself, also when a heading loses it. */
const OWN: readonly string[] = ["section", "definition"];
/** Marks that say where text came from; they go only with the text (`createProvenanceGuard`). */
const PROVENANCE: readonly string[] = ["paste", "imported"];
const CELL = "|";
/** What draws the item's number or sign; it goes with the kind of list. */
const LIST_LOOK: readonly string[] = ["listStyle", "start", "marker", "checked"];
const BETWEEN: Readonly<Record<Exclude<Separator, "line">, string>> = { tab: "\t", semicolon: ";", pipe: CELL };

type Span = { readonly from: number; readonly to: number; readonly blocks: readonly PmNode[] };

/** The top-level blocks the selection touches. A range that ends at the very start of a block does not touch it. */
function spanOf(state: EditorState): Span | null {
  const { $from, $to, from, to } = state.selection;
  if (state.selection instanceof NodeSelection && state.selection.node.isBlock && $from.depth === 0) return { from, to, blocks: [state.selection.node] };
  // Ctrl+A selects the document itself, not a place in its first block.
  if (state.selection instanceof AllSelection) return { from: 0, to: state.doc.content.size, blocks: state.doc.children };
  if ($from.depth === 0) return null;
  let last = $to.index(0);
  if (last > $from.index(0) && $to.pos <= $to.start(1)) last -= 1;
  const blocks: PmNode[] = [];
  const start = $from.before(1);
  let end = start;
  for (let i = $from.index(0); i <= last; i += 1) { blocks.push(state.doc.child(i)); end += state.doc.child(i).nodeSize; }
  return { from: start, to: end, blocks };
}

const some = (node: PmNode, test: (child: PmNode) => boolean): boolean => {
  let found = false;
  node.descendants((child) => { if (!found && test(child)) found = true; return !found; });
  return found;
};

/** The kind all blocks of the selection already have, or null when they differ. */
export function currentKind(state: EditorState): ConvertTarget | null {
  const kinds = new Set((spanOf(state)?.blocks ?? []).map((node) => node.type.name === "heading" ? `heading${String(node.attrs.level)}`
    : node.type.name === "box" ? `box:${String(node.attrs.kind)}` : node.type.name));
  return kinds.size === 1 ? [...kinds][0] as ConvertTarget : null;
}

/** The targets this schema can hold, in the order they are offered. */
export function convertTargets(state: EditorState): ConvertTarget[] {
  const has = (name: string) => state.schema.nodes[name] !== undefined;
  return [
    "paragraph", "heading1", "heading2", "heading3",
    ...(["bulletItem", "orderedItem", "quote", "table"] as const).filter(has),
    ...(has("box") ? BOX_KINDS.map((kind) => `box:${kind}` as const) : []),
  ];
}

export function planConversion(state: EditorState, target: ConvertTarget, origin: OriginIn, separator?: Separator): Conversion {
  const span = spanOf(state);
  if (!span || currentKind(state) === target) return { blocked: "nothing" };
  if (span.blocks.length === 1 && span.blocks[0]!.type.name === "table") {
    return target === "paragraph" ? tableToText(state, span) : { blocked: "otherBlock" };
  }
  if (span.blocks.some((node) => node.type.name !== "box" && !TEXT_BLOCKS.includes(node.type.name))) return { blocked: "otherBlock" };
  // A box holds paragraphs only: it is read through them.
  const lines = span.blocks.flatMap((node) => (node.type.name === "box" ? node.children : [node]));
  if (target === "table") return linesToTable(state, span, lines, origin, separator);
  return linesToBlocks(state, span, lines, target);
}

/** The references of the work to a block that will no longer be a target. */
function losesReferences(state: EditorState, span: Span, staysTarget: boolean): boolean {
  if (staysTarget) return false;
  const targets = new Set(crossReferenceTargets(state.doc).map(({ id }) => id as string));
  const gone = new Set(span.blocks.filter((node) => REFERABLE.includes(node.type.name)).map((node) => node.attrs.nodeId as string).filter((id) => targets.has(id)));
  return gone.size > 0 && some(state.doc, (node) => node.type.name === "crossReference" && gone.has(node.attrs.targetId as string));
}

function linesToBlocks(state: EditorState, span: Span, lines: readonly PmNode[], target: Exclude<ConvertTarget, "table">): Conversion {
  const { nodes } = state.schema;
  const heading = target.startsWith("heading");
  const box = target.startsWith("box:") ? target.slice(4) : null;
  const type: NodeType | undefined = heading ? nodes.heading : box ? nodes.paragraph : nodes[target];
  if (!type || (box && !nodes.box)) return { blocked: "nothing" };
  if (heading && !lines.every(canBeHeading)) return { blocked: "atoms" };
  const losses = new Set<Loss>();
  const level = heading ? Number(target.slice(-1)) : null;
  const kept = lines.map((line) => {
    const attrs: Record<string, unknown> = { ...(level ? { level } : {}) };
    for (const [name, value] of Object.entries(line.attrs)) {
      if (heading && name === "level") continue;
      if (LIST_LOOK.includes(name) && type !== line.type) {
        if (value !== null) losses.add("listMarker");
        continue;
      }
      if (type.spec.attrs && name in type.spec.attrs && !(name === "level" && line.type.name === "heading")) attrs[name] = value;
      else if (OWN.includes(name)) { if (value !== null) losses.add(name as "section" | "definition"); }
      else if (value !== null && value !== 0 && line.type.name !== "heading") losses.add(name === "level" ? "level" : name === "variantGroup" ? "variant" : "align");
    }
    return type.create(attrs, line.content);
  });
  if (losesReferences(state, span, heading && span.blocks.every((node) => node.type.name === "heading"))) losses.add("references");

  const tr = closeHistory(state.tr);
  const simple = !box && span.blocks.every((node) => node.type.name !== "box");
  if (simple) {
    // The text is never taken out, so its origin, its comments and the caret stay where they are.
    let pos = span.from;
    for (const node of kept) { tr.setNodeMarkup(pos, type, node.attrs); pos += node.nodeSize; }
    return { blocked: null, losses: [...losses], tr, tablePos: null };
  }
  // Out of the boxes first (from the last, so the earlier places hold), then the kinds, then the new box round all.
  let pos = span.to;
  for (const node of [...span.blocks].reverse()) {
    pos -= node.nodeSize;
    if (node.type.name !== "box") continue;
    const range = tr.doc.resolve(pos + 2).blockRange(tr.doc.resolve(pos + node.nodeSize - 2));
    if (!range) return { blocked: "otherBlock" };
    tr.lift(range, 0);
  }
  pos = span.from;
  for (const node of kept) { if (tr.doc.nodeAt(pos)?.type !== type || heading) tr.setNodeMarkup(pos, type, node.attrs); pos += node.nodeSize; }
  if (box) {
    const range = tr.doc.resolve(span.from + 1).blockRange(tr.doc.resolve(pos - 1));
    if (!range) return { blocked: "otherBlock" };
    tr.wrap(range, [{ type: nodes.box!, attrs: { kind: box } }]);
  }
  return { blocked: null, losses: [...losses], tr, tablePos: null };
}

/** A semicolon is also a sign of ordinary sentences, so it counts only when every line has one. */
function separatorOf(texts: readonly string[]): Separator {
  if (texts.some((text) => text.includes(BETWEEN.tab))) return "tab";
  if (texts.some((text) => text.includes(BETWEEN.pipe))) return "pipe";
  return texts.length > 0 && texts.every((text) => text.includes(BETWEEN.semicolon)) ? "semicolon" : "line";
}

/** The Markdown line "|---|:---:|": only right under the header, as wide as it and with rows below. Elsewhere dashes are data. */
const isDivider = ([header, second, ...body]: readonly (readonly string[])[]): boolean =>
  body.length > 0 && second?.length === header?.length && second!.every((cell) => /^:?-{3,}:?$/u.test(cell));

/** Each line becomes a row, cut at the separator; a shorter line gets empty cells at its end. */
function linesToTable(state: EditorState, span: Span, all: readonly PmNode[], origin: OriginIn, asked?: Separator): Conversion {
  const type = state.schema.nodes.table;
  if (!type) return { blocked: "nothing" };
  const lines = all.filter((line) => line.content.size > 0);
  if (lines.some((line) => some(line, (child) => !child.isText))) return { blocked: "atoms" };
  if (lines.some((line) => some(line, (child) => child.marks.some((mark) => PROVENANCE.includes(mark.type.name))))) return { blocked: "origin" };
  if (lines.length === 0) return { blocked: "nothing" };
  const from = origin(span.from, span.to);
  if (from !== "typed") return { blocked: from === "other" ? "origin" : "originUnknown" };
  const separator = asked ?? separatorOf(lines.map((line) => line.textContent));
  const cut = lines.map((line) => (separator === "line" ? [line.textContent] : line.textContent.split(BETWEEN[separator])).map((cell) => cell.trim()));
  // "| a | b |": when every line is closed by the sign on both sides, the outer signs are its frame and not two empty columns.
  const framed = separator === "pipe" && cut.every((row) => row.length > 2 && row[0] === "" && row.at(-1) === "");
  const inner = framed ? cut.map((row) => row.slice(1, -1)) : cut;
  const divided = separator === "pipe" && isDivider(inner);
  const cells = divided ? inner.filter((_, index) => index !== 1) : inner;
  const width = Math.max(...cells.map((row) => row.length));
  if (cells.length * width > MAX_TABLE_CELLS) return { blocked: "tableInvalid" };
  const rows = cells.map((row) => [...row, ...Array<string>(width - row.length).fill("")]);
  const valid = validBlockAtom("table", { rows, header: rows.length > 1, stripes: false, landscape: false });
  if (!valid) return { blocked: "tableInvalid" };
  const losses: Loss[] = divided ? ["divider", "cellOrigin"] : ["cellOrigin"];
  if (lines.some(line => LIST_LOOK.some((name) => line.attrs[name] != null))) losses.push("listMarker");
  if (lines.some((line) => some(line, (child) => child.marks.length > 0))) losses.push("marks");
  // Also from an empty block, which gets no row.
  for (const name of OWN) if (all.some((line) => line.attrs[name] != null)) losses.push(name as "section" | "definition");
  if (losesReferences(state, span, false)) losses.push("references");
  if (commentHighlightKey.getState(state)?.find(span.from, span.to).length) losses.push("comments");
  const tr = closeHistory(state.tr);
  // Writing goes on after the table, so the sheet never ends with it.
  const after = tr.doc.resolve(span.to).nodeAfter;
  const blocks = [type.create(blockAtomToAttrs(valid)), ...(after?.isTextblock && !after.type.spec.code ? [] : [state.schema.nodes.paragraph!.create()])];
  tr.replaceWith(span.from, span.to, blocks);
  tr.setSelection(TextSelection.near(tr.doc.resolve(span.from + 1), 1));
  return { blocked: null, losses, tr, tablePos: span.from, split: { separator, rows } };
}

/** What a table of schema v5 says of its measures and alignment; an older one has none of these attributes. */
const SIZES: readonly string[] = ["columnWidths", ...TABLE_LOOK_FIELDS, "verticalAlign", "cellAligns"];

/**
 * Each row becomes a paragraph "a | b", the title a paragraph above and the source one below. When a cell itself holds
 * the sign |, a tab stands between the cells, so the edges of the columns can still be told.
 */
function tableToText(state: EditorState, span: Span): Conversion {
  const { attrs } = span.blocks[0]!;
  const { paragraph } = state.schema.nodes;
  const line = (text: string) => paragraph!.create(null, text === "" ? null : state.schema.text(text));
  const rows = attrs.rows as string[][];
  const holds = (sign: string) => rows.some((row) => row.some((cell) => cell.includes(sign)));
  const between = holds(CELL) && !holds(BETWEEN.tab) ? BETWEEN.tab : ` ${CELL} `;
  // A citation at the end of a cell stays a citation, in the same place of the line.
  const cited = new Map(((attrs.cellCitations ?? []) as TableCellCitation[]).map(({ row, column, ...own }) => [`${row},${column}`, own]));
  const rowLine = (row: string[], r: number) => paragraph!.create(null, row.flatMap((cell, c) => {
    const own = cited.get(`${r},${c}`);
    const before = (c > 0 ? between : "") + cell + (own && cell !== "" ? " " : "");
    return [...(before === "" ? [] : [state.schema.text(before)]), ...(own ? [state.schema.nodes.citation!.create(own)] : [])];
  }));
  const words = (...texts: unknown[]) => texts.filter((text): text is string => typeof text === "string" && text !== "").map(line);
  const lines = [...words(attrs.title), ...rows.map(rowLine).filter((made) => made.childCount > 0), ...words(attrs.note, attrs.source)];
  const losses: Loss[] = ["tableOrigin"];
  if (attrs.headerFill || attrs.lineStyle || attrs.stripes || attrs.landscape || (attrs.cellFills as unknown[] | null)?.length || (attrs.merges as unknown[] | null)?.length) losses.unshift("tableLook");
  if (SIZES.some((name) => attrs[name] !== undefined && attrs[name] !== null)) losses.unshift("tableSizes");
  if (attrs.title || attrs.note || attrs.source) losses.unshift("tableCaption");
  if (attrs.header) losses.unshift("tableHeader");
  if (losesReferences(state, span, false)) losses.push("references");
  const tr = closeHistory(state.tr);
  tr.replaceWith(span.from, span.to, lines.length > 0 ? lines : [line("")]);
  tr.setSelection(TextSelection.near(tr.doc.resolve(span.from + 1), 1));
  return { blocked: null, losses, tr, tablePos: null };
}
