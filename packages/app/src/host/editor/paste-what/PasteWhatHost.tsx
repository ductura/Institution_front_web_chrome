"use client";

// ED-108: "Zalijepljeno. Što je ovo?" (prototype toolbar2.js `X.hooks.paste`). After a paste of a few
// words in one block the host asks what the text is: a literal quote (Croatian quotes, then @ for the
// source), a note to a source (saved over the existing per-source notes route and taken out of the
// work), something to set aside (the left panel's stash on this device) or text that stays. The offer
// lapses as soon as the text changes again, so no action lands on another place.
// ED-STUD-LIJEPLJENJE-PORUKA: the offer says each time that the record keeps this as a paste and that the teacher sees
// the same. Where there is nothing to ask (a word or two, several paragraphs, a table) the line stands on its own, only
// at the first paste into the work on this device; an offer counts as the first, as the student has read the line there.
// Text copied or cut from this same work is neither asked about nor counted. Nothing here writes to the record, which
// keeps every one of these pastes as before.
import { Button } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { useEffect, useRef, useState } from "react";

import { useEscLayer } from "@/components/editor/esc-layers";
import { useLocalEditor } from "@/components/editor/LocalDocument";
import { documentSources, type ProofSource } from "@/components/editor/sources/proofs/proof-sources";
import { createSourceNote } from "@/client/source-notebook";

import { withPoint, type CommitFix } from "../fix-checkpoint/fix-checkpoint";
import { useCommitFix } from "../fix-checkpoint/use-commit-fix";
import { keepStashRange } from "../left/use-left";
import { pasteClaimOf } from "../../../../../editor-core/src/editor/paste-claim.ts";
import { readJson, storageKey, writeJson } from "../left/left-model";
import { afterPaste } from "../paste-offers/after-paste";
import { nameUndo, trackUndoSteps, withPaste } from "../undo-name/undo-steps";
import { pasteWhatHr as t } from "./messages.hr";
import { MIN_PASTE_WORDS, pastedRange, pastedText, quotePasted, removePasted, wordCount, type PastedRange } from "./paste-what";
import look from "@/components/editor/layout-prefs/PrikazMenu.module.css";
import styles from "./PasteWhat.module.css";

type Offer = { readonly range: PastedRange; readonly text: string; readonly doc: unknown };
type Note = keyof Pick<typeof t, "quoted" | "stashed" | "noted" | "notedKept" | "notedNoPoint" | "noSources" | "failed" | "stashFailed" | "stashFull" | "embedded" | "stale" | "recorded">;
type Create = typeof createSourceNote;

/** The line about the record goes away by itself: it has nothing to press and lies over the foot of the sheet. */
export const RECORDED_MS = 8000;
const OK: ReadonlySet<Note> = new Set(["quoted", "stashed", "noted", "notedKept", "notedNoPoint", "recorded"]);
function storage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

/** Whether a paste into this work has already said what the record keeps, on this device (forgotten with the panel's other keys at sign-out). */
const toldKey = (workId: string) => storageKey("paste-told", workId);

export function PasteWhatHost({ documentId, workId }: { documentId: string; workId: string }) {
  const editor = useLocalEditor();
  const commit = useCommitFix(editor);
  return editor ? <PasteWhat editor={editor} documentId={documentId} workId={workId} commit={commit} /> : null;
}

