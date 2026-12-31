"use client";

import { Button, Dialog, TextArea } from "@ductura/ui";
import { lazy, Suspense, useState } from "react";

import { sendRevisionHr as t } from "./messages.hr";
import { buildSend, sendRevision, type SendOutcome, type SendSummary } from "./send-revision";
import { firstField } from "../ogl-modal/first-field";

// IDE-S8: fetched only when this window opens; a chunk that does not load leaves the window without the list.
const SendChecklist = lazy(() => import("./SendChecklist").catch(() => ({ default: () => null })));

export default function SendRevisionDialog({ documentId, summary, post, open, onClose, onSent }: {
  documentId: string; summary: SendSummary; open: boolean; onClose: () => void; onSent: () => void;
  post: (body: { action: "send"; documentId: string; message: string }) => Promise<number | null>;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"tooLong" | Exclude<SendOutcome, "ok"> | null>(null);

  const submit = async () => {
    if (busy) return;
    const built = buildSend(documentId, message);
    if (!built.ok) return setError(built.error);
    setBusy(true);
    const outcome = await sendRevision(built.body, post);
    setBusy(false);
    if (outcome !== "ok") return setError(outcome);
    setError(null); setMessage("");
    onSent();
  };

  return (
    <Dialog sheet initialFocus={firstField} open={open} title={t.title} onClose={() => { if (!busy) onClose(); }} dismissible={!busy}
      error={error === null ? undefined : t.errors[error]}
      actions={<>
        <Button tone="quiet" onClick={onClose} disabled={busy}>{t.cancel}</Button>
        <Button onClick={() => void submit()} busy={busy}>{busy ? t.sending : t.send}</Button>
      </>}>
      <h3>{t.changedTitle}</h3>
      <ul>
        <li>{summary.textChanged ? t.textChanged : t.textSame}</li>
        <li>{t.resolved.replace("{n}", String(summary.resolved))}</li>
        <li>{t.open_.replace("{n}", String(summary.stillOpen))}</li>
      </ul>
      <TextArea label={t.messageLabel} hint={t.messageHint} value={message} busy={busy} placeholder={t.messagePlaceholder}
        onChange={(e) => setMessage(e.target.value)} />
      <p>{t.note}</p>
      {open && <Suspense fallback={null}><SendChecklist /></Suspense>}
    </Dialog>
  );
}
