"use client";

// ED-CIJELI (C-42): reads which sources of the open work have proofs and lets the plugin mark their citations.
import { useEffect, useMemo } from "react";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { documentSources } from "../../../../../../src/components/editor/sources/proofs/proof-sources.ts";
import { liveDeps, type ProofsDeps } from "../../../../../../src/components/editor/sources/proofs/proofs-deps.ts";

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
        }, () => undefined);
      }
    };
    sync();
    editor.on("update", sync);
    return () => {
      live = false;
      editor.off("update", sync);
      if (!editor.isDestroyed) editor.unregisterPlugin(proofMarksKey);
    };
  }, [editor, source]);

  return null;
}
