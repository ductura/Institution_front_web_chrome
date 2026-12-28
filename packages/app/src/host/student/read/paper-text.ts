// The text a small sheet of paper shows: the headings and paragraphs of a saved work (its canonical document) or of a
// skica (the editor's own JSON). A preview only: tables, pictures and notes are left out, and nothing is added.

export type PaperBlock = { readonly kind: "h" | "p"; readonly text: string };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const TEXT = new Set(["heading", "paragraph", "bulletItem", "orderedItem", "quote"]);
const childrenOf = (node: Record<string, unknown>): readonly unknown[] =>
  [node.nodes, node.children, node.content].find((list): list is unknown[] => Array.isArray(list)) ?? [];

function collect(node: unknown, out: PaperBlock[]): void {
  if (!isRecord(node)) return;
  if (typeof node.type === "string" && TEXT.has(node.type) && childrenOf(node).every((child) => !isRecord(child) || !TEXT.has(String(child.type)))) {
    const text = childrenOf(node).map((child) => (isRecord(child) && typeof child.text === "string" ? child.text : "")).join("").trim();
    if (text !== "") out.push({ kind: node.type === "heading" ? "h" : "p", text });
    return;
  }
  if (node.type === "table") return;
  for (const child of childrenOf(node)) collect(child, out);
}

/** The blocks with text, in order; none when it is not a document. */
export function paperBlocks(document: string | null): PaperBlock[] {
  const out: PaperBlock[] = [];
  try { collect(JSON.parse(document ?? "null"), out); } catch { return []; }
  return out;
}

export const wordsOf = (blocks: readonly PaperBlock[]): number =>
  blocks.reduce((sum, block) => sum + block.text.split(/\s+/u).filter(Boolean).length, 0);

/** A sheet shows about this many characters; more is never drawn. */
const SHEET = 1100;

/** The beginning of the work, or its end: the place where the writing stopped. */
export function excerpt(blocks: readonly PaperBlock[], from: "start" | "end"): PaperBlock[] {
  const out: PaperBlock[] = [];
  let left = SHEET;
  for (const block of from === "start" ? blocks : [...blocks].reverse()) {
    if (left <= 0) break;
    const text = block.text.length <= left ? block.text : from === "start" ? block.text.slice(0, left) : block.text.slice(-left);
    left -= text.length;
    if (from === "start") out.push({ ...block, text });
    else out.unshift({ ...block, text });
  }
  return out;
}
