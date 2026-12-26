import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

// EF-266: the sheet hyphenates justified text by itself, so names and abbreviations are told not to break.
// A word with a capital inside a sentence counts as a name, one with a second capital as an abbreviation. The first
// word of a sentence has a capital anyway, so it is left to the browser, which never breaks under five letters.
// Display only: the document does not change, and a soft hyphen the student typed still works.
type State = { readonly set: DecorationSet; readonly typed: number | null };

export const noHyphenKey = new PluginKey<State>("ductura-no-hyphen");

const NAME = /(?<![\p{L}\p{M}])(?=[\p{L}\p{M}]*\p{Lu})[\p{L}\p{M}]{5,}/gu;
const INNER_CAPITAL = /^.+\p{Lu}/u;
/** Nothing but opening marks since the start of the text or the end of a sentence. */
const SENTENCE_START = /(?:^|[.!?…]["'”’»«)\]]*\s)\s*["'„“‚‘»«([]*$/u;

/** The decorations of one top-level block that starts at `pos`. */
function scan(block: PmNode, pos: number): Decoration[] {
  const out: Decoration[] = [];
  const read = (node: PmNode, at: number) => {
    if (node.type.name !== "paragraph") return;
    // An inline atom is one position wide, so a stand-in of one character keeps the offsets.
    const text = node.textBetween(0, node.content.size, undefined, "\ufffc");
    for (const match of text.matchAll(NAME)) {
      if (!INNER_CAPITAL.test(match[0]) && SENTENCE_START.test(text.slice(0, match.index))) continue;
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

function follow(tr: Transaction, previous: DecorationSet): DecorationSet {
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
}

export function noHyphen() {
  return new Plugin<State>({
    key: noHyphenKey,
    state: {
      init: (_, state) => ({ set: scanAll(state.doc), typed: null }),
      apply(tr, previous) {
        if (!tr.docChanged) return previous;
        return { set: follow(tr, previous.set), typed: tr.selection.empty ? tr.selection.head : null };
      },
    },
    props: {
      // The word being typed is left alone, so that the browser's caret and composition are not disturbed. A click
      // or a selection never changes what is marked: that would redraw the word under a double click.
      decorations(state) {
        const value = noHyphenKey.getState(state);
        if (!value) return null;
        const { set, typed } = value;
        const here = typed === null ? [] : set.find(typed, typed);
        return here.length ? set.remove(here) : set;
      },
    },
  });
}
