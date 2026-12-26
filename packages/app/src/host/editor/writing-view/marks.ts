import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

// Never decorate joiners or non-joiners: they shape scripts and emoji.
const special = new Map([
  ["\t", "tab"], ["\u00ad", "soft-hyphen"], ["\u200b", "zero-width"],
  ["\u00a0", "fixed"], ["\u2007", "fixed"], ["\u202f", "fixed"],
]);

export const marksKey = new PluginKey<DecorationSet>("ductura-writing-marks");

// Display only. Never put characters or extra cursor stops in the document.
function scan(doc: PmNode, from = 0, to = doc.content.size) {
  const marks: Decoration[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.spec.code || node.isAtom) return false;
    if (!node.isTextblock) return;
    if (node.type.name === "paragraph" || node.type.name === "heading") {
      marks.push(Decoration.node(pos, pos + node.nodeSize, { "data-writing-end": "" }));
    }
    node.forEach((child, offset) => {
      if (!child.isText || !child.text) return;
      for (const match of child.text.matchAll(/[\t\u00ad\u200b\p{Zs}]/gu)) {
        const at = pos + 1 + offset + match.index;
        const kind = special.get(match[0]) ?? "space";
        marks.push(Decoration.inline(at, at + 1, { "data-writing-space": kind }));
      }
    });
    return false;
  });
  return marks;
}

export function writingMarks() {
  return new Plugin<DecorationSet>({
    key: marksKey,
    state: {
      init: (_, state) => DecorationSet.create(state.doc, scan(state.doc)),
      apply(tr, previous) {
        if (!tr.docChanged) return previous;
        const diff = tr.before.content.findDiffStart(tr.doc.content);
        if (diff === null) return previous;
        // A replacement may remap identical leading/trailing paragraphs too.
        // Carry the affected span forward through each step before combining
        // it with the content diff (also covers steps with no position map).
        let first = Infinity;
        let last = 0;
        for (const map of tr.mapping.maps) {
          if (first !== Infinity) {
            first = map.map(first, -1);
            last = map.map(last, 1);
          }
          map.forEach((_oldStart, _oldEnd, from, to) => {
            first = Math.min(first, from);
            last = Math.max(last, to);
          });
        }
        first = Math.min(first, diff);
        last = Math.max(last, first, tr.before.content.findDiffEnd(tr.doc.content)?.b ?? diff);
        // Rebuild just the touched top-level blocks. Splits, joins and paragraph
        // changes invalidate both ends even if the inserted text is empty.
        const start = tr.doc.resolve(first);
        const end = tr.doc.resolve(last);
        const from = start.depth ? start.before(1) : first;
        const to = end.depth ? end.after(1) : end.pos;
        if (from === 0 && to === tr.doc.content.size) return DecorationSet.create(tr.doc, scan(tr.doc));
        const mapped = previous.map(tr.mapping, tr.doc);
        const stale = mapped.find(from, to).filter((d) => d.from < to && d.to > from);
        return mapped.remove(stale).add(tr.doc, scan(tr.doc, from, to));
      },
    },
    props: { decorations: (state) => marksKey.getState(state) ?? null },
  });
}
