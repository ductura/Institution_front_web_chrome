"use client";

// ED-76: "Prepoznat izvor" on paste (prototype features.js `X.hooks.paste`). The host listens to the
// paste on the writable editor without changing it; a paste of eight words or more is compared with
// the quotes of the source notebook, read at that moment over the existing per-source route. A match
// offers "Dodaj navod": the citation of that source, with the note's page, right after the pasted
// text. The offer lapses as soon as the text changes again, so the citation never lands elsewhere.
import { Button } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";

import { useEscLayer } from "@/components/editor/esc-layers";
import { useLocalEditor } from "@/components/editor/LocalDocument";
import { documentSources } from "@/components/editor/sources/proofs/proof-sources";
import type { readSourceNotes } from "@/client/source-notebook";

import { withPoint, type CommitFix } from "../fix-checkpoint/fix-checkpoint";
import { useCommitFix } from "../fix-checkpoint/use-commit-fix";
import { loadNotebook } from "../source-notebook/notebook";
import { trackUndoSteps, withPaste } from "../undo-name/undo-steps";
import { pasteSourceHr as t } from "./messages.hr";
import { copyWorkField, markDucturaCopy, WORK_TEXT_FIELD } from "../../../../../editor-core/src/editor/paste-claim.ts";
import { citeAfterPaste, MIN_WORDS, recognizePaste, wordCount, type Recognised } from "./paste-source";
import styles from "./PasteSource.module.css";

type Offer = { readonly found: Recognised; readonly at: number; readonly doc: unknown };
type Read = typeof readSourceNotes;

export function PasteSourceHost({ documentId }: { documentId: string }) {
  const editor = useLocalEditor();
  const commit = useCommitFix(editor);
  return editor ? <PasteSource editor={editor} documentId={documentId} commit={commit} /> : null;
}

export function PasteSource({ editor, documentId, read, commit }: { editor: Editor; documentId: string; read?: Read; commit?: CommitFix }) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [note, setNote] = useState<"added" | "failed" | null>(null);
  const [busy, setBusy] = useState(false);
  // Why the point before the change could not be kept, or what to check after it.
  const [problem, setProblem] = useState<string | null>(null);
  const live = useRef(true);
  // Esc leaves the text as pasted.
  useEscLayer(offer !== null, () => setOffer(null), { background: true });

  // PASTE-IZVOR: a copy or cut from this work carries the work's id, so a later paste can name it.
  // These listeners are added after the editor's own, which has already filled the clipboard.
  useEffect(() => {
    const dom = editor.view.dom;
    const mark = (event: ClipboardEvent) => markDucturaCopy(event, documentId);
    // The caption, footnote and equation windows stand outside the sheet; their text is the same work's.
    const page = dom.ownerDocument;
    const markField = (event: ClipboardEvent) => {
      if (event.target instanceof Node && dom.contains(event.target)) return;
      copyWorkField(event);
      if (event.target instanceof Element && event.target.hasAttribute(WORK_TEXT_FIELD)) mark(event);
    };
    dom.addEventListener("copy", mark);
    dom.addEventListener("cut", mark);
    page.addEventListener("copy", markField);
    page.addEventListener("cut", markField);
    return () => {
      dom.removeEventListener("copy", mark);
      dom.removeEventListener("cut", mark);
      page.removeEventListener("copy", markField);
      page.removeEventListener("cut", markField);
    };
  }, [editor, documentId]);

  useEffect(() => {
    live.current = true;
    trackUndoSteps(editor);
    let controller: AbortController | null = null;
    const dom = editor.view.dom;
    const onPaste = (event: ClipboardEvent) => {
      const pasted = event.clipboardData?.getData("text/plain") ?? "";
      if (!editor.isEditable || wordCount(pasted) < MIN_WORDS) return;
      const sources = documentSources(editor.getJSON() as Parameters<typeof documentSources>[0]);
      if (sources.length === 0) return;
      controller?.abort();
      const own = (controller = new AbortController());
      // The editor applies the paste in this same event; its result is read after it.
      void Promise.resolve().then(async () => {
        const at = editor.state.selection.to;
        const doc = editor.state.doc;
        const notes = await loadNotebook(documentId, sources, own.signal, read).catch(() => null);
        if (own.signal.aborted || !live.current || notes?.kind !== "ready") return;
        const found = recognizePaste(notes.entries, pasted);
        // Something was typed while the notebook was read: the place after the paste is no longer sure.
        if (found === null || editor.isDestroyed || editor.state.doc !== doc) return;
        setNote(null);
        setProblem(null);
        setOffer({ found, at, doc });
      });
    };
    const onUpdate = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (!transaction.docChanged) return;
      setOffer((o) => (o !== null && editor.state.doc !== o.doc ? null : o));
      // The answer floats over the sheet: the next change of the text takes it away.
      setNote(null);
      setProblem(null);
    };
    dom.addEventListener("paste", onPaste);
    editor.on("update", onUpdate);
    return () => {
      live.current = false;
      controller?.abort();
      dom.removeEventListener("paste", onPaste);
      editor.off("update", onUpdate);
    };
  }, [editor, documentId, read]);

  const add = () => {
    if (offer === null || busy) return;
    const tr = !editor.isDestroyed && editor.isEditable && editor.state.doc === offer.doc
      ? citeAfterPaste(editor.state, offer.at, offer.found) : null;
    if (tr === null) { setOffer(null); return setNote("failed"); }
    setBusy(true);
    setProblem(null);
    withPoint(commit, editor, withPaste(editor, tr, "citation"), (result) => {
      if (!live.current) return;
      setBusy(false);
      // Nothing was added: the offer stays, for another try.
      setProblem(result.message ?? null);
      if (!result.applied) return;
      setOffer(null);
      editor.commands.focus();
      setNote("added");
    });
  };

  if (offer === null) {
    if (problem !== null) return <p className={styles.note} role="alert">{problem}</p>;
    return note === null ? null : (
      <p className={styles.note} role={note === "added" ? "status" : "alert"}>{t[note]}</p>
    );
  }
  return (
    <div className={styles.banner} role="status" data-paste-source="">
      <span><b>{t.found}</b> {t.source(offer.found.label, offer.found.page)}</span>
      <span className={styles.why}>{t.why}</span>
      <span className={styles.grow} />
      {problem !== null ? <span role="alert">{problem}</span> : null}
      <Button size="dense" disabled={busy} onClick={add}>{t.add}</Button>
      <Button tone="quiet" size="dense" onClick={() => setOffer(null)}>{t.close}</Button>
    </div>
  );
}
