// A new line without a letter, as the record holds it. The editor opens one on a click between two blocks that take no
// text (block-gap.ts), so no key and no paste stands behind it and its source is `unattributed`. The steps alone say that
// nothing was written: this reads them and changes nothing in the record.
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const LINES: readonly unknown[] = ["paragraph", "codeBlock"];

/** The blocks an insertion puts in, when each is a line of text with nothing in it; else null. */
function blankBlocks(step: Record<string, unknown>): readonly Record<string, unknown>[] | null {
  const { slice } = step;
  if (step.from !== step.to || typeof step.from !== "number" || !record(slice) || !Array.isArray(slice.content)) return null;
  const blocks: unknown[] = slice.content;
  if (!blocks.every((block): block is Record<string, unknown> => record(block) && LINES.includes(block.type) && block.content === undefined)) return null;
  const open = slice.openStart === 1 && slice.openEnd === 1;
  // A paragraph divided in two is not a new line: the text behind the caret moved. The empty code block in front is how
  // the format writes a paragraph where no text block stands before it (`insertBlocks` in capture-rewrite.ts).
  return open ? (blocks[0]?.type === "codeBlock" ? blocks : null) : slice.openStart || slice.openEnd ? null : blocks;
}

/**
 * Whether the steps of one event put in an empty paragraph and nothing else. A removal counts as nothing only when it takes
 * the empty block the same event had just left in front; anything not known is not a blank line.
 */
export function isBlankLine(steps: unknown): boolean {
  if (!Array.isArray(steps)) return false;
  let paragraphs = 0;
  let front: number | null = null;
  for (const step of steps as unknown[]) {
    if (!record(step)) return false;
    if (step.stepType === "attr" && step.attr === "nodeId") continue;
    if (step.stepType !== "replace") return false;
    if (step.slice === undefined) {
      if (front === null || step.from !== front || step.to !== front + 2) return false;
      front = null;
      continue;
    }
    const blocks = blankBlocks(step);
    if (blocks === null) return false;
    paragraphs += blocks.filter((block) => block.type === "paragraph").length;
    front = record(step.slice) && step.slice.openStart === 1 ? (step.from as number) - 1 : null;
  }
  return paragraphs > 0;
}
