"use client";

// ED-POB-11: "Spoji retke" after a passage from a PDF was pasted. Like the other offers after a paste it only listens,
// never changes the paste itself, and lapses as soon as the text changes again.
import { Button } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEffect, useState } from "react";

import { useEscLayer } from "@/components/editor/esc-layers";
import { useLocalEditor } from "@/components/editor/LocalDocument";

import { withPoint, type CommitFix } from "../fix-checkpoint/fix-checkpoint";
import { useCommitFix } from "../fix-checkpoint/use-commit-fix";
import { afterPaste } from "../paste-offers/after-paste";
import { trackUndoSteps, withPaste } from "../undo-name/undo-steps";
import { pasteLinesHr as t } from "./messages.hr";
import { brokenLines, joinLines, type Line } from "./paste-lines";
import styles from "./PasteLines.module.css";

type Offer = { readonly from: number; readonly to: number; readonly lines: readonly Line[]; readonly doc: unknown };

export function PasteLinesHost() {
  const editor = useLocalEditor();
  const commit = useCommitFix(editor);
  return editor ? <PasteLines editor={editor} commit={commit} /> : null;
}

export function PasteLines({ editor, commit }: { editor: Editor; commit?: CommitFix }) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [note, setNote] = useState<"joined" | "stale" | null>(null);
  const [busy, setBusy] = useState(false);
  // Why the point before the change could not be kept, or what to check after it.
  const [problem, setProblem] = useState<string | null>(null);
  // Esc leaves the text as pasted.
  useEscLayer(offer !== null, () => setOffer(null), { background: true });

  useEffect(() => {
    let live = true;
    trackUndoSteps(editor);
    const dom = editor.view.dom;
    const onPaste = (event: ClipboardEvent) => {
      setNote(null);
      setProblem(null);
      // A page or a Word document says itself where its paragraphs are; a PDF gives only text.
      if (!editor.isEditable || event.clipboardData?.getData("text/html")) return;
      const lines = brokenLines(event.clipboardData?.getData("text/plain") ?? "");
      if (lines === null) return;
      const { from } = editor.state.selection;
      afterPaste(() => {
        if (!live || editor.isDestroyed) return;
        const { doc, selection } = editor.state;
        if (joinLines(editor.state, from, selection.from, lines)) setOffer({ from, to: selection.from, lines, doc });
      });
    };
    const onUpdate = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (!transaction.docChanged) return;
      setOffer((o) => (o !== null && editor.state.doc !== o.doc ? null : o));
      // The answer floats over the sheet: the next change of the text takes it away.
      setNote(null);
      setProblem(null);
    };
    // Capture: the start of the selection is read before the editor applies the paste.
    dom.addEventListener("paste", onPaste, true);
    editor.on("update", onUpdate);
    return () => {
      live = false;
      dom.removeEventListener("paste", onPaste, true);
      editor.off("update", onUpdate);
    };
  }, [editor]);

  const join = () => {
    if (offer === null || busy) return;
    const tr = !editor.isDestroyed && editor.isEditable && editor.state.doc === offer.doc
      ? joinLines(editor.state, offer.from, offer.to, offer.lines) : null;
    if (tr === null) { setOffer(null); return setNote("stale"); }
    setBusy(true);
    setProblem(null);
    withPoint(commit, editor, withPaste(editor, tr, "lines"), (result) => {
      setBusy(false);
      // Nothing was joined: the offer stays, for another try.
      setProblem(result.message ?? null);
      if (!result.applied) return;
      setOffer(null);
      editor.commands.focus();
      setNote("joined");
    });
  };

  if (offer === null) {
    if (problem !== null) return <p className={styles.note} role="alert">{problem}</p>;
    return note === null ? null : <p className={styles.note} role={note === "joined" ? "status" : "alert"}>{t[note]}</p>;
  }
  return (
    <div className={styles.banner} role="status" data-paste-lines="">
      <span><b>{t.title}</b> <span className={styles.why}>{t.why}</span></span>
      <span className={styles.grow} />
      {problem !== null ? <span role="alert">{problem}</span> : null}
      <Button size="dense" disabled={busy} onClick={join}>{t.join}</Button>
      <Button tone="quiet" size="dense" onClick={() => setOffer(null)}>{t.keep}</Button>
    </div>
  );
}
