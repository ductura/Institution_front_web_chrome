/**
 * ED-POB-38: the citations inside a footnote's formatted `content` (document v4). They are no nodes of the editor but
 * live in the footnote's attributes, so whatever counts, redirects or removes a source has to reach them here. Pure.
 */
import type { Node as PmNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { footnotePlainText, MAX_FOOTNOTE_TEXT_CODE_POINTS, type FootnoteContentNode } from "@/domain/document/schema";

type Citation = Extract<FootnoteContentNode, { type: "citation" }>;

const contentOf = (node: PmNode): readonly FootnoteContentNode[] =>
  node.type.name === "footnote" && Array.isArray(node.attrs.content) ? node.attrs.content as FootnoteContentNode[] : [];

/** Every citation inside this node, in order, when it is a footnote with formatted content. */
export const citationsInFootnote = (node: PmNode): Citation[] => contentOf(node).filter((c): c is Citation => c.type === "citation");

/** Those of `sourceId`. */
export const footnoteCitations = (node: PmNode, sourceId: string): Citation[] =>
  citationsInFootnote(node).filter((c) => c.sourceId === sourceId);

/**
 * Puts what `change` gives in the place of each citation of `sourceId` in the footnote at `pos`; its `text` follows.
 * Neighbouring runs without marks are joined, as the document asks. False when the note would be longer than allowed.
 */
export function changeFootnoteCitations(
  tr: Transaction, pos: number, node: PmNode, sourceId: string, change: (citation: Citation) => FootnoteContentNode,
): boolean {
  if (footnoteCitations(node, sourceId).length === 0) return true;
  const content: FootnoteContentNode[] = [];
  for (const old of contentOf(node)) {
    const next = old.type === "citation" && old.sourceId === sourceId ? change(old) : old;
    const last = content.at(-1);
    if (next.type === "text" && last?.type === "text" && next.marks.length === 0 && last.marks.length === 0) {
      content[content.length - 1] = { ...last, text: last.text + next.text };
    } else content.push(next);
  }
  const text = footnotePlainText(content);
  if ([...text].length > MAX_FOOTNOTE_TEXT_CODE_POINTS) return false;
  tr.setNodeMarkup(pos, null, { ...node.attrs, text, content });
  return true;
}
