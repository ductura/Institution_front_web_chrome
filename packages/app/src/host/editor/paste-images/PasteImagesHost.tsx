"use client";

// ED-POB-92: the pictures of a passage from Word. The paste itself leaves a mark in the place of each; a picture whose
// bytes the browser handed over then takes its mark's place by itself, and for the others an offer names the picture and
// opens the choice of a file. A picture that cannot be uploaded (no network) leaves its mark, so nothing is lost.
import { Button } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { useCallback, useEffect, useRef, useState } from "react";

import { createApi } from "@/client/api";
import { readAttachmentUsage } from "@/client/work-attachments";
import { useEscLayer } from "@/components/editor/esc-layers";
import { useLocalEditor } from "@/components/editor/LocalDocument";
import { ACCEPTED_TYPES, type Ready } from "@/components/editor/rich/table-image/attachment";
import { tableImageMessages } from "@/components/editor/rich/table-image/messages.hr";

import { missingPicture, type WordPictures } from "../../../../../editor-core/src/editor/word-paste";
import { heldPictures } from "../image/held-pictures";
import { ImageDialog, type SpaceSource } from "../image/ImageDialog";
import { supportsImages } from "../image/image-view";
import { sendWorkImage, uploadWorkImage } from "../image/upload-work-image";
import { afterPaste } from "../paste-offers/after-paste";
import { formulaOffered, openPastedFormula } from "./formula-offer";
import { pasteImagesHr as t } from "./messages.hr";
import { captionTitle, findMissing, follow, isPictureOnly, leftOut, newPicture, placePicture, type Missing } from "./paste-images";
import styles from "./PasteImages.module.css";

type Note = { readonly text: string; readonly alert: boolean } | null;
type Upload = (image: Blob, ready?: Ready) => ReturnType<typeof uploadWorkImage>;

export function PasteImagesHost({ assignmentId, schemaVersion }: { assignmentId: string; schemaVersion: number | undefined }) {
  const editor = useLocalEditor();
  return editor && supportsImages(editor.schema, schemaVersion)
    ? <PasteImages key={`${assignmentId}:${editor.instanceId}`} editor={editor} allowAlt={schemaVersion === 5 && !!editor.schema.nodes.image?.spec.attrs?.alt}
      upload={(image, ready) => ready ? sendWorkImage(createApi(), assignmentId, ready) : uploadWorkImage(createApi(), assignmentId, image)}
      space={{ read: () => readAttachmentUsage(createApi(), assignmentId), held: () => heldPictures(editor) }} /> : null;
}

