"use client";

import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { OglButton, OglField, OglFoot, OglModal, oglStyles } from "@/components/editor/ogl-modal/OglModal";
import { useLocalEditorIfAny, useLocalSignedOutIfAny } from "@/components/editor/LocalDocument";
import { WorkRow } from "../work/review/WorkRow";
import { modelDeclarationHr as t } from "./model-declaration.messages.hr";

// TEH-19: one plain paragraph through the normal journal. The fields may include
// pasted text, so do not label the transaction as typed or application text.
function appendParagraph(editor: Editor, text: string): boolean {
  if (editor.isDestroyed || !editor.isEditable) return false;
  const { doc, tr, schema } = editor.state;
  const paragraph = schema.nodes.paragraph;
  if (!paragraph || !doc.canReplaceWith(doc.childCount, doc.childCount, paragraph)) return false;
  closeHistory(tr).insert(doc.content.size, paragraph.create(null, schema.text(text)));
  editor.view.dispatch(tr);
  // A filter can refuse the edit. An accepted paragraph gets its id from the editor.
  return editor.state.doc.childCount === doc.childCount + 1 && editor.state.doc.lastChild?.textContent === text;
}

const line = (value: string) => value.trim().replace(/\s+/gu, " ");
const sentence = (value: string) => /[.!?…]$/u.test(value) ? value : `${value}.`;

function ModelForm({ editor, close }: { editor: Editor; close: (added: boolean) => void }) {
  const first = useRef<HTMLInputElement>(null);
  const [program, setProgram] = useState("");
  const [purpose, setPurpose] = useState("");
  const [decisions, setDecisions] = useState("");
  const [error, setError] = useState<string>();
  const preview = line(program) && line(purpose) && line(decisions)
    ? t.paragraph(sentence(line(program)), sentence(line(purpose)), sentence(line(decisions))) : "";
  const confirm = () => {
    if (!preview) return;
    if (appendParagraph(editor, preview)) close(true);
    else setError(t.refused);
  };
  return <OglModal title={t.title} initialFocus={first} error={error} closeLabel={t.cancel} onClose={() => close(false)}>
    <p>{t.explanation}</p>
    <OglField name={t.program}>
      <input ref={first} autoComplete="off" maxLength={120} placeholder={t.examples} value={program} onChange={(e) => setProgram(e.currentTarget.value)} />
    </OglField>
    <OglField name={t.purpose}>
      <textarea rows={2} maxLength={600} value={purpose} onChange={(e) => setPurpose(e.currentTarget.value)} />
    </OglField>
    <OglField name={t.decisions}>
      <textarea rows={3} maxLength={1200} placeholder={t.decisionsHint} value={decisions} onChange={(e) => setDecisions(e.currentTarget.value)} />
    </OglField>
    {preview && <section><h3>{t.preview}</h3><p className={oglStyles.preview}>{preview}</p></section>}
    <OglFoot stays>
      <OglButton kind="quiet" onClick={() => close(false)}>{t.cancel}</OglButton>
      <OglButton kind="primary" icon="Check" disabled={!preview} onClick={confirm}>{t.confirm}</OglButton>
    </OglFoot>
  </OglModal>;
}

export function ModelDeclaration() {
  const editor = useLocalEditorIfAny();
  const signedOut = useLocalSignedOutIfAny();
  const [target, setTarget] = useState<Editor | null>(null);
  const [added, setAdded] = useState(false);
  useEffect(() => {
    if (!added || !editor) return;
    const clear = () => setAdded(false);
    editor.on("update", clear);
    return () => { editor.off("update", clear); };
  }, [added, editor]);
  if (!editor || signedOut || editor.isDestroyed) return null;
  return <>
    <WorkRow icon="FileText" title={t.title} meta={t.hint} aria-haspopup="dialog" disabled={!editor.isEditable}
      onClick={() => { setAdded(false); setTarget(editor); }} />
    <span role="status">{added ? t.added : null}</span>
    {target === editor && createPortal(<ModelForm editor={editor}
      close={(done) => { setTarget(null); setAdded(done); }} />, document.body)}
  </>;
}
