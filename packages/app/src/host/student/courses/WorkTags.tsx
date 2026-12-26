"use client";

// STE-RAD-1: the student's own tags of one work (study-marks.ts). Never sent to the server.
import { useState, type FormEvent } from "react";

import look from "../look/look.module.css";
import { addTag, MAX_TAG_LENGTH, MAX_TAGS, removeTag } from "./study-marks";
import { worksText as w } from "./WorksPage.messages.hr";
import styles from "./WorksPage.module.css";

export function WorkTags({ workId, tags }: { workId: string; tags: readonly string[] }) {
  const [draft, setDraft] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draft.trim() === "") return;
    addTag(workId, draft);
    setDraft("");
  };
  return (
    <section className={styles.tagBox} aria-labelledby="radovi-oznake">
      <h3 id="radovi-oznake">{w.tags}</h3>
      {tags.length === 0 ? <p className={look.quiet}>{w.noTags}</p> : (
        <ul>
          {tags.map((tag) => <li key={tag}><span>{tag}</span><button type="button" aria-label={w.removeTag.replace("{tag}", tag)} onClick={() => removeTag(workId, tag)}>×</button></li>)}
        </ul>
      )}
      {tags.length >= MAX_TAGS ? <p className={look.quiet}>{w.tagsFull.replace("{n}", String(MAX_TAGS))}</p> : (
        <form onSubmit={submit}>
          <input value={draft} maxLength={MAX_TAG_LENGTH} aria-label={w.newTag} placeholder={w.newTag} autoComplete="off" onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className={look.link}>{w.addTag}</button>
        </form>
      )}
      <p className={look.quiet}>{w.tagsNote}</p>
    </section>
  );
}
