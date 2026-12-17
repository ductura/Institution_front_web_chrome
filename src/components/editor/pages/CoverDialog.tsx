"use client";

import { useState } from "react";
// ED-OGL-4: the sample's sheet and field look.
import { Button, Dialog } from "@ductura/ui";

import { MAX_COVER_DATE_CODE_POINTS, MAX_COVER_PLACE_CODE_POINTS, MAX_COVER_STUDY_CODE_POINTS } from "@/domain/document";

import type { CoverFields } from "./cover";
import styles from "../../../../packages/app/src/host/editor/shell/ogl-dialog.module.css";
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
  const [draft, setDraft] = useState(value);
  const [refused, setRefused] = useState(false);
  const field = (key: "study" | "place" | "date", label: string, maxLength: number, hint?: string) => (
    <label className={styles.field}><span>{label}</span>
      <input type="text" value={draft[key]} maxLength={maxLength}
        onChange={(event) => { setRefused(false); setDraft((previous) => ({ ...previous, [key]: event.target.value })); }} />
      {hint && <small className={styles.note}>{hint}</small>}</label>
  );
  const save = () => {
    if (onApply(draft) === false) { setRefused(true); return; }
    onClose();
  };
  return (
    <Dialog open sheet title={t.coverTitle} onClose={onClose} actions={<>
      <Button tone="quiet" onClick={onClose}>{t.cancel}</Button>
      <Button onClick={save}>{t.saveCover}</Button>
    </>}>
      <p className={styles.note}>{t.coverNote}</p>
      {field("study", t.study, MAX_COVER_STUDY_CODE_POINTS, t.studyHint)}
      {field("place", t.place, MAX_COVER_PLACE_CODE_POINTS)}
      {field("date", t.date, MAX_COVER_DATE_CODE_POINTS, t.dateHint)}
      {refused && <p role="alert" className={styles.error}>{t.coverRefused}</p>}
      <div className={styles.infoBox}>
        <h3>{t.coverRules}</h3>
        {rules.length > 0 ? <ul>{rules.map((rule) => <li key={rule}>{rule}</li>)}</ul> : <p>{t.coverGeneral}</p>}
      </div>
    </Dialog>
  );
}
