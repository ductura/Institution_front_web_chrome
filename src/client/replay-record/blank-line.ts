// A new line without a letter, as the record holds it. The editor opens one on a click between two blocks that take no
// text (block-gap.ts), so no key and no paste stands behind it and its source is `unattributed`. The steps alone say that
// nothing was written: this reads them and changes nothing in the record.
type Fields = Record<string, unknown>;
const record = (value: unknown): value is Fields => value !== null && typeof value === "object" && !Array.isArray(value);

/** The step, when it puts in blocks and takes nothing out: `open` in the middle of a text block, or closed between blocks. */
function insertion(step: Fields | undefined): { at: number; open: boolean; blocks: readonly Fields[] } | null {
  if (step === undefined || typeof step.from !== "number" || step.from !== step.to || !record(step.slice)) return null;
  const { content, openStart, openEnd } = step.slice;
  const open = openStart === 1 && openEnd === 1;
  if ((!open && (openStart || openEnd)) || !Array.isArray(content) || !content.every(record)) return null;
  return { at: step.from, open, blocks: content };
}
/** Whether these are blocks of these types, each with nothing in it. */
const empty = (blocks: readonly Fields[], ...types: readonly string[]): boolean =>
  blocks.length === types.length && blocks.every((block, i) => block.type === types[i] && block.content === undefined);
const removesFront = (step: Fields | undefined, at: number): boolean => step !== undefined && step.slice === undefined && step.from === at && step.to === at + 2;

/**
 * Whether the steps of one event put in one empty paragraph and nothing else. Only the forms `insertBlocks` in
 * capture-rewrite.ts writes where the steps alone prove it; anything else is not a blank line. A paragraph open at its end
 * takes the text behind the place, so behind a code block that was there before (a new line, or a joined paragraph that
 * Undo parts from it) the steps do not tell whether the line is empty.
 */
export function isBlankLine(steps: unknown): boolean {
  if (!Array.isArray(steps) || !steps.every(record)) return false;
  const own = steps.filter((step) => !(step.stepType === "attr" && step.attr === "nodeId"));
  if (!own.every((step) => step.stepType === "replace")) return false;
  const first = insertion(own[0]);
  if (first === null) return false;
  if (own.length === 1) return !first.open && empty(first.blocks, "paragraph");
  // In front of a code block: its text goes on in the last block, and the emptied front is removed.
  if (own.length === 2) return first.open && empty(first.blocks, "codeBlock", "paragraph", "codeBlock") && removesFront(own[1], first.at - 1);
  // Between two blocks without text: behind an empty code block that this same event puts in and removes.
  const second = insertion(own[1]);
  return own.length === 3 && !first.open && empty(first.blocks, "codeBlock") && second !== null && second.open && second.at === first.at + 1
    && empty(second.blocks, "codeBlock", "paragraph") && removesFront(own[2], first.at);
}
