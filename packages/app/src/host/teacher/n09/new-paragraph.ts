/**
 * Which changes without any text added a new, empty paragraph (decision of 22 December 2026). The record's kind says only
 * "structure" for it, as it does for a paragraph's identifier, so the two verified documents around the change are compared.
 * When the comparison is not certain, the change keeps the name of its kind.
 */
import type { ChangeGroup } from "./panel-model";

type Json = { readonly [key: string]: unknown };
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const blocksOf = (document: unknown): readonly unknown[] | null => (isObject(document) && Array.isArray(document.content) ? document.content : null);

/** A block as text to compare, its identifiers left out: a new paragraph may hand its identifier on to the one beside it. */
const plain = (value: unknown): string => JSON.stringify(value, (key, inner: unknown) => (key === "nodeId" ? undefined : inner)) ?? "";
const emptyParagraph = (block: unknown): boolean =>
  isObject(block) && block.type === "paragraph" && (block.content === undefined || (Array.isArray(block.content) && block.content.length === 0));

export type BlockStep = "paragraph" | "identifier" | "other";

/** What a change without text did to the blocks: one new empty paragraph, only identifiers, or anything else. */
export function blockStep(before: unknown, after: unknown): BlockStep {
  const was = blocksOf(before);
  const now = blocksOf(after);
  if (was === null || now === null || plain({ ...(before as Json), content: [] }) !== plain({ ...(after as Json), content: [] })) return "other";
  if (now.length !== was.length && now.length !== was.length + 1) return "other";
  let start = 0;
  while (start < was.length && plain(was[start]) === plain(now[start])) start++;
  if (now.length === was.length) return start === was.length ? "identifier" : "other";
  if (!emptyParagraph(now[start])) return "other";
  for (let i = start; i < was.length; i++) if (plain(was[i]) !== plain(now[i + 1])) return "other";
  return "paragraph";
}

type Documents = { documentAt: (index: number) => unknown; documentBefore: (index: number) => unknown };
type Change = { index: number; kind: string };

/**
 * Reads whether a group of the list is a new paragraph: at least one of its changes added an empty one and the others only set
 * identifiers. Each group is read once, when it is asked for, so drawing the list never compares the whole record.
 */
export function newParagraphReader(changes: readonly Change[], documents: Documents): (group: Pick<ChangeGroup, "first" | "last" | "kind" | "annotation">) => boolean {
  const known = new Map<number, boolean>();
  const read = (group: Pick<ChangeGroup, "first" | "last">): boolean => {
    let added = false;
    for (let index = group.first; index <= group.last; index++) {
      const kind = changes[index - 1]?.kind;
      // A mark set on or taken off the text is real formatting, whatever else stands beside it.
      if (kind === undefined || kind === "format") return false;
      const step = blockStep(documents.documentBefore(index), documents.documentAt(index));
      if (step === "other") return false;
      if (step === "paragraph") added = true;
    }
    return added;
  };
  return (group) => {
    if (group.kind !== "format" || group.annotation !== undefined) return false;
    const found = known.get(group.first);
    if (found !== undefined) return found;
    const answer = read(group);
    known.set(group.first, answer);
    return answer;
  };
}