export function PasteImages({ editor, upload, space, allowAlt = false }: { editor: Editor; upload: Upload; space?: SpaceSource; allowAlt?: boolean }) {
  // The marks are followed through every change, also while a picture is on its way; the state only shows them.
  const missing = useRef<readonly Missing[]>([]);
  const running = useRef(false);
  const own = useRef(false);
  const uploadRef = useRef(upload);
  const picker = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState<readonly Missing[]>([]);
  const [busy, setBusy] = useState(false);
  const [tableHint, setTableHint] = useState(false);
  /** Where a picture pasted on its own now stands, while it is offered to be written as a formula. */
  const [pasted, setPasted] = useState<number | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [picked, setPicked] = useState<{ readonly id: number; readonly file: File; readonly title: string } | null>(null);
  useEffect(() => { uploadRef.current = upload; }, [upload]);
  const show = useCallback((next: readonly Missing[]) => { missing.current = next; setShown(next); }, []);
  // Esc leaves the marks in the text.
  const close = () => { show([]); setNote(null); setTableHint(false); setPasted(null); };
  useEscLayer((tableHint || pasted !== null || shown.length > 0) && !busy && picked === null, close, { background: true });

  /** Uploads `file` and puts it in the place of its mark, with the student's title or, without one, the caption that stands under it then. The answer is what to say, or null when the student took the mark away meanwhile. */
  const add = useCallback(async (id: number, file: File, details: Missing["retry"] = {}): Promise<Note> => {
    const { title, ready, alt, uploaded } = details;
    const result = uploaded ? { ok: true as const, value: uploaded } : await uploadRef.current(file, ready);
    const now = editor.isDestroyed ? undefined : missing.current.find((m) => m.id === id);
    if (!now) return null;
    if (!result.ok) {
      // Only a failed connection is worth another try with the same file.
      show(missing.current.map((m) => (m.id === id ? { ...m, ...(result.reason === "send" ? { file, retry: details } : { file: null, retry: undefined }) } : m)));
      return { text: tableImageMessages.failed[result.reason], alert: true };
    }
    const tr = editor.isEditable ? placePicture(editor.state, now, { ...result.value, title, alt }) : null;
    if (tr) {
      own.current = true;
      try { editor.view.dispatch(tr); } finally { own.current = false; }
    }
    if (editor.isDestroyed) return null;
    if (!tr || editor.state.doc === tr.before) {
      // Keep the prepared fields and reuse the upload if a transaction filter refused the change.
      show(missing.current.map((m) => m.id === id ? { ...m, file, retry: { title, alt, uploaded: result.value } } : m));
      return { text: t.refused, alert: true };
    }
    show(missing.current.filter((m) => m.id !== id));
    return { text: t.placed, alert: false };
  }, [editor, show]);

  /** Every picture whose bytes are here, one after another; it stops at the first that could not be sent. */
  const addHanded = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setNote(null);
    let said: Note = null;
    for (let next = missing.current.find((m) => m.file); next?.file; next = missing.current.find((m) => m.file)) {
      const answer = await add(next.id, next.file, next.retry);
      if (answer) said = answer;
      if (missing.current.find((m) => m.id === next!.id)?.file) break;
    }
    running.current = false;
    if (editor.isDestroyed) return;
    setBusy(false);
    setNote(said);
  }, [add, editor]);

  useEffect(() => {
    let live = true;
    const dom = editor.view.dom;
    let clipboard: DataTransfer | null = null;
    // The next change of the text after pasting a lone picture is that picture going in (the image window blocks others).
    let awaiting = false;
    // On the document, before the image window takes the paste for itself.
    const onPictureFile = (event: ClipboardEvent) => {
      if (event.target instanceof Node && dom.contains(event.target)) awaiting = editor.isEditable && isPictureOnly(event.clipboardData);
    };
    const onPaste = (event: ClipboardEvent) => {
      clipboard = editor.isEditable ? event.clipboardData : null;
      afterPaste(() => { clipboard = null; });
    };
    // The editor reads the page once and tells what it took out, still before it applies the paste.
    const onPictures = (page: WordPictures) => {
      if (!clipboard) return;
      const pictures = leftOut(page, clipboard);
      const { from } = editor.state.selection;
      const previous = editor.state.doc;
      afterPaste(() => {
        if (!live || editor.isDestroyed) return;
        const { doc, selection } = editor.state;
        if (doc === previous || selection.to <= from) return;
        // A cell can hold a text marker, but cannot host an image node. Only explain a
        // marker actually inserted by this paste, never an old one elsewhere in the work.
        const marks = [...new Set(pictures.filter(p => p.inTable).map(p => missingPicture(p.label)))];
        if (marks.length) {
          let present = false;
          doc.nodesBetween(from, selection.to, node => {
            if (node.type.name !== "table" || present) return false;
            const rows = node.attrs.rows as readonly (readonly string[])[];
            present = rows.some(row => row.some(value => value.includes("[") && marks.some(mark => value.includes(mark))));
            return false;
          });
          setTableHint(present);
        }
        const found = findMissing(doc, from, selection.to, pictures);
        if (found.length === 0) return;
        show([...missing.current, ...found]);
        if (found.some((m) => m.file)) void addHanded();
      });
    };
    const onTransaction = ({ transaction, appendedTransactions = [] }: { transaction: Transaction; appendedTransactions?: Transaction[] }) => {
      const changes = [transaction, ...appendedTransactions].filter((tr) => tr.docChanged);
      if (changes.length === 0) return;
      const at = awaiting ? newPicture(changes[0]!.before, editor.state.doc) : null;
      awaiting = false;
      setPasted(at);
      // Like the other offers this one lapses when the text changes; the marks stay and can be selected and replaced.
      if (!own.current && !running.current) { show([]); setNote(null); setTableHint(false); return; }
      if (missing.current.length > 0) show(changes.reduce(follow, missing.current as Missing[]));
    };
    // Capture: the clipboard is known here before the editor reads the page.
    document.addEventListener("paste", onPictureFile, true);
    dom.addEventListener("paste", onPaste, true);
    editor.on("wordPictures", onPictures);
    editor.on("transaction", onTransaction);
    return () => {
      live = false;
      missing.current = [];
      document.removeEventListener("paste", onPictureFile, true);
      dom.removeEventListener("paste", onPaste, true);
      editor.off("wordPictures", onPictures);
      editor.off("transaction", onTransaction);
    };
  }, [editor, addHanded, show]);

  const insertPicked = async (title: string, ready?: Ready, alt?: string) => {
    if (!picked || running.current) return;
    setPicked(null);
    running.current = true;
    setBusy(true);
    setNote(null);
    const said = await add(picked.id, picked.file, { title, ready, alt });
    running.current = false;
    if (editor.isDestroyed) return;
    setBusy(false);
    setNote(said ?? { text: t.stale, alert: true });
    if (said && !said.alert) editor.commands.focus();
  };

  /** The formula takes the picture's place only once it is written; closing the window leaves the picture. */
  const writeFormula = () => {
    if (pasted !== null && editor.commands.setNodeSelection(pasted)) openPastedFormula();
    setPasted(null);
  };
  const formula = pasted !== null && formulaOffered() && (
    <div className={styles.banner} role="status">
      <span>{t.formulaOffer}</span>
      <span className={styles.actions}>
        <Button size="dense" onClick={writeFormula}>{t.writeFormula}</Button>
        <Button tone="quiet" size="dense" onClick={() => setPasted(null)}>{t.keepPicture}</Button>
      </span>
    </div>
  );

  if (busy) return <p className={styles.note} role="status">{t.uploading}</p>;
  const first = shown[0];
  const said = note && <p className={styles.note} role={note.alert ? "alert" : "status"}>{note.text}</p>;
  const hint = tableHint && <p className={styles.note} role="status">{t.tableHint}</p>;
  if (!first) return <>{hint}{said}{formula}</>;
  return (
    <>
      {hint}
      {said}
      <div className={styles.banner} role="status" data-paste-images="">
        <span><b>{shown.length === 1 ? t.one(first.name) : t.many(shown.length, first.name)}</b> {first.file ? null : <span className={styles.why}>{t.why}</span>}</span>
        <span className={styles.actions}>
          {first.file
            ? <Button size="dense" onClick={() => void addHanded()}>{t.retry}</Button>
            : <Button size="dense" onClick={() => picker.current?.click()}>{t.pick}</Button>}
          <Button tone="quiet" size="dense" onClick={close}>{t.later}</Button>
        </span>
        <input ref={picker} type="file" hidden tabIndex={-1} accept={ACCEPTED_TYPES.join(",")} aria-label={t.pickerLabel} data-paste-image-picker=""
          onChange={(e) => { const input = e.currentTarget; const file = input.files?.[0]; input.value = ""; if (file) setPicked({ id: first.id, file, title: captionTitle(first.caption) }); }} />
      </div>
      {picked ? <ImageDialog file={picked.file} allowAlt={allowAlt} initialTitle={picked.title} onClose={() => setPicked(null)} space={space} onInsert={(title, ready, alt) => void insertPicked(title, ready, alt)} /> : null}
    </>
  );
}
