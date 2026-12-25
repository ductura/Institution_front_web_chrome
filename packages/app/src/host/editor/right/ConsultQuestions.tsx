"use client";

import { useState } from "react";

import { loadNotes, notesKey, noteStorage, OWN_QUESTIONS, saveNotes, withQuestionAdded, withQuestionRemoved, type WorkNotes } from "../assist/work-notes";
import { announceDeviceChange, useDeviceChange } from "../left/use-left";
import { Icon } from "../shell/sample-icons";
import { mentorWindowsHr } from "./mentor-windows/messages.hr";

const t = mentorWindowsHr.questions;

/**
 * Uredjivac-paneli "Za konzultacije": the questions the student collects for the next consultation, the same record the help
 * beside a chapter and "Priprema za konzultacije" use. It stays on this device; the mentor does not see it.
 */
export function ConsultQuestions({ workId }: { workId: string }) {
  const read = () => loadNotes(noteStorage(), workId);
  const [notes, setNotes] = useState<WorkNotes>(read);
  const [failed, setFailed] = useState("");
  useDeviceChange(notesKey(workId), () => setNotes(read()));
  // From the stored record, not from what is shown: another tab writes it too.
  const change = (apply: (n: WorkNotes) => WorkNotes): boolean => {
    const before = read();
    const next = apply(before);
    const ok = next !== before && saveNotes(noteStorage(), workId, next);
    setFailed(ok ? "" : next === before ? t.full : t.notSaved);
    if (!ok) return false;
    setNotes(next);
    announceDeviceChange(notesKey(workId));
    return true;
  };
  const rows = Object.entries(notes.questions).flatMap(([id, list]) => list.map((q) => ({ id, q })));
  return <div className="mentor-tab__questions" data-consult-questions="" role="group" aria-label={t.title}>
    <p className="mentor-tab__title">{t.title}</p>
    {rows.length > 0 && <ul>{rows.map(({ id, q }) => <li key={`${id}/${q.id}`}><span>{q.text}</span>
      <button type="button" aria-label={t.remove(q.text)} title={t.remove(q.text)} onClick={(e) => {
        // The button goes with its row; the focus goes to the field.
        const field = e.currentTarget.closest("[data-consult-questions]")?.querySelector("input");
        if (change((n) => withQuestionRemoved(n, id, q.id))) field?.focus();
      }}><Icon name="X" size={15} /></button></li>)}</ul>}
    <input type="text" maxLength={160} aria-label={t.add} placeholder={t.placeholder} onKeyDown={(e) => {
      if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
      e.preventDefault();
      const field = e.currentTarget;
      if (field.value.trim() !== "" && change((n) => withQuestionAdded(n, OWN_QUESTIONS, field.value, `t${Date.now().toString(36)}`))) field.value = "";
    }} />
    <small role="status">{failed || t.note}</small>
  </div>;
}
