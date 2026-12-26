// IDE-R4: citations one after another in the text, put in order or joined into one bracket with a click. The order is
// the student's choice: no faculty rule is claimed. Only the citations move; their page and "cit. prema" go with them.
import { closeHistory } from "@tiptap/pm/history";
import { Fragment, type Node as PmNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

import { asAppChange } from "@/components/editor/origin/origin-tracker";
import { compareInList } from "../../../../../../src/domain/citation/order";
import { citationLabelKey, citationLabels, type LabelStyle } from "./citation-labels";

export type RunOrder = "name" | "year";
type Member = { readonly node: PmNode; readonly at: number; readonly text: string; readonly year: number };
export type CitationRun = { readonly from: number; readonly to: number; readonly members: readonly Member[]; readonly apart: boolean };

/** The citations in brackets around the one at `pos` with nothing but spaces between them; null for one alone or another style. */
export function citationRun(state: EditorState, pos: number): CitationRun | null {
  const { doc } = state;
  if (doc.nodeAt(pos)?.type.name !== "citation") return null;
  const shown = citationLabelKey.get(state)?.spec.labelStyle?.() as LabelStyle | undefined;
  if (!shown || shown.footnote) return null;
  const $pos = doc.resolve(pos);
  const kids: { node: PmNode; at: number }[] = [];
  $pos.parent.forEach((node, offset) => kids.push({ node, at: $pos.start() + offset }));
  const mine = kids.findIndex((k) => k.at === pos);
  const joins = (node: PmNode | undefined) => node !== undefined && (node.type.name === "citation" || (node.isText && /^\s+$/u.test(node.text!)));
  let first = mine;
  let last = mine;
  while (joins(kids[first - 1]?.node)) first -= 1;
  while (joins(kids[last + 1]?.node)) last += 1;
  const cited = kids.slice(first, last + 1).filter((k) => k.node.type.name === "citation");
  if (cited.length < 2) return null;
  const labels = new Map(citationLabels(doc, shown.style, false).map((l) => [l.pos, l]));
  const sources: unknown[] = Array.isArray(doc.attrs.sources) ? doc.attrs.sources : [];
  const members = cited.map(({ node, at }) => {
    const label = labels.get(at);
    const source = sources.find((s) => (s as { id?: unknown } | null)?.id === node.attrs.sourceId) as { year?: unknown } | undefined;
    // A numbered style orders by appearance, and a source that cannot be shown has no name to order by.
    return label && !label.missing && /^(?:\(|; )/u.test(label.text)
      ? { node, at, text: label.text.replace(/^(?:\(|; )/u, "").replace(/\)$/u, ""), year: typeof source?.year === "number" ? source.year : Infinity } : null;
  });
  if (!members.every((m) => m !== null)) return null;
  const to = cited.at(-1)!.at + 1;
  return { from: cited[0]!.at, to, members, apart: to - cited[0]!.at > cited.length };
}

const sorted = (run: CitationRun, order: RunOrder) => [...run.members].sort((a, b) =>
  (order === "year" && a.year !== b.year ? a.year - b.year : 0) || compareInList(a.text, b.text));

/** Whether the run does not already stand in that order. */
export const outOfOrder = (run: CitationRun, order: RunOrder): boolean => sorted(run, order).some((m, i) => m !== run.members[i]);

/** Every click is its own step for undo, however fast the next one comes. The citations of the run in the given order, each in the place of another; the spaces between them stay. */
export function orderRun(state: EditorState, run: CitationRun, order: RunOrder): Transaction {
  const tr = state.tr;
  sorted(run, order).forEach((m, i) => { tr.replaceWith(run.members[i]!.at, run.members[i]!.at + 1, m.node); });
  return closeHistory(asAppChange(tr));
}

/** The run as one bracket: the spaces between its citations are taken out. */
export function joinRun(state: EditorState, run: CitationRun): Transaction {
  return closeHistory(asAppChange(state.tr.replaceWith(run.from, run.to, Fragment.fromArray(run.members.map((m) => m.node)))));
}
