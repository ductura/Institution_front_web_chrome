// R-79: what a node of the editor cites by itself. A citation in the text is a node of its own; those of a table's cells
// live in the table's attributes, where a walk over the nodes would never meet them. Pure: works on a live node and on its JSON.
import { cellCitationsOf } from "../document/schema";

type NodeLike = { readonly type?: unknown; readonly attrs?: object | null };
/** The fields of a citation as the editor keeps them: an absent one is null. `row` and `column` only for a table's cell. */
export type CitedFields = Readonly<Record<string, unknown>>;
export type CellPlace = { readonly row: number; readonly column: number };

const NONE: readonly CitedFields[] = [];

/** The citations this node holds, not those of its children, in reading order. */
export function citedOn(node: NodeLike): readonly CitedFields[] {
  const name = typeof node.type === "string" ? node.type : (node.type as { readonly name?: unknown } | null | undefined)?.name;
  if (name === "citation") return [(node.attrs ?? {}) as CitedFields];
  return name === "table" && node.attrs ? cellCitationsOf(node.attrs) as readonly object[] as readonly CitedFields[] : NONE;
}

/** The sources this node names, one for each of its citations. */
export const sourceIdsOn = (node: NodeLike): string[] =>
  citedOn(node).flatMap(({ sourceId }) => typeof sourceId === "string" ? [sourceId] : []);

/** The cell a citation stands in; undefined for one in the text. */
export const cellOf = ({ row, column }: CitedFields): CellPlace | undefined =>
  typeof row === "number" && typeof column === "number" ? { row, column } : undefined;
