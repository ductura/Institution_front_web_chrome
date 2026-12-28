"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@ductura/ui";
import { goToSignIn } from "@/client/api";

import { WorkRow } from "../../editor/work/review/WorkRow";
import rowStyles from "../../editor/work/review/Review.module.css";

import {
  afterChange, changeDirectEdit, changeMessage, directEditBadge, type DirectEditPort, type DirectEditState, type SettingShown,
} from "../../shared/direct-edit-setting/model";
import { directEditSettingMessages as text } from "../../shared/direct-edit-setting/messages.hr";
import { directEditPort } from "../../shared/direct-edit-setting/port";

/** One port for the page: the setting reads again only when the work changes, not on every render. */
const serverPort = directEditPort();

/** The setting as drawn: the mark, and the switch only while the work is not submitted. */
export function DirectEditView(
  { state, busy, note, submitted, onChange }:
  { state: DirectEditState; busy: boolean; note: string | null; submitted: boolean; onChange: (enabled: boolean) => void },
) {
  const { enabled } = state;
  const mark = <span data-direct-edit-badge={enabled ? "on" : "off"}>{directEditBadge(enabled)}</span>;
  // ED-RAD-POPIS: one row of the "Rad" tab; its title is the action (the switch), the meta is the mark the teacher sees too.
  return (
    <div role="group" aria-label={text.title}>
      {submitted
        ? <WorkRow icon="PenLine" title={text.title} meta={<>{mark}. {text.submittedLocked}</>} disabled />
        : <WorkRow icon="PenLine" title={enabled ? text.revoke : text.enable} meta={mark} disabled={busy} onClick={() => onChange(!enabled)} />}
      <p role="status" aria-live="polite" className={rowStyles.status}>{note}</p>
    </div>
  );
}

/**
 * The student's work settings: allow or revoke the teacher's direct edits (WEB-1703; M6.4).
 * The mark below the switch is the one the teacher sees too. After a submission the setting
 * is fixed and shown read-only. A change shows as done only after the server names it.
 */
export default function DirectEditSetting(
  { documentId, port, submitted = false, onSignedOut }:
  { documentId: string; port: DirectEditPort; submitted?: boolean; onSignedOut?: () => void },
) {
  const [shown, setShown] = useState<SettingShown>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setShown({ kind: "loading" });
    void port.read(documentId).then((read) => {
      if (!active) return;
      if (read.kind === "signedOut") onSignedOut?.();
      setShown(read.kind === "ready" ? read : { kind: read.kind });
    }).catch(() => { if (active) setShown({ kind: "unavailable" }); });
    return () => { active = false; };
  }, [documentId, port, attempt, onSignedOut]);

  const change = async (enabled: boolean) => {
    if (submitted || busy) return;
    setBusy(true);
    setNote(text.saving);
    const result = await changeDirectEdit(port, documentId, enabled);
    setBusy(false);
    setNote(changeMessage(result, enabled));
    setShown((current) => afterChange(current, result));
    if (result.kind === "signedOut") onSignedOut?.();
  };

  if (shown.kind === "loading") return <p role="status">{text.loading}</p>;
  if (shown.kind !== "ready") {
    return (
      <section aria-label={text.title}>
        <p role="alert">{shown.kind === "signedOut" ? text.signedOut : text.unavailable}</p>
        {shown.kind === "unavailable" ? <Button onClick={() => setAttempt((n) => n + 1)}>{text.retry}</Button> : null}
      </section>
    );
  }
  return <DirectEditView state={shown.state} busy={busy} note={note} submitted={submitted} onChange={(next) => void change(next)} />;
}

/** The setting as the student's workspace mounts it: the real port, and sign-in again on 401. */
export function DirectEditSettingHost({ documentId, here, submitted = false }: { documentId: string; here: string; submitted?: boolean }) {
  const signedOut = useCallback(() => goToSignIn(here), [here]);
  return <DirectEditSetting documentId={documentId} port={serverPort} submitted={submitted} onSignedOut={signedOut} />;
}
