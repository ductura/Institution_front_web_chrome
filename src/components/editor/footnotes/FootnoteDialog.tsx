"use client";

import { useState, type ReactNode } from "react";
import { Button, Dialog, TextArea } from "@ductura/ui";

import type { FieldSource } from "@/editor";

import { footnoteText } from "./footnote-text";
import { footnoteMessages as t } from "./messages.hr";
import { useNoteField } from "./use-note-field";
import { firstField } from "../ogl-modal/first-field";

/** `words`: the note as it reads when it holds formatted text or a citation. The field writes plain text only, so such a note is only read. */
type Footnote = { readonly number: number; readonly text: string; readonly words?: ReactNode };

type FootnoteDialogProps = {
  onClose: () => void;
} & (
  | { mode: "insert"; onSave: (text: string, from: FieldSource | null) => boolean }
  | { mode: "read"; note: Footnote }
  | { mode: "edit"; note: Footnote; onSave: (text: string, from: FieldSource | null) => boolean; onRemove: () => boolean }
);

/** Mount for each open note. Callbacks apply the edit to the active document. */
export function FootnoteDialog(props: FootnoteDialogProps) {
  const note = props.mode === "insert" ? null : props.note;
  const [editing, setEditing] = useState(props.mode === "insert");
  const [text, setText] = useState(note?.text ?? "");
  const [error, setError] = useState<string>();
  const field = useNoteField(text);
  const canWrite = props.mode !== "read";
  const locked = note?.words !== undefined;
  const showField = canWrite && editing && !locked;
  const prepared = showField ? footnoteText(text) : null;

  function finish(applied: boolean) {
    if (applied) props.onClose();
    else setError(t.unavailable);
  }

  return (
    <Dialog sheet initialFocus={firstField} open title={note ? `${t.title} ${note.number}` : t.title} error={error} onClose={props.onClose}
      actions={<>
        {showField && <Button tone="quiet" onClick={props.onClose}>{t.cancel}</Button>}
        {showField &&
          <Button disabled={prepared === null || (props.mode === "insert" && prepared === "")}
            onClick={() => {
              if (prepared === null) return;
              if (prepared !== "") finish(props.onSave(prepared, field.whole()));
              else if (props.mode === "edit") finish(props.onRemove());
            }}>
            {props.mode === "insert" ? t.insert : prepared === "" ? t.remove : t.save}
          </Button>}
        {props.mode === "edit" && !showField && <>
          <Button tone="quiet" onClick={() => finish(props.onRemove())}>{t.remove}</Button>
          {!locked && <Button onClick={() => { setText(props.note.text); field.restart(props.note.text); setError(undefined); setEditing(true); }}>{t.edit}</Button>}
        </>}
      </>}>
      {showField
        ? <TextArea autoFocus label={t.text} hint={t.hint} error={prepared === null ? t.invalidText : undefined} value={text} {...field.events}
            onChange={(event) => { setText(event.target.value); setError(undefined); }} />
        : <>
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{note?.words ?? (note?.text || t.empty)}</p>
            {locked && canWrite && <p>{t.formatted}</p>}
          </>}
    </Dialog>
  );
}
