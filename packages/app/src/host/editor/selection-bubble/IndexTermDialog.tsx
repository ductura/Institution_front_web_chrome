"use client";

// ED-POB-131: enter the selected words in the index: term, sub-term, "see" and "see also", one or every occurrence.
import type { Editor } from "@tiptap/core";
import { useState } from "react";

import { Button, Checkbox, Dialog, TextField } from "@ductura/ui";

import { indexTermAt, markIndexTerm, unmarkIndexTerm, type IndexRange } from "../../../../../editor-core/src/editor/index-terms";
import { MAX_INDEX_TERM_CODE_POINTS } from "../../../../../editor-core/src/document/document/schema";
import { selectionBubbleHr } from "./messages.hr";

const t = selectionBubbleHr.indexTerm;

export function IndexTermDialog({ editor, range, onClose }: { editor: Editor; range: IndexRange; onClose: () => void }) {
  const [words] = useState(() => editor.state.doc.textBetween(range.from, range.to, " ", " "));
  const [kept] = useState(() => indexTermAt(editor.state.doc, range));
  const [values, setValues] = useState({ term: kept?.term ?? words.trim(), sub: kept?.sub ?? "", see: kept?.see ?? "", seeAlso: kept?.seeAlso ?? "" });
  const [all, setAll] = useState(true);
  const [failed, setFailed] = useState(false);

  // The text may have changed under the open dialog (another tab, a restored version).
  const done = (tr: () => ReturnType<typeof markIndexTerm>) => {
    if (editor.isDestroyed || !editor.isEditable || editor.state.doc.textBetween(range.from, Math.min(range.to, editor.state.doc.content.size), " ", " ") !== words) return setFailed(true);
    const made = tr();
    if (!made) return setFailed(true);
    editor.view.dispatch(made);
    onClose();
  };
  const field = (name: keyof typeof values) => (
    <TextField label={t[name]} value={values[name]} maxLength={MAX_INDEX_TERM_CODE_POINTS}
      onChange={(event) => { setFailed(false); setValues({ ...values, [name]: event.target.value }); }} />
  );

  return (
    <Dialog open title={t.title} onClose={onClose} error={failed ? t.failed : undefined}
      actions={<>
        <Button tone="quiet" onClick={onClose}>{t.cancel}</Button>
        {kept && <Button tone="quiet" onClick={() => done(() => unmarkIndexTerm(editor.state, range, all))}>{t.remove}</Button>}
        <Button disabled={values.term.trim() === ""} onClick={() => done(() => markIndexTerm(editor.state, range, values, all))}>{t.add}</Button>
      </>}>
      {field("term")}
      {field("sub")}
      {field("see")}
      {field("seeAlso")}
      <Checkbox label={t.all} checked={all} onChange={(event) => setAll(event.target.checked)} />
    </Dialog>
  );
}
