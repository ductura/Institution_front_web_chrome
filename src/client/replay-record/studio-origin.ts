// Display annotation only. The imported mark is not parsed from HTML; a
// typed label, a paste and a generic programmatic edit do not suffice.
// The recorder keeps its real source. Only an explicit receipt lookup in
// the owner's editor can confirm a matching block on the server.
const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const stamp = /^Iz Studija · (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z) · (blk_[0-9a-f]{32})$/;

export function studioBlockLabel(node: unknown): { blockId: string; exportedAt: string } | null {
  if (!record(node) || node.type !== "paragraph" || !Array.isArray(node.content) || node.content.length !== 1) return null;
  const run: unknown = node.content[0];
  if (!record(run) || run.type !== "text" || typeof run.text !== "string"
    || !Array.isArray(run.marks) || run.marks.length !== 1 || run.marks[0]?.type !== "imported") return null;
  const match = stamp.exec(run.text);
  if (!match) return null;
  const exportedAt = match[1]!;
  const date = new Date(exportedAt);
  if (!Number.isFinite(date.valueOf()) || date.toISOString() !== exportedAt) return null;
  return { blockId: match[2]!, exportedAt };
}

export function isStudioInsertion(source: string, step: unknown): boolean {
  if ((source !== "unattributed" && source !== "import") || !record(step) || step.stepType !== "replace" || step.structure
    || typeof step.from !== "number" || step.from !== step.to || !record(step.slice)
    || !Array.isArray(step.slice.content)) return false;
  const blocks: unknown[] = step.slice.content;
  // capture-rewrite.ts places the empty preceding block's markup in
  // slot 0 for an insertion after a text block, then an open pair of ends.
  const open = step.slice.openStart === 1 && step.slice.openEnd === 1;
  if (!open && (step.slice.openStart || step.slice.openEnd)) return false;
  // A preceding empty text block may also be reproduced in a closed
  // slice when the imported content contains images.
  const empty = record(blocks[0]) && blocks[0].content === undefined
    && (blocks[0].type === "paragraph" || blocks[0].type === "heading" || blocks[0].type === "codeBlock");
  if (open && !empty) return false;
  const start = empty ? 1 : 0;
  return blocks.length >= start + 2 && studioBlockLabel(blocks[start]) !== null;
}
