"use client";

import { useRef, useState } from "react";

// ED-PARITET-STUDENT: the sample's window and its rows of "Struktura rada".
import { OglPick } from "../../../../packages/app/src/host/editor/ogl-naredbe-b/OglRow";
import { OglButton, OglEntry, OglField, OglFoot, OglModal, OglNote, oglStyles } from "../ogl-modal/OglModal";
import { workPartsMessages as t } from "./messages.hr";
import { notationHr } from "../../../../packages/app/src/host/editor/notation/messages.hr";

type TextPart = { readonly enabled: boolean; readonly text: string };
export type WorkTextPart = "declaration" | "dedication" | "acknowledgments" | "biography";
export type ContextualWorkPart = Exclude<WorkTextPart, "biography">;
export type WorkParts = {
  readonly declaration: TextPart;
  readonly dedication: TextPart;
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
  /** TEH-7: opens "Popis oznaka" over this window. */
  onOpenNotation?: () => void;
  onClose: () => void;
};

/** Mount on opening. Edits remain a draft until the work accepts the whole change. */
export function WorkPartsDialog({ value, declarationTemplate, initialPart, requiresConfirmation, onApply, onOpenNotation, onClose }: WorkPartsDialogProps) {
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
      <OglPick title={label} checked={part.enabled} small={part.enabled && key === "dedication" ? t.dedicationHint : part.enabled && key === "declaration" && placeholder ? t.declarationHint : undefined}
        onChange={() => update(key, { ...part, enabled: !part.enabled })} />
      {part.enabled && <OglField name={textLabel}>
        <textarea rows={4} value={part.text} placeholder={placeholder} ref={key === initialPart ? initialField : undefined}
          onChange={(event) => update(key, { ...part, text: event.target.value })} />
      </OglField>}
    </>;
  }

  function toggle(key: "abbreviations" | "romanNumerals" | "endnotes" | "index") {
    return <OglPick title={t[key]} small={t.hints[key]} checked={draft[key]} onChange={() => update(key, !draft[key])} />;
  }

  return (
    <OglModal wide title={t.title} error={error} onClose={onClose} initialFocus={initialField}>
      <h3>{t.front}</h3>
      {textPart("declaration", t.declaration, t.declarationText, declarationTemplate)}
      {textPart("dedication", t.dedication, t.dedicationText)}
      {textPart("acknowledgments", t.acknowledgments, t.acknowledgmentsText)}
      {toggle("abbreviations")}
      {onOpenNotation && <OglEntry icon="Hash" title={notationHr.title} small={notationHr.entry} onClick={onOpenNotation} />}
      {toggle("romanNumerals")}
      <h3>{t.back}</h3>
      {toggle("endnotes")}
      {toggle("index")}
      {textPart("biography", t.biography, t.biographyText, t.biographyPlaceholder)}
      {confirming && <p role="alert" className={oglStyles.error}>{t.overwriteWarning}</p>}
      <OglNote>{t.intro} {t.frontHint}</OglNote>
      <OglFoot stays>
        <OglButton kind="quiet" onClick={onClose}>{t.cancel}</OglButton>
        <OglButton kind="primary" icon="Check" onClick={apply}>{confirming ? t.confirmOverwrite : t.done}</OglButton>
      </OglFoot>
    </OglModal>
  );
}
