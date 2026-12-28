/**
 * The number beside a block formula: its place among the block formulas of the work. The editor, its cross
 * references and the teacher's views all count with this. Every block formula is numbered; an inline one never.
 * Ask once for every top level block, in order.
 */
export function equationNumbers(): (type: string | undefined) => string | undefined {
  let count = 0;
  return (type) => type === "formula" ? `(${++count})` : undefined;
}
