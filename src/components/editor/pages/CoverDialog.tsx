"use client";

import { useState } from "react";
// ED-OGL-4: the sample's sheet and field look.
import { Dialog } from "@ductura/ui";

import { MAX_COVER_DATE_CODE_POINTS, MAX_COVER_PLACE_CODE_POINTS, MAX_COVER_STUDY_CODE_POINTS } from "@/domain/document";

import type { CoverFields } from "./cover";
import styles from "../../../../packages/app/src/host/editor/shell/ogl-dialog.module.css";
import { Foot, InfoBox, Note } from "../../../../packages/app/src/host/editor/shell/sample-parts";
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
  // The sample's field(): label.field > span + input; its example sits in the placeholder, as the sample has no hint line.
  const field = (key: "study" | "place" | "date", label: string, maxLength: number, placeholder?: string) => (
    <label className={styles.field}><span>{label}</span>
      <input type="text" value={draft[key]} maxLength={maxLength} placeholder={placeholder}
        onChange={(event) => { setRefused(false); setDraft((previous) => ({ ...previous, [key]: event.target.value })); }} /></label>
  );
  const save = () => {
    if (onApply(draft) === false) { setRefused(true); return; }
    onClose();
  };
  return (
    <Dialog open sheet title={t.coverTitle} onClose={onClose} error={refused ? t.coverRefused : undefined}>
      {/* The sample's order: the infoBox first (here the faculty's rules), then the fields, then the footer. */}
      <InfoBox title={t.coverRules}>
        {rules.length > 0 ? rules.map((rule) => <p key={rule}>{rule}</p>) : <p>{t.coverGeneral}</p>}
      </InfoBox>
      {field("study", t.study, MAX_COVER_STUDY_CODE_POINTS, t.studyHint)}
      {field("place", t.place, MAX_COVER_PLACE_CODE_POINTS)}
      {field("date", t.date, MAX_COVER_DATE_CODE_POINTS, t.dateHint)}
      <Note>{t.coverNote}</Note>
      <Foot cancel={t.cancel} onCancel={onClose} label={t.saveCover} icon="Check" onPrimary={save} />
    </Dialog>
  );
}
