import type { Node } from "@tiptap/pm/model";

import { searchDocument } from "../../../../../editor-core/src/editor/find-replace";

/** Shorter marked text is found by chance, longer is a passage and not an expression. */
const MIN = 3;
const MAX = 80;

/** The expression to look for after the suggestion `quote` -> `replacement` was accepted; null when there is nothing worth asking. */
export function expressionOf(quote: string, replacement: string): string | null {
  const text = quote.trim().replace(/^[.,;:!?]+|[.,;:!?]+$/gu, "").trim();
  // An expression kept inside its replacement would be found in the accepted place itself.
  return text.length < MIN || text.length > MAX || replacement.toLowerCase().includes(text.toLowerCase()) ? null : text;
}

export type SamePlace = Readonly<{ from: number; to: number; atom: boolean }>;

/** Every whole-word place of the expression in the work as it is now. A footnote or a table is selected whole, so it is one place however often it holds the expression. */
export function samePlaces(doc: Node, text: string): readonly SamePlace[] {
  const matches = searchDocument(doc, { text, matchCase: false, wholeWord: true })?.matches ?? [];
  return matches.filter((m, i) => m.field === undefined || matches[i - 1]?.from !== m.from).map(({ from, to, field }) => ({ from, to, atom: field !== undefined }));
}

/** The first place after `after`, from the start again past the last one. */
export const nextPlace = (places: readonly SamePlace[], after: number): SamePlace | null => places.find((p) => p.from >= after) ?? places[0] ?? null;
