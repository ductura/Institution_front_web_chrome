/**
 * Acceptance of a suggestion: the one place a suggestion changes text, and the
 * student's own change. The anchor is resolved against the paragraph the
 * editor holds; only a place found exactly (or moved with the full recorded context) is
 * used, and the text there must still be the quoted text. Any doubt gives no
 * change (`missing`): the suggestion stays in the list, never at a guessed place.
 */

import type { Node as PmNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

import { asAppChange } from "../origin/origin-tracker";
import { resolveTextAnchor } from "../../../../packages/editor-core/src/document/collaboration";
import { NODE_ID_ATTRIBUTE } from "@/editor";

import { SUGGESTION_SOURCE, type Suggestion } from "./suggestion";

/** Transaction meta of the accepted suggestion, read by the capture layer. */
export const SUGGESTION_ACCEPT_META = "ductura:suggestion-accept";
export type AcceptMeta = { readonly suggestionId: string; readonly source: typeof SUGGESTION_SOURCE };

export type AcceptPlan = { from: number; to: number; insert: string };

/** The editor position range of the anchored text, or null when it is not found reliably. */
export function planAcceptance(doc: PmNode, suggestion: Pick<Suggestion, "anchor" | "replacement">): AcceptPlan | null {
  let plan: AcceptPlan | null = null;
  let candidates = 0;
  doc.descendants((node, pos) => {
    if (node.attrs[NODE_ID_ATTRIBUTE] !== suggestion.anchor.nodeId) return !node.isTextblock;
    if (++candidates > 1 || !node.isTextblock) return false;
    // Text offsets are measured over text nodes only; an inline atom (citation, footnote) takes a
    // document position but no text, so each offset is mapped through the children, never added to pos + 1.
    const runs: { text: number; pos: number; length: number }[] = [];
    let text = "";
    node.forEach((child, offset) => {
      // A line break is one \n of the saved text, so the anchor's offsets and context count it.
      const own = child.isText ? child.text! : child.type.name === "hardBreak" ? "\n" : "";
      if (own) { runs.push({ text: text.length, pos: pos + 1 + offset, length: child.nodeSize }); text += own; }
    });
    const found = resolveTextAnchor(suggestion.anchor, suggestion.anchor.nodeId, text);
    if (found.status !== "exact" && found.status !== "moved") return false;
    if (text.slice(found.start, found.end) !== suggestion.anchor.quote) return false;
    // A best remaining match may belong to another sentence. As on the server,
    // a shifted quote must retain both recorded sides and more than punctuation.
    const { prefix, suffix } = suggestion.anchor;
    if (found.status === "moved" && (!text.slice(0, found.start).endsWith(prefix)
      || !text.startsWith(suffix, found.end) || !/[\p{L}\p{N}]/u.test(prefix + suffix))) return false;
    const first = runs.findLast((r) => r.text <= found.start);
    const last = runs.findLast((r) => r.text < found.end);
    if (!first || !last) return false;
    const from = first.pos + (found.start - first.text);
    const to = last.pos + (found.end - last.text);
    // A range that crosses a non-text node holds more than the quoted text: refuse it.
    if (to - from !== found.end - found.start) return false;
    // Replacing a range with a line break node in it would remove the break with the words: refuse it.
    // A \n inside a code block is text and goes through.
    let breaks = false;
    doc.nodesBetween(from, to, (child) => { breaks ||= child.type.name === "hardBreak"; });
    if (breaks) return false;
    plan = { from, to, insert: suggestion.replacement };
    return false;
  });
  return candidates === 1 ? plan : null;
}

/** The transaction that applies the plan, carrying the source of the change. */
export function acceptanceTransaction(state: EditorState, plan: AcceptPlan, suggestionId: string): Transaction {
  const meta: AcceptMeta = { suggestionId, source: SUGGESTION_SOURCE };
  // The server carries the style of the first removed character. insertText's
  // inherited marks can instead come from before a mark boundary. The replaced
  // text's paste/import origin does not describe the mentor's new text.
  const marks = state.doc.nodeAt(plan.from)?.marks.filter((mark) => mark.type.name !== "paste" && mark.type.name !== "imported");
  const tr = plan.insert.length === 0
    ? state.tr.delete(plan.from, plan.to)
    : state.tr.replaceWith(plan.from, plan.to, state.schema.text(plan.insert, marks));
  // The mentor's text, put in on the student's click: no kind of origin and no new kind on the wire (ORIG-VRSTA-WEB).
  return asAppChange(tr.setMeta(SUGGESTION_ACCEPT_META, meta));
}
