"use client";

// ED-POB-38: polje fusnote s kurzivom, podebljanim, poveznicom i navodom iz popisa izvora (ugovor v4 §3.3). Uređivač polja je
// editor-core/note-editor; ovdje su samo traka, adresa poveznice, izbor izvora i nacrt koji preživi prekrajanje prozora.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@ductura/ui";
import type { Editor } from "@tiptap/core";

import { createNoteEditor, FieldText, noteRuns, writtenNote, type WrittenNote } from "@/editor";
import { footnotePlainText, type FootnoteContentNode } from "../../../../../editor-core/src/document/document/schema.ts";
import { validCitationPage } from "@/components/editor/citations/citation-document";
import { citationLabel } from "@/lib/document/citation-label";
import { applyLink } from "../link/link-commands";
import { footnoteHr as t } from "./messages.hr";
import styles from "./FootnoteHost.module.css";
import ogl from "../shell/ogl-dialog.module.css";

type Initial = readonly FootnoteContentNode[] | string;

const noteOf = (initial: Initial): WrittenNote => typeof initial === "string"
  ? { text: initial, content: null }
  : { text: footnotePlainText(initial), content: [...initial] };
const fieldOf = (initial: Initial) => new FieldText(noteOf(initial).text);

const NO_SOURCES: readonly unknown[] = [];
const sourceOf = (value: unknown) => value as { id: string; title?: string };
// The field knows source ids as plain strings.
const labelOf = (citation: { sourceId: string; locator?: string }, sources: readonly unknown[]) =>
  citationLabel(citation as Parameters<typeof citationLabel>[0], sources);

export function useFormattedNote(initial: Initial, onEdit: () => void, sources: readonly unknown[] = NO_SOURCES) {
  const element = useRef<HTMLElement>(null);
  const draft = useRef(initial);
  const [field, setField] = useState(() => fieldOf(initial));
  const [note, setNote] = useState<WrittenNote | null>(() => noteOf(initial));
  const [editor, setEditor] = useState<Editor | null>(null);
  // What the toolbar shows; the window is drawn again only when it changes, not at every step of the caret.
  const [, setPressed] = useState("");
  const edited = useRef(onEdit);
  const listed = useRef(sources);
  useEffect(() => { edited.current = onEdit; listed.current = sources; });
  const host = useCallback((box: HTMLDivElement | null) => {
    if (!box) return undefined;
    let last: unknown = null;
    const made: Editor = createNoteEditor({
      element: box, initial: draft.current, field, attributes: { "aria-multiline": "false" },
      cite: (citation) => labelOf(citation, listed.current),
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
    // The cursor waits after the words, where a citation usually goes.
    made.commands.setTextSelection(made.state.doc.content.size - 1);
    element.current = made.view.dom as HTMLElement;
    setEditor(made);
    return () => { element.current = null; setEditor(null); made.destroy(); };
  }, [field]);
  return {
    element, editor, note, host, sources,
    whole: () => field.whole(),
    restart: (next: Initial) => { draft.current = next; setNote(noteOf(next)); setField(fieldOf(next)); },
  };
}

export function FormattedNoteField({ note: { editor, note, host, sources } }: { note: ReturnType<typeof useFormattedNote> }) {
  const label = useId();
  const [address, setAddress] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const [cited, setCited] = useState<{ sourceId: string; page: string } | null>(null);
  const invalid = note === null;
  const runs = editor ? noteRuns(editor.state.doc) : [];
  const citationAlone = invalid && runs.some((run) => run.type === "citation") && footnotePlainText(runs) === "";

  useEffect(() => {
    const field = editor?.view.dom;
    if (!field) return;
    field.setAttribute("aria-labelledby", label);
    if (invalid) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
  }, [editor, invalid, label]);

  const inLink = editor?.isActive("link") === true;
  const close = () => { setAddress(null); setRefused(false); };
  const cite = () => {
    if (!editor || !cited?.sourceId || !validCitationPage(cited.page)) return;
    // Beside the selected words, never in their place; with all selected, still inside the one paragraph.
    const { selection, doc } = editor.state;
    editor.chain().focus().insertContentAt(Math.min(selection.to, doc.content.size - 1), { type: "citation", attrs: { sourceId: cited.sourceId, locator: cited.page || null } }).run();
    setCited(null);
  };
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
      <span id={label}>{t.richText}</span>
      <div role="toolbar" aria-label={t.formattingBar} className={styles.actions}>
        {toggle("italic", t.italic)}
        {toggle("bold", t.bold)}
        <Button size="small" tone="secondary" aria-pressed={inLink} aria-expanded={address !== null}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => (address === null ? setAddress(String(editor?.getAttributes("link")["href"] ?? "")) : close())}>{t.link}</Button>
        {sources.length > 0 && <Button size="small" tone="secondary" aria-expanded={cited !== null}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setCited(cited === null ? { sourceId: "", page: "" } : null)}>{t.citation}</Button>}
      </div>
      {cited !== null && <div className={styles.address}>
        <select aria-label={t.source} autoFocus value={cited.sourceId} onChange={(event) => setCited({ ...cited, sourceId: event.target.value })}>
          <option value="">{t.chooseSource}</option>
          {sources.map(sourceOf).map((source) => <option key={source.id} value={source.id}>
            {[labelOf({ sourceId: source.id }, sources), source.title].filter(Boolean).join(" ")}
          </option>)}
        </select>
        <input aria-label={t.page} placeholder={t.page} value={cited.page} aria-invalid={!validCitationPage(cited.page) || undefined}
          onChange={(event) => setCited({ ...cited, page: event.target.value })}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); cite(); } }} />
        <Button size="small" disabled={!cited.sourceId || !validCitationPage(cited.page)} onClick={cite}>{t.citationAdd}</Button>
        {!validCitationPage(cited.page) && <small className={ogl.error}>{t.pageInvalid}</small>}
      </div>}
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
      {invalid && <small className={ogl.error}>{citationAlone ? t.citationAlone : t.invalidText}</small>}
    </div>
  );
}
