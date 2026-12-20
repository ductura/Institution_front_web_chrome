import type { Node as PmNode } from "@tiptap/pm/model";

import { canonicalizeJcs } from "../../../../../editor-core/src/document/forensics/jcs.ts";
import { sha256WebCrypto } from "../../../../../editor-core/src/document/forensics/crypto.ts";
import type { SheetDocument } from "../../../../../../src/components/editor/evidence-session.ts";
import type { AcceptPlan, Suggestion } from "../../../../../../src/components/editor/suggestions/index.ts";
import type { AcceptedProposal } from "./suggestions-port";

/** The exact answer that may apply this one transaction to the locked, confirmed document. */
export async function expectedAcceptance(
  before: SheetDocument, after: SheetDocument, doc: PmNode, plan: AcceptPlan,
  suggestion: Pick<Suggestion, "id" | "anchor" | "replacement">,
): Promise<AcceptedProposal | null> {
  const from = doc.resolve(plan.from), to = doc.resolve(plan.to);
  if (!from.sameParent(to) || from.parent.attrs.nodeId !== suggestion.anchor.nodeId ||
      doc.textBetween(plan.from, plan.to) !== suggestion.anchor.quote || plan.insert !== suggestion.replacement ||
      before.schemaVersion !== after.schemaVersion) return null;
  const start = from.parent.textBetween(0, from.parentOffset).length;
  return {
    suggestionId: suggestion.id, state: "accepted",
    baseHash: await sha256WebCrypto(canonicalizeJcs(before)), text: canonicalizeJcs(after),
    change: {
      source: "teacher-suggestion", suggestionId: suggestion.id, nodeId: suggestion.anchor.nodeId,
      start, end: start + suggestion.anchor.quote.length,
      removed: suggestion.anchor.quote, inserted: suggestion.replacement,
    },
  };
}

/** The API checks the closed shape; this check binds every answered field to the planned edit. */
export function matchesAcceptance(answer: AcceptedProposal, expected: AcceptedProposal): boolean {
  return canonicalizeJcs(answer) === canonicalizeJcs(expected);
}
