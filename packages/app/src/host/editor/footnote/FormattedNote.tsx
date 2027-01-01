"use client";

// ED-POB-38: polje fusnote s kurzivom, podebljanim i poveznicom (ugovor v4 §3.3). Uređivač polja je
// editor-core/note-editor; ovdje su samo traka, adresa poveznice i nacrt koji preživi prekrajanje prozora.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@ductura/ui";
import type { Editor } from "@tiptap/core";

import { createNoteEditor, FieldText, noteRuns, writtenNote, type WrittenNote } from "@/editor";
import { footnotePlainText, type FootnoteContentNode } from "../../../../../editor-core/src/document/document/schema.ts";
import { applyLink } from "../link/link-commands";
import { footnoteHr as t } from "./messages.hr";
import styles from "./FootnoteHost.module.css";
import ogl from "../shell/ogl-dialog.module.css";

type Initial = readonly FootnoteContentNode[] | string;

const noteOf = (initial: Initial): WrittenNote => typeof initial === "string"
  ? { text: initial, content: null }
  : { text: footnotePlainText(initial), content: [...initial] };
const fieldOf = (initial: Initial) => new FieldText(noteOf(initial).text);

export function useFormattedNote(initial: Initial, onEdit: () => void) {
  const element = useRef<HTMLElement>(null);
  const draft = useRef(initial);
  const [field, setField] = useState(() => fieldOf(initial));
  const [note, setNote] = useState<WrittenNote | null>(() => noteOf(initial));
  const [editor, setEditor] = useState<Editor | null>(null);
  // What the toolbar shows; the window is drawn again only when it changes, not at every step of the caret.
  const [, setPressed] = useState("");
  const edited = useRef(onEdit);
  useEffect(() => { edited.current = onEdit; });
  const host = useCallback((box: HTMLDivElement | null) => {
    if (!box) return undefined;
    let last: unknown = null;
    const made: Editor = createNoteEditor({
      element: box, initial: draft.current, field, attributes: { "aria-multiline": "false" },
      onChange: () => {
        setPressed(["italic", "bold", "link"].filter((name) => made.isActive(name)).join(" "));
        const doc = made.state.doc;
        if (last === null) last = doc;
        if (doc === last) return;
        last = doc;
        draft.current = noteRuns(doc);
        setNote(writtenNote(doc));
        edited.current();
      },
    });
    last = made.state.doc;
    element.current = made.view.dom as HTMLElement;
    setEditor(made);
    return () => { element.current = null; setEditor(null); made.destroy(); };
  }, [field]);
  return {
    element, editor, note, host,
    whole: () => field.whole(),
    restart: (next: Initial) => { draft.current = next; setNote(noteOf(next)); setField(fieldOf(next)); },
  };
}

export function FormattedNoteField({ note: { editor, note, host } }: { note: ReturnType<typeof useFormattedNote> }) {
  const label = useId();
  const [address, setAddress] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const invalid = note === null;

  useEffect(() => {
    const field = editor?.view.dom;
    if (!field) return;
    field.setAttribute("aria-labelledby", label);
    if (invalid) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
  }, [editor, invalid, label]);

  const inLink = editor?.isActive("link") === true;
  const close = () => { setAddress(null); setRefused(false); };
  const add = () => {
    if (!editor || !address?.trim()) return;
    if (inLink && editor.state.selection.empty) editor.commands.extendMarkRange("link");
    const outcome = applyLink(editor, address, undefined, editor.state.selection.empty ? address : undefined);
    if (outcome === "done") close();
    else setRefused(true);
  };
  const toggle = (name: "italic" | "bold", text: string) => (
    <Button size="small" tone="secondary" aria-pressed={editor?.isActive(name) === true}
      // The press keeps the selection in the field.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => { editor?.chain().focus().toggleMark(name).run(); }}>{text}</Button>
  );

  return (
    <div className={ogl.field}>
      <span id={label}>{t.text}</span>
      <div role="toolbar" aria-label={t.formattingBar} className={styles.actions}>
        {toggle("italic", t.italic)}
        {toggle("bold", t.bold)}
        <Button size="small" tone="secondary" aria-pressed={inLink} aria-expanded={address !== null}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => (address === null ? setAddress(String(editor?.getAttributes("link")["href"] ?? "")) : close())}>{t.link}</Button>
      </div>
      {address !== null && <div className={styles.address}>
        <input aria-label={t.linkAddress} placeholder={t.linkAddress} type="url" autoFocus value={address} aria-invalid={refused || undefined}
          onChange={(event) => { setAddress(event.target.value); setRefused(false); }}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} />
        <Button size="small" disabled={!address.trim()} onClick={add}>{t.linkAdd}</Button>
        {inLink && <Button size="small" tone="ghost" onClick={() => {
          editor!.chain().focus().extendMarkRange("link").unsetMark("link").run();
          close();
        }}>{t.linkRemove}</Button>}
        {refused && <small className={ogl.error}>{t.linkInvalid}</small>}
      </div>}
      <div ref={host} className={styles.field} />
      {invalid && <small className={ogl.error}>{t.invalidText}</small>}
    </div>
  );
}
