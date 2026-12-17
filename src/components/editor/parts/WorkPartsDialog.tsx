"use client";

import { useRef, useState } from "react";
// ED-OGL-4: the sample's sheet and field look.
import { Dialog } from "@ductura/ui";

import styles from "../../../../packages/app/src/host/editor/shell/ogl-dialog.module.css";
import { Foot, Note } from "../../../../packages/app/src/host/editor/shell/sample-parts";
import { workPartsMessages as t } from "./messages.hr";

type TextPart = { readonly enabled: boolean; readonly text: string };
export type WorkTextPart = "declaration" | "acknowledgments" | "biography";
export type ContextualWorkPart = Exclude<WorkTextPart, "biography">;
export type WorkParts = {
  readonly declaration: TextPart;
  readonly acknowledgments: TextPart;
  readonly abbreviations: boolean;
  readonly romanNumerals: boolean;
  readonly endnotes: boolean;
  readonly index: boolean;
  readonly biography: TextPart;
};

type WorkPartsDialogProps = {
  value: WorkParts;
  declarationTemplate?: string;
  initialPart?: ContextualWorkPart | null;
  requiresConfirmation?: (parts: WorkParts) => boolean;
  onApply: (parts: WorkParts) => boolean;
  onClose: () => void;
};

/** Mount on opening. Edits remain a draft until the work accepts the whole change. */
export function WorkPartsDialog({ value, declarationTemplate, initialPart, requiresConfirmation, onApply, onClose }: WorkPartsDialogProps) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const initialField = useRef<HTMLTextAreaElement>(null);

  function update<Key extends keyof WorkParts>(key: Key, next: WorkParts[Key]) {
    setDraft((previous) => ({ ...previous, [key]: next }));
    setError(undefined);
    setConfirming(false);
  }

  function apply() {
    if (!confirming && requiresConfirmation?.(draft)) return setConfirming(true);
    if (onApply(draft)) onClose();
    else {
      setConfirming(false);
      setError(t.applyError);
    }
  }

  function textPart(
    key: WorkTextPart,
    label: string,
    textLabel: string,
    placeholder?: string,
  ) {
    const part = draft[key];
    return <>
      <label className={styles.check}>
        <input type="checkbox" checked={part.enabled} onChange={(event) => update(key, { ...part, enabled: event.target.checked })} />
        {label}</label>
      {part.enabled && <label className={styles.field}><span>{textLabel}</span>
        <textarea value={part.text} placeholder={placeholder} ref={key === initialPart ? initialField : undefined}
          onChange={(event) => update(key, { ...part, text: event.target.value })} />
        </label>}
      {part.enabled && key === "declaration" && placeholder && <Note>{t.declarationHint}</Note>}
    </>;
  }

  function toggle(key: "abbreviations" | "romanNumerals" | "endnotes" | "index") {
    return <>
      <label className={styles.check}>
        <input type="checkbox" checked={draft[key]} onChange={(event) => update(key, event.target.checked)} />
        {t[key]}</label>
      <Note>{t.hints[key]}</Note>
    </>;
  }

  return (
    <Dialog open sheet title={t.title} error={error} onClose={onClose} initialFocus={initialField}>
      {confirming && <p role="alert" className={styles.error}>{t.overwriteWarning}</p>}
      <Note>{t.intro}</Note>
      <h3 className={styles.group}>{t.front}</h3>
      <Note>{t.frontHint}</Note>
      {textPart("declaration", t.declaration, t.declarationText, declarationTemplate)}
      {textPart("acknowledgments", t.acknowledgments, t.acknowledgmentsText)}
      {toggle("abbreviations")}
      {toggle("romanNumerals")}
      <h3 className={styles.group}>{t.back}</h3>
      {toggle("endnotes")}
      {toggle("index")}
      {textPart("biography", t.biography, t.biographyText, t.biographyPlaceholder)}
      <Foot cancel={t.cancel} onCancel={onClose} label={confirming ? t.confirmOverwrite : t.done} icon="Check" onPrimary={apply} />
    </Dialog>
  );
}
