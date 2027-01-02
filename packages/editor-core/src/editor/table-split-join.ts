import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Fragment, Slice, type Attrs, type Node as PmNode } from "@tiptap/pm/model";
import { ReplaceStep, Step, StepMap, StepResult, type Mappable } from "@tiptap/pm/transform";
import { NodeSelection } from "@tiptap/pm/state";
import { isNodeId, MAX_TABLE_CELLS, type TableMerge } from "../document/document/schema";

export type TableStructureAction = { kind: "split"; row: number } | { kind: "join"; nextAttrs: Attrs | null };
export type TableStructureRefusal = "unavailable" | "row" | "merge" | "neighbour" | "columns" | "metadata" | "reference" | "limit";

function referenced(doc: PmNode, id: string) {
  let found = false;
  doc.descendants(node => {
    if (node.attrs.targetId === id || node.attrs.chartSource?.tableId === id) found = true;
    return !found;
  });
  return found;
}

/** The bar hands back the actual attributes it showed, never just a position. */
export function tableStructureRefusal(
  editor: Editor, pos: number, attrs: Attrs, action: TableStructureAction,
): TableStructureRefusal | null {
  if (editor.isDestroyed || !editor.isEditable || !Number.isInteger(pos) || pos < 0) return "unavailable";
  const { doc } = editor.state;
  if (pos >= doc.content.size || doc.resolve(pos).depth !== 0) return "unavailable";
  const first = doc.nodeAt(pos);
  if (first?.type.name !== "table" || first.attrs !== attrs || !isNodeId(attrs.nodeId)) return "unavailable";
  const rows = attrs.rows as string[][];
  if (action.kind === "split") {
    const { row } = action;
    if (!Number.isInteger(row) || row < 1 || row >= rows.length) return "row";
    return attrs.merges?.some((m: TableMerge) => m.row < row && m.row + m.rowSpan > row) ? "merge" : null;
  }

  const next = doc.nodeAt(pos + first.nodeSize);
  if (next?.type !== first.type) return "neighbour";
  const other = next.attrs;
  if (other !== action.nextAttrs || !isNodeId(other.nodeId) || other.nodeId === attrs.nodeId) return "unavailable";
  const width = rows[0]?.length;
  if (!width || width !== other.rows[0]?.length) return "columns";
  if ((rows.length + other.rows.length) * width > MAX_TABLE_CELLS) return "limit";
  // A single table has only one caption, source and header. Never discard the
  // second table's labels, explicit header colour or a different layout.
  if (other.title || other.source || other.note || other.headerFill ||
      ["landscape", "stripes", "widthPercent", "align", "columnWidths", "columnAligns", "verticalAlign", "lineStyle"]
        .some(key => JSON.stringify(attrs[key]) !== JSON.stringify(other[key]))) return "metadata";
  return referenced(doc, other.nodeId.toLowerCase()) ? "reference" : null;
}

type Coordinate = { row: number };
function coordinates(items: Coordinate[] | null, start: number, end: number) {
  const part = items?.filter(item => item.row >= start && item.row < end);
  return part?.length ? part.map(item => ({ ...item, row: item.row - start })) : null;
}

function section(attrs: Attrs, start: number, end: number) {
  const heights = attrs.rowHeights?.slice(start, end);
  return {
    ...attrs, rows: attrs.rows.slice(start, end),
    merges: coordinates(attrs.merges, start, end),
    cellFills: coordinates(attrs.cellFills, start, end),
    cellAligns: coordinates(attrs.cellAligns, start, end),
    cellCitations: coordinates(attrs.cellCitations, start, end),
    rowHeights: heights?.some(Boolean) ? heights : null,
    // Formulas name cells by their place (kept-fields.ts).
    cellFormulas: null,
    ...(start ? { nodeId: null, header: false, headerFill: null, title: null, source: null, note: null } : {}),
  };
}

function joined(first: Attrs, other: Attrs) {
  const append = (key: "merges" | "cellFills" | "cellAligns" | "cellCitations") => {
    const items = (other[key] ?? []).map((item: Coordinate) => ({ ...item, row: item.row + first.rows.length }));
    return items.length ? [...(first[key] ?? []), ...items] : first[key];
  };
  const heights = (attrs: Attrs) => attrs.rowHeights ?? attrs.rows.map(() => 0);
  return {
    ...first, rows: [...first.rows, ...other.rows],
    merges: append("merges"), cellFills: append("cellFills"), cellAligns: append("cellAligns"),
    cellCitations: append("cellCitations"),
    cellFormulas: null,
    rowHeights: first.rowHeights || other.rowHeights ? [...heights(first), ...heights(other)] : null,
  };
}

// A table occupies one position before and after the edit. Like an AttrStep,
// this leaves its boundaries intact for identity and history. The recorder needs
// the complete atom as a standard replacement, not a series of attribute steps.
// Keep it separate from the adjacent insertion/deletion even when ProseMirror
// compresses undo steps: a merged replacement would also remove the original id.
class TableFields extends Step {
  constructor(readonly pos: number, readonly table: PmNode) { super(); }
  private replacement() {
    return new ReplaceStep(this.pos, this.pos + 1, new Slice(Fragment.from(this.table), 0, 0));
  }
  apply(doc: PmNode) {
    const current = doc.nodeAt(this.pos);
    if (current?.type !== this.table.type || current.attrs.nodeId !== this.table.attrs.nodeId) {
      return StepResult.fail("The original table is no longer at this position");
    }
    return this.replacement().apply(doc);
  }
  toJSON() { return this.replacement().toJSON(); }
  override getMap() { return StepMap.empty; }
  invert(doc: PmNode) { return new TableFields(this.pos, doc.nodeAt(this.pos)!); }
  map(mapping: Mappable): TableFields | null {
    const pos = mapping.mapResult(this.pos, 1);
    return pos.deletedAfter ? null : new TableFields(pos.pos, this.table);
  }
}

/** Keep the first atom in place. Only the new tail needs an id from the
 * identity plugin. History must restore exactly the table it removed. */
export function changeTableStructure(editor: Editor, pos: number, attrs: Attrs, action: TableStructureAction): boolean {
  if (tableStructureRefusal(editor, pos, attrs, action)) return false;
  const { state, view } = editor;
  const tr = closeHistory(state.tr);
  const table = state.doc.nodeAt(pos)!;
  const after = pos + table.nodeSize;
  const update = (fields: Attrs) => {
    const next = table.type.create(fields);
    tr.step(new TableFields(pos, next));
  };
  if (action.kind === "split") {
    const tail = table.type.create(section(attrs, action.row, attrs.rows.length));
    update(section(attrs, 0, action.row));
    tr.insert(after, tail);
  } else {
    tr.delete(after, after + state.doc.nodeAt(after)!.nodeSize);
    update(joined(attrs, action.nextAttrs!));
  }
  tr.setSelection(NodeSelection.create(tr.doc, action.kind === "split" ? after : pos));
  view.dispatch(tr);
  if (editor.isDestroyed || editor.state.doc === state.doc) return false;
  view.dispatch(closeHistory(editor.state.tr));
  return true;
}
