/** R-79: the citations of a table's cells are no nodes of the editor but attributes of the table, as those inside a footnote. */
import type { Node as PmNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { MAX_TABLE_CELL_CODE_POINTS, type TableCellCitation } from "@/domain/document/schema";

const citationsIn = (node: PmNode): readonly TableCellCitation[] =>
  node.type.name === "table" && Array.isArray(node.attrs.cellCitations) ? node.attrs.cellCitations as TableCellCitation[] : [];

/**
 * Puts what `change` gives in the place of each citation of `sourceId` in the table at `pos`: another citation, or words
 * at the end of the cell's text. The table keeps its size. False when a cell has no room left for the words.
 */
export function changeCellCitations(
  tr: Transaction, pos: number, node: PmNode, sourceId: string, change: (citation: TableCellCitation) => TableCellCitation | string,
): boolean {
  const own = citationsIn(node);
  if (!own.some((c) => c.sourceId === sourceId)) return true;
  const rows = (node.attrs.rows as string[][]).map((row) => [...row]);
  const left: TableCellCitation[] = [];
  for (const cited of own) {
    const next = cited.sourceId === sourceId ? change(cited) : cited;
    if (typeof next !== "string") { left.push(next); continue; }
    const text = [rows[cited.row]![cited.column]!, next].filter(Boolean).join(" ");
    if ([...text].length > MAX_TABLE_CELL_CODE_POINTS) return false;
    rows[cited.row]![cited.column] = text;
  }
  tr.setNodeMarkup(pos, null, { ...node.attrs, rows, cellCitations: left.length > 0 ? left : null });
  return true;
}
