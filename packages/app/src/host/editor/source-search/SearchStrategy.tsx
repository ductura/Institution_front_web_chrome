"use client";

import { useState, type SyntheticEvent } from "react";
import { Button, Dialog, TextField } from "@ductura/ui";
import { closeHistory } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";
import { useLocalDocumentId, useLocalEditorIfAny, useLocalSignedOutIfAny } from "@/components/editor/LocalDocument";
import { insertWorkPartBlocks } from "@/components/editor/parts/work-parts-document";
import { storableText } from "@/editor/storable-text";
import { searchStrategyHr as t } from "./search-strategy.hr";
import styles from "./SourceSearch.module.css";

const empty = { databases: "", terms: "", date: "", criteria: "" };
// React hands a dialog's `cancel` to the elements around it too; its types name it only on <dialog>.
const keepCancel = { onCancel: (event: SyntheticEvent) => event.stopPropagation() };

export function SearchStrategy({ documentId }: { documentId: string }) {
  const editor = useLocalEditorIfAny();
  const signedOut = useLocalSignedOutIfAny();
  const current = useLocalDocumentId();
  const [draft, setDraft] = useState(empty);
  const [message, setMessage] = useState<string>();
  const [open, setOpen] = useState(false);
  if (!editor || signedOut || (current && current !== documentId)) return null;

  function update(key: keyof typeof empty, value: string) {
    setDraft((old) => ({ ...old, [key]: storableText(value) }));
    setMessage(undefined);
  }

  function insert() {
    if (!editor || editor.isDestroyed || !editor.isEditable) return setMessage(t.failed);
    const { selection, schema, tr } = editor.state;
    const { $to } = selection;
    const paragraph = schema.nodes.paragraph;
    if (!paragraph || !(selection instanceof TextSelection) || $to.depth !== 1 || $to.parent.type !== paragraph) {
      return setMessage(t.position);
    }
    const pos = $to.after();
    const [year, month, day] = draft.date.split("-");
    const text = t.record(draft.databases.trim(), draft.terms.trim(), `${day}.${month}.${year}.`, draft.criteria.trim());
    // Split at the paragraph boundary for the evidence recorder. Never replace the selection.
    if (!insertWorkPartBlocks(closeHistory(tr), pos, [paragraph.create(null, schema.text(text))])) {
      return setMessage(t.failed);
    }
    // The split maps an endpoint at the last character to the end of the new
    // paragraph. Both original endpoints still exist, including a backwards range.
    tr.setSelection(TextSelection.create(tr.doc, selection.anchor, selection.head));
    if (editor.state.storedMarks) tr.setStoredMarks(editor.state.storedMarks);
    const before = editor.state.doc;
    editor.view.dispatch(tr);
    if (editor.state.doc === before || editor.state.doc.nodeAt(pos)?.textContent !== text) return setMessage(t.failed);
    setDraft(empty);
    setMessage(t.done);
    setOpen(false);
  }

  // One row in the panel; the form has a window of its own, and closing it keeps what was typed.
  return <>
    <Button tone="quiet" aria-haspopup="dialog" onClick={() => { setMessage(undefined); setOpen(true); }}>{t.title}</Button>
    {message === t.done && <p role="status">{message}</p>}
    {/* The panel's drawer on a narrow screen would take the window's Escape as its own and close with it. */}
    <div style={{ display: "contents" }} {...keepCancel}>
      <Dialog open={open} sheet title={t.title} onClose={() => setOpen(false)}
        error={message === t.done ? undefined : message}
        actions={<Button type="button" disabled={editor.isDestroyed || !editor.isEditable || Object.values(draft).some((value) => !value.trim())}
          onClick={insert}>{t.insert}</Button>}>
        {open && <div className={styles.content}>
          <p>{t.hint}</p>
          {(["databases", "terms", "criteria"] as const).map((key) => <TextField key={key} label={t[key]}
            required maxLength={500} value={draft[key]} onChange={(e) => update(key, e.currentTarget.value)} />)}
          <label className={styles.file}>{t.date}
            <input type="date" required value={draft.date} onChange={(e) => update("date", e.currentTarget.value)} />
          </label>
        </div>}
      </Dialog>
    </div>
  </>;
}
