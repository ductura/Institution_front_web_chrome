"use client";

// ED-CIJELI (C-42): reads which sources of the open work have proofs and lets the plugin mark their citations.
import { useEffect, useMemo } from "react";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { documentSources } from "../../../../../../src/components/editor/sources/proofs/proof-sources.ts";
import { onProofRemoved, onProofSaved } from "../../../../../../src/components/editor/sources/proofs/proof-saved.ts";
import { liveDeps, type ProofsDeps } from "../../../../../../src/components/editor/sources/proofs/proofs-deps.ts";
import { afterTyping } from "../../../../../../src/components/editor/use-editor-read.ts";

import { proofMarksKey, proofMarksPlugin } from "./proof-marks-plugin";

export function ProofMarksHost({ assignmentId, deps }: { assignmentId: string; deps?: Pick<ProofsDeps, "list"> }) {
  const editor = useLocalEditor();
  const source = useMemo(() => deps ?? liveDeps(assignmentId), [deps, assignmentId]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(proofMarksPlugin());
    const asked = new Map<string, boolean>();
    let live = true;
    const publish = () => {
      if (!live || editor.isDestroyed) return;
      const proven = new Set([...asked].filter(([, has]) => has).map(([id]) => id));
      editor.view.dispatch(editor.state.tr.setMeta(proofMarksKey, proven));
    };
    const sync = () => {
      const ids = documentSources({ attrs: editor.state.doc.attrs as Record<string, unknown> }).map((s) => s.id)
        .filter((id) => !asked.has(id));
      for (const id of ids) {
        asked.set(id, false);
        void source.list(id).then((read) => {
          if (read.kind === "ok" && read.proofs.length > 0) { asked.set(id, true); publish(); }
          // A failed read is asked again at the next change (Codex review of 1724e833), not remembered as "none".
          else if (read.kind !== "ok") asked.delete(id);
        }, () => { asked.delete(id); });
      }
    };
    sync();
    // The sources live in the document's attributes: a letter typed leaves them as they were, so nothing is
    // asked then (Daniel 7. 12.: letters lagged). A failed read is asked again once typing pauses.
    let attrs = editor.state.doc.attrs;
    const reads = afterTyping(sync);
    const onUpdate = () => {
      if (editor.state.doc.attrs !== attrs) { attrs = editor.state.doc.attrs; reads.now(); } else reads.textChanged();
    };
    editor.on("update", onUpdate);
    // A proof saved while writing marks its source's citations at once.
    const stop = onProofSaved((id) => { if (asked.get(id) !== true) { asked.set(id, true); publish(); } });
    // A proof removed: the source loses its marks until it is read again, and keeps them only if a proof is left.
    const stopRemoved = onProofRemoved((id) => { asked.delete(id); publish(); sync(); });
    return () => {
      live = false;
      stop();
      stopRemoved();
      editor.off("update", onUpdate);
      reads.cancel();
      if (!editor.isDestroyed) editor.unregisterPlugin(proofMarksKey);
    };
  }, [editor, source]);

  return null;
}
