"use client";

/**
 * E27: the optional reason of a rejection. Closed it is one small button, so rejecting stays one
 * click; the text is sent only with "Odbij" (the caller reads it with `reasonToSend`).
 */

import { useId, useState } from "react";

import { editorSuggestionsHr as t } from "./messages.hr";
import { REJECT_REASON_MAX } from "./suggestion";
import styles from "./SuggestionCard.module.css";

export function RejectReason({ value, onChange, disabled = false }: {
  value: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(value !== "");
  const id = useId();
  if (!open) return (
    <button type="button" className={styles.reasonAdd} data-reason-add="" disabled={disabled} onClick={() => setOpen(true)}>{t.reason.add}</button>
  );
  return (
    <div className={styles.reason}>
      <label htmlFor={id}>{t.reason.label}</label>
      <input id={id} type="text" dir="auto" autoFocus autoComplete="off" maxLength={REJECT_REASON_MAX} disabled={disabled}
        aria-describedby={`${id}-hint`} value={value} onChange={(e) => onChange(e.target.value)} />
      <span id={`${id}-hint`}>{t.reason.hint}</span>
    </div>
  );
}