export function PasteWhat({ editor, documentId, workId, create = createSourceNote, commit }: {
  editor: Editor; documentId: string; workId: string; create?: Create; commit?: CommitFix;
}) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [sources, setSources] = useState<readonly ProofSource[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  // Why the point before the change could not be kept, or what to check after it.
  const [problem, setProblem] = useState<string | null>(null);
  // The offer whose text is already under Odloženo, so another try does not set it aside twice.
  const kept = useRef<Offer | null>(null);
  // The work told about in this visit, for a browser that keeps nothing.
  const told = useRef<string | null>(null);
  const generation = useRef(0);
  // Esc leaves the text as pasted; from the list of sources it goes one step back first.
  useEscLayer(offer !== null, () => setOffer(null), { background: true });
  useEscLayer(offer !== null && sources !== null, () => setSources(null), { background: true });
  useEscLayer(offer === null && note === "recorded", () => setNote(null), { background: true });
  useEffect(() => {
    if (note !== "recorded") return undefined;
    const timer = setTimeout(() => setNote(null), RECORDED_MS);
    return () => clearTimeout(timer);
  }, [note]);

  useEffect(() => {
    let live = true;
    setOffer(null);
    setSources(null);
    setBusy(false);
    setNote(null);
    setProblem(null);
    trackUndoSteps(editor);
    const dom = editor.view.dom;
    const onPaste = (event: ClipboardEvent) => {
      const pasted = event.clipboardData?.getData("text/plain") ?? "";
      if (!editor.isEditable || pasted.trim() === "") return;
      const claim = pasteClaimOf(event.clipboardData);
      // The student's own text moved within this work.
      if (claim?.kind === "ductura-document" && claim.refId === documentId) return;
      const { doc } = editor.state;
      const before = editor.state.selection.from;
      // Capture the paste transaction's selection. Before the deferred prompt another
      // change can move the caret or add text that was never part of the paste.
      let applied: EditorState | null = null;
      const capture = ({ transaction }: { transaction: Transaction }) => {
        if (transaction.before === doc && transaction.getMeta("paste") && transaction.docChanged) applied = editor.state;
      };
      editor.on("update", capture);
      afterPaste(() => {
        editor.off("update", capture);
        if (!live || editor.isDestroyed || !applied || editor.state.doc !== applied.doc) return;
        const range = wordCount(pasted) < MIN_PASTE_WORDS ? null : pastedRange(applied, before);
        setSources(null);
        setProblem(null);
        const first = told.current !== workId && !readJson(storage(), toldKey(workId), (raw) => raw === true, false);
        told.current = workId;
        if (first) writeJson(storage(), toldKey(workId), true);
        if (range === null) {
          setOffer(null);
          return setNote(first ? "recorded" : null);
        }
        setNote(null);
        setOffer({ range, text: pastedText(editor.state, range), doc: editor.state.doc });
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
      generation.current++;
      dom.removeEventListener("paste", onPaste, true);
      editor.off("update", onUpdate);
    };
  }, [editor, documentId, workId]);

  /** The offer while the text is as it was after the paste, or null with the reason shown. */
  const current = (): Offer | null => {
    if (offer !== null && !editor.isDestroyed && editor.isEditable && editor.state.doc === offer.doc) return offer;
    setOffer(null);
    setNote("stale");
    return null;
  };
  const finish = (result: Note) => { setOffer(null); setSources(null); setNote(result); };

  /** The change through the point before it; `failed` says what the student keeps when there is no point. */
  const change = (tr: Transaction, success: Note, failed?: (reason: string) => void) => {
    const started = generation.current;
    setBusy(true);
    setProblem(null);
    withPoint(commit, editor, tr, (result) => {
      if (generation.current !== started) return;
      setBusy(false);
      if (!result.applied) return failed ? failed(result.message ?? "") : setProblem(result.message ?? null);
      editor.commands.focus();
      finish(success);
      setProblem(result.message ?? null);
    });
  };

  const quote = () => {
    const o = current();
    if (o === null || busy) return;
    change(withPaste(editor, quotePasted(editor.state, o.range), "quotes"), "quoted");
  };
  // The text taken out is a step of its own: undone together with the paste, "Poništi" would change nothing in the text.
  const stash = () => {
    const o = current();
    if (o === null || busy) return;
    if (kept.current !== o) {
      const result = keepStashRange(editor, workId, o.range, o.text);
      if (result !== "kept") return finish(result === "full" ? "stashFull" : result === "embedded" ? "embedded" : "stashFailed");
      kept.current = o;
    }
    change(nameUndo(removePasted(editor.state, o.range), "stash"), "stashed", (reason) => setProblem(`${t.stashedKept} ${reason}`));
  };
  const askSource = () => {
    if (current() === null || busy) return;
    const list = documentSources(editor.getJSON() as Parameters<typeof documentSources>[0]);
    if (list.length === 0) return finish("noSources");
    setSources(list);
  };
  const noteTo = async (sourceId: string) => {
    const o = current();
    if (o === null || busy) return;
    const started = generation.current;
    setBusy(true);
    const saved = await create(documentId, sourceId, { quote: o.text }).catch(() => null);
    if (generation.current !== started) return;
    if (saved?.kind !== "ok") { setBusy(false); return setNote("failed"); }
    // The note is saved either way; the text leaves the work only if it is still the pasted one.
    if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== o.doc) { setBusy(false); return finish("notedKept"); }
    // The note is on the server: a missing point leaves the text in the work, and no second note is offered.
    change(nameUndo(removePasted(editor.state, o.range), "note"), "noted", () => finish("notedNoPoint"));
  };

  if (offer === null) {
    if (problem !== null) return <p className={styles.note} role="alert">{problem}</p>;
    return note === null ? null : <p className={styles.note} role={OK.has(note) ? "status" : "alert"}>{t[note]}</p>;
  }
  if (sources !== null) {
    return (
      <div className={styles.menu} role="group" aria-label={t.whichSource} data-paste-what="sources">
        <b className={look.head}>{t.whichSource}</b>
        {sources.map((s) => (
          <button key={s.id} type="button" data-bare="" className={look.item} disabled={busy} onClick={() => void noteTo(s.id)}><span className={styles.label}>{s.label}</span></button>
        ))}
        {note === "failed" ? <p className={styles.note} role="alert">{t.failed}</p> : null}
        <span className={styles.row}>
          <Button tone="quiet" size="dense" onClick={() => setSources(null)}>{t.back}</Button>
        </span>
      </div>
    );
  }
  const item = (label: string, hint: string, onClick: () => void) => (
    <button type="button" data-bare="" className={look.item} disabled={busy} onClick={onClick}><span className={styles.label}>{label}</span> <small className={styles.hint}>{hint}</small></button>
  );
  return (
    <div className={styles.menu} role="group" aria-label={t.title} data-paste-what="">
      <b className={look.head}>{t.title}</b>
      {item(t.quote, t.quoteHint, quote)}
      {item(t.note, t.noteHint, askSource)}
      {item(t.stash, t.stashHint, stash)}
      {item(t.keep, t.keepHint, () => setOffer(null))}
      {problem !== null ? <p className={styles.note} role="alert">{problem}</p> : null}
      <p className={styles.record}>{t.record}</p>
    </div>
  );
}
