"use client";

// E08: a private note and the cited sources beside the paragraph that holds the caret. The note lives only in this
// browser (no server field, so neither the mentor nor another student can read it) and never enters the text.
import type { Editor } from "@tiptap/core";
import { useState } from "react";

import { parseTextMap, withText } from "./left-model";
import { chapterParagraphs, NO_PARAGRAPHS } from "./paragraph-notes";
import { paragraphNotesHr as t } from "./paragraph-notes.hr";
import { useDeviceValue, useEditorRead } from "./use-left";
import styles from "./ChapterCoach.module.css";

export function ParagraphNotes({ editor, workId, chapterId, live }: { editor: Editor; workId: string; chapterId: string; live: boolean }) {
  const { list, here, all } = useEditorRead(editor, (i) => chapterParagraphs(i.state.doc, chapterId, i.state.selection.from), NO_PARAGRAPHS);
  const [notes, setNotes] = useDeviceValue("block-note", workId, parseTextMap, {});
  const [failed, setFailed] = useState(false);
  const [armed, setArmed] = useState<string | null>(null);
  const current = list.find((p) => p.block === here);
  const others = list.filter((p) => p.block !== here && notes[p.block]);
  // Cut and pasted back is a new block, and so is what replaces a deleted one: the note stays readable and can be removed.
  const lost = Object.keys(notes).filter((block) => !all.includes(block));
  const remove = (block: string) => {
    if (armed !== block) return setArmed(block);
    setArmed(null);
    setFailed(!setNotes(withText(notes, block, "")));
  };
  const go = (pos: number) => { if (!editor.isDestroyed) editor.chain().setTextSelection(pos + 1).scrollIntoView().focus().run(); };

  return <div className={styles.paragraph} data-paragraph-notes="">
    <b className={styles.head}>{t.head}</b>
    {!current ? <p className={styles.note}>{t.elsewhere}</p> : <>
      <label className={styles.field}>{t.note}
        <textarea key={current.block} rows={3} maxLength={2000} readOnly={!live} placeholder={t.placeholder} value={notes[current.block] ?? ""}
          onChange={(e) => setFailed(!setNotes(withText(notes, current.block, e.currentTarget.value)))} /></label>
      <small className={styles.note}>{t.hint}</small>
      {current.cites.length === 0 ? <p className={styles.note}>{t.noCites}</p>
        : <><b className={styles.head}>{t.cites}</b><ul className={styles.sources}>{current.cites.map((label) => <li key={label}>{label}</li>)}</ul></>}
    </>}
    {others.length > 0 && <><b className={styles.head}>{t.noted}</b><ul>{others.map((p) => <li key={p.block}>
      <button type="button" data-bare="" className={styles.link} aria-label={t.go(p.label || t.empty)} onClick={() => go(p.pos)}>{p.label || t.empty}</button>
    </li>)}</ul></>}
    {lost.length > 0 && <><b className={styles.head}>{t.lost}</b><small className={styles.note}>{t.lostHint}</small><ul>{lost.map((block) => <li key={block}>
      <p className={styles.kept}>{notes[block]}</p>
      <button type="button" data-bare="" className={styles.link} onClick={() => remove(block)} onBlur={() => setArmed(null)}>{armed === block ? t.confirmRemove : t.remove}</button>
    </li>)}</ul></>}
    {failed && <p role="alert" className={styles.note}>{t.notSaved}</p>}
  </div>;
}
