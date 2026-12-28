"use client";

// STE-RAD-1: the student's own tags of one work (study-marks.ts). Never sent to the server.
import { RowAction } from "@ductura/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";

import { useUnsentSource } from "../../shared/unsent/unsent-source";
import look from "../look/look.module.css";
import { addTag, MAX_TAG_LENGTH, MAX_TAGS, removeTag } from "./study-marks";
import { worksText as w } from "./WorksPage.messages.hr";
import styles from "./WorksPage.module.css";

export function WorkTags({ workId, workTitle, tags }: { workId: string; workTitle: string; tags: readonly string[] }) {
  const [draft, setDraft] = useState("");
  // Another work may be open when the page comes back.
  useUnsentSource((text) => (text === draft ? { fill: false, about: workTitle } : null));
  // Look A: the field opens only when it is asked for, and then has the focus.
  const [adding, setAdding] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLElement>(null);
  useEffect(() => { if (adding) field.current?.focus(); }, [adding]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draft.trim() === "") return;
    addTag(workId, draft);
    setDraft("");
  };
  const close = () => {
    flushSync(() => { setDraft(""); setAdding(false); });
    box.current?.querySelector("button")?.focus();
  };
  return (
    <section ref={box} className={styles.tagBox} aria-labelledby="radovi-oznake">
      <div className={styles.tagHead}>
        <h3 id="radovi-oznake">{w.tags}</h3>
        {adding || tags.length >= MAX_TAGS ? null : <RowAction onClick={() => setAdding(true)}>{w.openTag}</RowAction>}
      </div>
      {tags.length === 0 ? null : (
        <ul>
          {tags.map((tag) => <li key={tag}><span>{tag}</span><button type="button" aria-label={w.removeTag.replace("{tag}", tag)} onClick={() => removeTag(workId, tag)}>×</button></li>)}
        </ul>
      )}
      {tags.length >= MAX_TAGS ? <p className={look.quiet}>{w.tagsFull.replace("{n}", String(MAX_TAGS))}</p> : !adding ? null : (
        <form onSubmit={submit} onKeyDown={(event) => { if (event.key === "Escape") close(); }}>
          <input ref={field} value={draft} maxLength={MAX_TAG_LENGTH} aria-label={w.newTag} placeholder={w.newTag} autoComplete="off" onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className={look.link}>{w.addTag}</button>
        </form>
      )}
      <p className={look.quiet}>{w.tagsNote}</p>
    </section>
  );
}
