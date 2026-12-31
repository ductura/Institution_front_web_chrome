// R-111: the words in which a variant of a paragraph differs from the main one (the first of its group).
// A decoration only: it never enters the document, the export, the print or a submission.
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { wordDiff } from "../../shared/text-diff/word-diff";

export const VARIANT_DIFF_KEY = new PluginKey<DecorationSet>("ducturaVariantDiff");

/** The paragraph's text with one offset per document position: a formula, footnote or break takes its own size. */
function offsetText(node: PmNode): string {
  let text = "";
  node.forEach((child) => { text += child.isText ? child.text! : "\uFFFC".repeat(child.nodeSize); });
  return text;
}

type Paragraph = { pos: number; text: string };

export function variantDiffs(doc: PmNode, classes: { added: string; missing: string }): DecorationSet {
  const groups = new Map<string, Paragraph[]>();
  doc.forEach((node, pos) => {
    const group: unknown = node.attrs.variantGroup;
    if (typeof group !== "string") return;
    groups.set(group, [...(groups.get(group) ?? []), { pos, text: offsetText(node) }]);
  });
  const decorations: Decoration[] = [];
  for (const [main, ...variants] of groups.values()) {
    for (const variant of variants) {
      const at = { main: main!.pos + 1, variant: variant.pos + 1 };
      for (const part of wordDiff(main!.text, variant.text) ?? []) {
        const length = part.text.length;
        const side = part.kind === "removed" ? "main" : "variant";
        if (part.kind !== "same" && part.text.trim()) {
          decorations.push(Decoration.inline(at[side], at[side] + length, {
            class: side === "main" ? classes.missing : classes.added, "data-variant-diff": part.kind,
          }));
        }
        if (part.kind !== "added") at.main += length;
        if (part.kind !== "removed") at.variant += length;
      }
    }
  }
  return DecorationSet.create(doc, decorations);
}

export function variantDiffPlugin(classes: { added: string; missing: string }) {
  return new Plugin<DecorationSet>({
    key: VARIANT_DIFF_KEY,
    state: {
      init: (_, state) => variantDiffs(state.doc, classes),
      apply: (tr, previous) => (tr.docChanged ? variantDiffs(tr.doc, classes) : previous),
    },
    props: { decorations: (state) => VARIANT_DIFF_KEY.getState(state) },
  });
}
