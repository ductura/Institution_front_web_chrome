// LM-N4-WEB: "Traži izvor" takes the claim from the text: the selection, or without one the sentence at the caret.
// The claim only fills the search field. Nothing leaves the browser until the student searches or opens a link (D-232).
import type { EditorState } from "@tiptap/pm/state";

import { unitRange } from "../selection-bubble/selection-unit";

/** The same limits as the free-text source search (quick-source/lookup.ts SEARCH_MIN and SEARCH_MAX). */
export const CLAIM_MIN = 3;
export const CLAIM_MAX = 300;

export type Claim = { readonly from: number; readonly to: number; readonly query: string };

/** The text as a search query: no "[izvor]" or "[?]" places, no control characters, cut at a word within the limit. */
export function claimQuery(text: string): string {
  const clean = text
    .replace(/\[(?:\?|izvor)\]/giu, " ")
    .replace(/[\p{Cc}\p{Cf}\p{Cs}\uFFFC]/gu, " ")
    .replace(/\s+/gu, " ")
    .replace(/ (?=[.,;:!?…])/gu, "")
    .trim();
  if (clean.length <= CLAIM_MAX) return clean.length >= CLAIM_MIN ? clean : "";
  const head = clean.slice(0, CLAIM_MAX + 1);
  const space = head.lastIndexOf(" ");
  // One endless word is cut at the limit, never inside a surrogate pair.
  return (space >= CLAIM_MIN ? head.slice(0, space) : head.slice(0, CLAIM_MAX).replace(/[\uD800-\uDBFF]$/u, "")).trim();
}

/**
 * The claim and its place, or null when there is nothing to search for. A sentence found at the caret ends before
 * its closing punctuation, so a citation added to the claim stands inside the sentence.
 */
export function claimAt(state: EditorState): Claim | null {
  const { selection, doc } = state;
  let { from, to } = selection;
  if (selection.empty) {
    const sentence = unitRange(state, "sentence");
    if (sentence === null) return null;
    ({ from, to } = sentence);
    to -= /[\s.!?…:;]*$/u.exec(doc.textBetween(from, to, " ", "\uFFFC"))![0].length;
  }
  const query = claimQuery(doc.textBetween(from, to, " ", " "));
  return query === "" ? null : { from, to, query };
}
