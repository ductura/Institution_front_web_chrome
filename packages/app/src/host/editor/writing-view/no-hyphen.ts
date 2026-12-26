import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

// EF-266: the sheet hyphenates justified text by itself, so names and abbreviations are told not to break.
// A word with a capital letter counts as one; the browser never breaks a word shorter than five letters.
// Display only: the document does not change, and a soft hyphen the student typed still works.
export const noHyphenKey = new PluginKey<DecorationSet>("ductura-no-hyphen");

const NAME = /(?<![\p{L}\p{M}])(?=[\p{L}\p{M}]*\p{Lu})[\p{L}\p{M}]{5,}/gu;

/** The decorations of one top-level block that starts at `pos`. */
function scan(block: PmNode, pos: number): Decoration[] {
  const out: Decoration[] = [];
  const read = (node: PmNode, at: number) => {
    if (node.type.name !== "paragraph") return;
    // An inline atom is one position wide, so a stand-in of one character keeps the offsets.
    const text = node.textBetween(0, node.content.size, undefined, "\ufffc");
    for (const match of text.matchAll(NAME)) {
      const from = at + 1 + match.index;
      out.push(Decoration.inline(from, from + match[0].length, { "data-no-hyphen": "" }));
    }
  };
  read(block, pos);
  block.descendants((node, offset) => read(node, pos + 1 + offset));
  return out;
}

function scanAll(doc: PmNode): DecorationSet {
  const found: Decoration[] = [];
  doc.forEach((block, pos) => { found.push(...scan(block, pos)); });
  return DecorationSet.create(doc, found);
}

export function noHyphen() {
  return new Plugin<DecorationSet>({
    key: noHyphenKey,
    state: {
      init: (_, state) => scanAll(state.doc),
      apply(tr, previous) {
        if (!tr.docChanged) return previous;
        // Only blocks that are new objects were edited; the rest keep their mapped decorations.
        const before = new Set<PmNode>();
        tr.before.forEach((block) => before.add(block));
        const stale: Decoration[] = [];
        const added: Decoration[] = [];
        const mapped = previous.map(tr.mapping, tr.doc);
        tr.doc.forEach((block, pos) => {
          if (before.has(block)) return;
          stale.push(...mapped.find(pos, pos + block.nodeSize));
          added.push(...scan(block, pos));
        });
        return mapped.remove(stale).add(tr.doc, added);
      },
    },
    props: {
      // The word being typed is left alone, so that the browser's caret and composition are not disturbed.
      decorations(state) {
        const set = noHyphenKey.getState(state);
        if (!set || !state.selection.empty) return set ?? null;
        const { head } = state.selection;
        const here = set.find(head, head);
        return here.length ? set.remove(here) : set;
      },
    },
  });
}
