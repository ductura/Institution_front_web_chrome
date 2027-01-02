"use client";

import { useState } from "react";

import { MAX_COVER_DATE_CODE_POINTS, MAX_COVER_PLACE_CODE_POINTS, MAX_COVER_STUDY_CODE_POINTS } from "@/domain/document";

import type { CoverFields } from "./cover";
import { OglLead } from "../../../../packages/app/src/host/editor/ogl-naredbe-b/OglRow";
import { OglButton, OglField, OglFoot, OglModal, OglNote, oglStyles } from "../ogl-modal/OglModal";
import { pagesMessages as t } from "./messages.hr";

type Props = {
  value: CoverFields;
  /** Cover rules from the faculty profile; empty shows the general-layout note. */
  rules: readonly string[];
  /** F4-PM1-R12B: `false` refuses the draft; the dialog stays open and says so. */
  onApply: (fields: CoverFields) => boolean | void;
  onClose: () => void;
};

/**
 * Mount on opening. Edits stay a draft until "Spremi naslovnicu". Only what a
 * v4 work keeps (contract v4 §7: study, place, date) is asked; the student's and
 * the mentor's names come from the sign-in and the assignment.
 */
export function CoverDialog({ value, rules, onApply, onClose }: Props) {
  // FAK-20: what the drawn title page says about its own layout (PagedSheet); nothing without one.
  const [layout] = useState(() => typeof document === "undefined" ? undefined : document.querySelector<HTMLElement>("[data-cover-note]")?.dataset.coverNote);
  const [draft, setDraft] = useState(value);
  const [refused, setRefused] = useState(false);
  const field = (key: "study" | "place" | "date", label: string, maxLength: number, placeholder?: string) => (
    <OglField name={label}>
      <input type="text" value={draft[key]} maxLength={maxLength} placeholder={placeholder}
        onChange={(event) => { setRefused(false); setDraft((previous) => ({ ...previous, [key]: event.target.value })); }} /></OglField>
  );
  const save = () => {
    if (onApply(draft) === false) { setRefused(true); return; }
    onClose();
  };
  return (
    <OglModal title={t.coverTitle} onClose={onClose} error={refused ? t.coverRefused : undefined}>
      {/* The sample's order: whose cover it is, then the fields, then the footer; the faculty's rules are ours. */}
      {value.student ? <OglLead title={value.student}>{value.mentor}</OglLead> : null}
      <OglLead title={t.coverRules}>{rules.length > 0 ? rules.join("\n") : t.coverGeneral}</OglLead>
      {field("study", t.study, MAX_COVER_STUDY_CODE_POINTS, t.studyHint)}
      <div className={oglStyles.grid2}>
        {field("place", t.place, MAX_COVER_PLACE_CODE_POINTS)}
        {field("date", t.date, MAX_COVER_DATE_CODE_POINTS, t.dateHint)}
      </div>
      <OglNote>{t.coverNote}</OglNote>
      {layout ? <OglNote>{layout}</OglNote> : null}
      <OglFoot>
        <OglButton kind="quiet" onClick={onClose}>{t.cancel}</OglButton>
        <OglButton kind="primary" icon="Check" onClick={save}>{t.saveCover}</OglButton>
      </OglFoot>
    </OglModal>
  );
}
