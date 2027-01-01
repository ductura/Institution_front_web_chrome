import { useState, type FormEvent } from "react";
import type { Editor } from "@tiptap/core";
import { MAX_PARAGRAPH_STYLES, MAX_PARAGRAPH_STYLE_NAME_CODE_POINTS } from "../../../../../editor-core/src/document/document/schema";
import { applyParagraphStyle, canStyleSelection, paragraphStylesOf, removeParagraphStyle, saveStyleFromSelection, styleOf } from "../../../../../editor-core/src/editor/paragraph-styles";
import { sampleAHr } from "../../../../../../src/components/editor/commands/sample-a.messages.hr";
import { OglField, OglIconButton, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import styles from "./StyleGuide.module.css";

const t = sampleAHr.style.named;

/** §2.24 (ED-POB-117): the student's own paragraph styles. Each action is one undo step. */
export function ParagraphStyles({ editor, onClose, onChange }: { editor: Editor; onClose: () => void; onChange?: () => void }) {
  const [name, setName] = useState("");
  const [refused, setRefused] = useState(false);
  const [, setRevision] = useState(0);
  if (editor.isDestroyed) return null;
  const { doc, selection } = editor.state;
  const list = paragraphStylesOf(doc);
  const current = selection.$from.parent.type.name === "paragraph" ? styleOf(doc, selection.$from.parent) : undefined;
  // Outside a paragraph there is nothing to copy from and nothing to style, so those actions are not offered.
  const styleable = canStyleSelection(editor);
  // The dialog stays open after these: whatever else it shows was read before the work changed.
  const redraw = () => { setRevision((n) => n + 1); onChange?.(); };
  const apply = (id: string | null) => {
    if (applyParagraphStyle(editor, id)) onClose();
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    const saved = saveStyleFromSelection(editor, crypto.randomUUID(), name.trim());
    setRefused(!saved);
    if (saved) { setName(""); redraw(); }
  };
  return <section className={styles.named} aria-label={t.title}>
    <h3>{t.title}</h3>
    {list.length === 0 ? <p>{t.empty}</p> : <ul>
      {list.map((style) => <li key={style.id}>
        <button type="button" aria-label={t.apply(style.name)} aria-current={style.id === current?.id ? "true" : undefined} disabled={!styleable} onClick={() => apply(style.id)}>{style.name}</button>
        {styleable && <OglIconButton icon="ArrowUp" label={t.update(style.name)} onClick={() => { saveStyleFromSelection(editor, style.id, style.name); redraw(); }} />}
        <OglIconButton icon="X" label={t.remove(style.name)} onClick={() => { removeParagraphStyle(editor, style.id); redraw(); }} />
      </li>)}
    </ul>}
    {current && <button type="button" onClick={() => apply(null)}>{t.none}</button>}
    {styleable && list.length < MAX_PARAGRAPH_STYLES && <form onSubmit={save}>
      <OglField name={t.name}>
        <input value={name} maxLength={MAX_PARAGRAPH_STYLE_NAME_CODE_POINTS} onChange={(e) => { setName(e.currentTarget.value); setRefused(false); }} />
      </OglField>
      <button type="submit" className={oglStyles.primary} disabled={!name.trim()}>{t.save}</button>
    </form>}
    {refused && <span role="alert">{t.refused}</span>}
  </section>;
}
