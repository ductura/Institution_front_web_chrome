import { captionNumbers } from "./appendix-numbers";

/**
 * The number beside a block formula: its place among the block formulas of the work, or of its appendix. The editor, its cross
 * references and the teacher's views all count with this. Every block formula is numbered; an inline one never.
 * Ask once for every top level block, in order.
 */
export function equationNumbers(): (block: { type: string; level?: unknown; appendix?: unknown }) => string | undefined {
  const next = captionNumbers();
  return (block) => {
    const found = next(block);
    return block.type === "formula" ? `(${found!.value})` : undefined;
  };
}
