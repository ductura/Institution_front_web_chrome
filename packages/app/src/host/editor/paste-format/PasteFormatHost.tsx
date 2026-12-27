"use client";

// ED-POB-11: after an ordinary paste that lost a part of its look, one line says so. Like the offers after a paste it
// only listens, never changes the paste, and goes with the next change of the text, with Esc or by itself.
import type { Editor } from "@tiptap/core";
import { useEffect, useState } from "react";

import { useEscLayer } from "@/components/editor/esc-layers";
import { useLocalEditor } from "@/components/editor/LocalDocument";

import { afterPaste } from "../paste-offers/after-paste";
import { RECORDED_MS } from "../paste-what/PasteWhatHost";
import { pasteFormatHr as t } from "./messages.hr";
import { keptFormat, losesFormat } from "./paste-format";
import styles from "./PasteFormat.module.css";

export function PasteFormatHost() {
  const editor = useLocalEditor();
  return editor ? <PasteFormat editor={editor} /> : null;
}

export function PasteFormat({ editor }: { editor: Editor }) {
  const [lost, setLost] = useState(false);
  useEscLayer(lost, () => setLost(false), { background: true });
  useEffect(() => {
    if (!lost) return undefined;
    const timer = setTimeout(() => setLost(false), RECORDED_MS);
    return () => clearTimeout(timer);
  }, [lost]);

  useEffect(() => {
    let live = true;
    // With Shift held the student asks for plain text; the editor reads the paste the same way.
    let shift = false;
    const dom = editor.view.dom;
    const onKey = (event: KeyboardEvent) => { shift = event.shiftKey && event.key !== "Insert"; };
    const onPaste = (event: ClipboardEvent) => {
      setLost(false);
      const html = event.clipboardData?.getData("text/html") ?? "";
      if (!editor.isEditable || shift || html === "") return;
      // A cell or a caption takes the words alone.
      const wordsOnly = event.target instanceof Element && event.target.closest("[data-atom]") !== null;
      const { doc, selection } = editor.state;
      afterPaste(() => {
        // A paste the editor refused changed nothing, so there is nothing to say.
        if (!live || editor.isDestroyed || editor.state.doc.eq(doc)) return;
        const after = keptFormat(editor.state.doc);
        const before = keptFormat(doc);
        const replaced = keptFormat(doc, selection.from, selection.to);
        if (losesFormat(html, (kind) => (wordsOnly ? 0 : (after.get(kind) ?? 0) - (before.get(kind) ?? 0) + (replaced.get(kind) ?? 0)))) setLost(true);
      });
    };
    const onUpdate = ({ transaction }: { transaction: { docChanged: boolean } }) => { if (transaction.docChanged) setLost(false); };
    dom.addEventListener("keydown", onKey, true);
    dom.addEventListener("keyup", onKey, true);
    // Capture: the work is read before the editor applies the paste.
    dom.addEventListener("paste", onPaste, true);
    editor.on("update", onUpdate);
    return () => {
      live = false;
      dom.removeEventListener("keydown", onKey, true);
      dom.removeEventListener("keyup", onKey, true);
      dom.removeEventListener("paste", onPaste, true);
      editor.off("update", onUpdate);
    };
  }, [editor]);

  return lost ? <p className={styles.note} role="status" data-paste-format="">{t.lost}</p> : null;
}
