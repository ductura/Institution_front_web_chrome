"use client";

// ED-108: "Zalijepljeno. Što je ovo?" (prototype toolbar2.js `X.hooks.paste`). After a paste of a few
// words in one block the host asks what the text is: a literal quote (Croatian quotes, then @ for the
// source), a note to a source (saved over the existing per-source notes route and taken out of the
// work), something to set aside (the left panel's stash on this device) or text that stays. The offer
// lapses as soon as the text changes again, so no action lands on another place.
// ED-STUD-LIJEPLJENJE-PORUKA: every paste says that the record keeps it as a paste and that the teacher sees the same,
// under the offer or, where there is nothing to ask (a word or two, several paragraphs, a table), on its own. Nothing
// here writes to the record; the line only says what the record already does.
import { Button } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEffect, useState } from "react";

import { useEscLayer } from "@/components/editor/esc-layers";
import { useLocalEditor } from "@/components/editor/LocalDocument";
import { documentSources, type ProofSource } from "@/components/editor/sources/proofs/proof-sources";
import { createSourceNote } from "@/client/source-notebook";

import { announceDeviceChange } from "../left/use-left";
import { storageKey } from "../left/left-model";
import { afterPaste } from "../paste-offers/after-paste";
import { pasteWhatHr as t } from "./messages.hr";
import { MIN_PASTE_WORDS, pastedRange, pastedText, quotePasted, removePasted, stashText, wordCount, type PastedRange } from "./paste-what";
import styles from "./PasteWhat.module.css";

type Offer = { readonly range: PastedRange; readonly text: string; readonly doc: unknown };
type Note = keyof Pick<typeof t, "quoted" | "stashed" | "noted" | "notedKept" | "noSources" | "failed" | "stashFailed" | "stale" | "recorded">;
type Create = typeof createSourceNote;

/** The line about the record goes away by itself: it has nothing to press and lies over the foot of the sheet. */
export const RECORDED_MS = 8000;
const OK: ReadonlySet<Note> = new Set(["quoted", "stashed", "noted", "notedKept", "recorded"]);
const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
function storage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

export function PasteWhatHost({ documentId, workId }: { documentId: string; workId: string }) {
  const editor = useLocalEditor();
  return editor ? <PasteWhat editor={editor} documentId={documentId} workId={workId} /> : null;
}

export function PasteWhat({ editor, documentId, workId, create = createSourceNote }: {
  editor: Editor; documentId: string; workId: string; create?: Create;
}) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [sources, setSources] = useState<readonly ProofSource[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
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
    const dom = editor.view.dom;
    const onPaste = (event: ClipboardEvent) => {
      const pasted = event.clipboardData?.getData("text/plain") ?? "";
      if (!editor.isEditable || pasted.trim() === "") return;
      const { doc } = editor.state;
      const before = editor.state.selection.from;
      afterPaste(() => {
        if (!live || editor.isDestroyed) return;
        // A paste the editor refused changed nothing, so there is nothing to say.
        if (editor.state.doc === doc) return;
        const range = wordCount(pasted) < MIN_PASTE_WORDS ? null : pastedRange(editor.state, before);
        setSources(null);
        if (range === null) {
          setOffer(null);
          return setNote("recorded");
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

  /** The offer while the text is as it was after the paste, or null with the reason shown. */
  const current = (): Offer | null => {
    if (offer !== null && !editor.isDestroyed && editor.isEditable && editor.state.doc === offer.doc) return offer;
    setOffer(null);
    setNote("stale");
    return null;
  };
  const finish = (result: Note) => { setOffer(null); setSources(null); setNote(result); };

  const quote = () => {
    const o = current();
    if (o === null) return;
    editor.view.dispatch(quotePasted(editor.state, o.range));
    editor.commands.focus();
    finish("quoted");
  };
  const stash = () => {
    const o = current();
    if (o === null) return;
    if (stashText(storage(), workId, o.text, newId(), new Date().toISOString()) === null) return finish("stashFailed");
    announceDeviceChange(storageKey("stash", workId));
    editor.view.dispatch(removePasted(editor.state, o.range));
    editor.commands.focus();
    finish("stashed");
  };
  const askSource = () => {
    if (current() === null) return;
    const list = documentSources(editor.getJSON() as Parameters<typeof documentSources>[0]);
    if (list.length === 0) return finish("noSources");
    setSources(list);
  };
  const noteTo = async (sourceId: string) => {
    const o = current();
    if (o === null || busy) return;
    setBusy(true);
    const saved = await create(documentId, sourceId, { quote: o.text }).catch(() => null);
    setBusy(false);
    if (saved?.kind !== "ok") return setNote("failed");
    // The note is saved either way; the text leaves the work only if it is still the pasted one.
    if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== o.doc) return finish("notedKept");
    editor.view.dispatch(removePasted(editor.state, o.range));
    editor.commands.focus();
    finish("noted");
  };

  if (offer === null) {
    return note === null ? null : <p className={styles.note} role={OK.has(note) ? "status" : "alert"}>{t[note]}</p>;
  }
  if (sources !== null) {
    return (
      <div className={styles.menu} role="group" aria-label={t.whichSource} data-paste-what="sources">
        <b>{t.whichSource}</b>
        {sources.map((s) => (
          <button key={s.id} type="button" data-bare="" className={styles.item} disabled={busy} onClick={() => void noteTo(s.id)}><span>{s.label}</span></button>
        ))}
        {note === "failed" ? <p className={styles.note} role="alert">{t.failed}</p> : null}
        <span className={styles.row}>
          <Button tone="quiet" size="dense" onClick={() => setSources(null)}>{t.back}</Button>
        </span>
      </div>
    );
  }
  const item = (label: string, hint: string, onClick: () => void) => (
    <button type="button" data-bare="" className={styles.item} onClick={onClick}><span>{label}</span> <small>{hint}</small></button>
  );
  return (
    <div className={styles.menu} role="group" aria-label={t.title} data-paste-what="">
      <b>{t.title}</b>
      {item(t.quote, t.quoteHint, quote)}
      {item(t.note, t.noteHint, askSource)}
      {item(t.stash, t.stashHint, stash)}
      {item(t.keep, t.keepHint, () => setOffer(null))}
      <p className={styles.record}>{t.record}</p>
    </div>
  );
}
