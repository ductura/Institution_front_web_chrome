import type { TableCellAlign } from "./schema";

/** Document v5 §2.14–15. The horizontal and vertical axes inherit separately.
 * The editor's unvalidated attributes may only yield known CSS/Word values. */
export function tableAlignment(fields: { columnAligns?: unknown; verticalAlign?: unknown; cellAligns?: unknown }) {
  const cells = new Map<string, TableCellAlign>();
  if (Array.isArray(fields.cellAligns)) {
    for (const cell of fields.cellAligns as TableCellAlign[]) if (cell) cells.set(`${cell.row},${cell.column}`, cell);
  }
  return (row: number, column: number) => {
    const cell = cells.get(`${row},${column}`);
    const x: unknown = cell?.horizontal ?? (Array.isArray(fields.columnAligns) ? fields.columnAligns[column] : undefined);
    const y: unknown = cell?.vertical ?? fields.verticalAlign;
    const textAlign: "left" | "center" | "right" | undefined =
      x === "left" || x === "center" || x === "right" ? x : undefined;
    const verticalAlign: "top" | "middle" | "bottom" | undefined =
      y === "center" ? "middle" : y === "top" || y === "bottom" ? y : undefined;
    return { textAlign, verticalAlign };
  };
}
