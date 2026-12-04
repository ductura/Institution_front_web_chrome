/**
 * ED-CIJELI (C-42, prototype "has-proof"): a citation of a source that has a proof from the source gets the class
 * `has-proof`, `data-has-proof` and a confirming title. Display only: the document is not written. The set of
 * sources with proofs is read by the host (`student.source-proofs.get`) and handed over with a transaction meta.
 */
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export const proofMarksKey = new PluginKey<ReadonlySet<string>>("proofMarks");
export const PROOF_TITLE = "Za ovaj izvor postoji potvrda iz izvora";

export function proofMarksPlugin(): Plugin<ReadonlySet<string>> {
  return new Plugin<ReadonlySet<string>>({
    key: proofMarksKey,
    state: {
      init: () => new Set<string>(),
      apply: (tr, value) => (tr.getMeta(proofMarksKey) as ReadonlySet<string> | undefined) ?? value,
    },
    props: {
      decorations(state) {
        const proven = proofMarksKey.getState(state);
        if (!proven || proven.size === 0) return DecorationSet.empty;
        const out: Decoration[] = [];
        state.doc.descendants((node, pos) => {
          if (node.type.name !== "citation") return true;
          const id = node.attrs.sourceId;
          if (typeof id === "string" && proven.has(id)) {
            out.push(Decoration.node(pos, pos + node.nodeSize, { class: "has-proof", "data-has-proof": "", title: PROOF_TITLE }));
          }
          return false;
        });
        return DecorationSet.create(state.doc, out);
      },
    },
  });
}
