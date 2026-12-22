/**
 * What a change without any text did to the blocks of the document (decisions of 22 December 2026). The record's kind says only
 * "structure" for a new empty paragraph as it does for a paragraph's identifier, so the two verified documents around the
 * change are compared. When the comparison is not certain, the answer is "other" and the change is shown as before.
 */

type Json = { readonly [key: string]: unknown };
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const blocksOf = (document: unknown): readonly unknown[] | null => (isObject(document) && Array.isArray(document.content) ? document.content : null);

/** Whether two attributes, or two lists of marks, are the same as JSON: a missing value and an undefined one make no difference. */
function same(a: unknown, b: unknown, skip?: string): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => same(item, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) if (key !== skip && !same(a[key], b[key])) return false;
  return true;
}

const NONE: readonly unknown[] = [];
const FIELDS = new Set(["type", "attrs", "content", "marks", "text"]);
/**
 * The same node of the editor's JSON, which has these five fields and no other. They are read one by one, not as any object: a
 * long work compares its whole text for each new paragraph.
 */
function alike(a: unknown, b: unknown, skip?: string): boolean {
  if (!isObject(a) || !isObject(b) || a.type !== b.type || a.text !== b.text) return false;
  if (a.attrs !== b.attrs && !same(a.attrs ?? {}, b.attrs ?? {}, skip)) return false;
  if (a.marks !== b.marks && !same(a.marks ?? NONE, b.marks ?? NONE)) return false;
  const inA = a.content ?? NONE;
  const inB = b.content ?? NONE;
  if (!Array.isArray(inA) || !Array.isArray(inB) || inA.length !== inB.length) return false;
  for (let i = 0; i < inA.length; i++) if (!alike(inA[i], inB[i])) return false;
  for (const key in a) if (!FIELDS.has(key)) return false;
  return true;
}
/** The same block but for its own identifier; an identifier anywhere deeper in it is a difference as any other. */
const alikeBlock = (a: unknown, b: unknown): boolean => alike(a, b, "nodeId");
const idOf = (block: unknown): unknown => (isObject(block) && isObject(block.attrs) ? block.attrs.nodeId : undefined);
const emptyParagraph = (block: unknown): boolean =>
  isObject(block) && block.type === "paragraph" && (block.content === undefined || (Array.isArray(block.content) && block.content.length === 0));

export type BlockStep = "paragraph" | "identifier" | "same" | "other";

/** One new empty paragraph, only identifiers of blocks, nothing at all, or anything else. */
export function blockStep(before: unknown, after: unknown): BlockStep {
  const was = blocksOf(before);
  const now = blocksOf(after);
  if (was === null || now === null || !alike({ ...(before as Json), content: NONE }, { ...(after as Json), content: NONE })) return "other";
  if (now.length !== was.length && now.length !== was.length + 1) return "other";
  let start = 0;
  while (start < was.length && alikeBlock(was[start], now[start])) start++;
  if (now.length === was.length) {
    if (start < was.length) return "other";
    return was.some((block, i) => idOf(block) !== idOf(now[i])) ? "identifier" : "same";
  }
  // A new paragraph may hand its identifier on to the one beside it, so the identifiers of the others are not compared.
  if (!emptyParagraph(now[start])) return "other";
  for (let i = start; i < was.length; i++) if (!alikeBlock(was[i], now[i + 1])) return "other";
  return "paragraph";
}
