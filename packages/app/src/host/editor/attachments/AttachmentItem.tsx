"use client";

// WEB-PRILOZI-ISTR: one research attachment as everyone sees it (student, mentor, submission): kind, title, file,
// size, whether it goes with the submission, the two citations with "Kopiraj navod", and the file to save.
import { ActionRow, Button, Details, KeyValueList, Tag } from "@ductura/ui";
import { useState, type ReactNode } from "react";

import { saveFile, type Save, type SaveOutcome } from "./download";
import { attachmentsHr as t } from "./messages.hr";
import { sizeHr, type Attachment } from "./model";
import type { FileRead } from "./port";

export type ItemProps = {
  readonly attachment: Attachment;
  readonly file: (attachmentId: string) => Promise<FileRead>;
  readonly onSignedOut: () => void;
  /** The student's "Uredi opis" while the package is open; absent elsewhere. */
  readonly action?: ReactNode;
  readonly save?: Save;
};

const SAVE_TEXT: Record<Exclude<SaveOutcome, "saved" | "signedOut">, string> = { mismatch: t.downloadMismatch, failed: t.downloadFailed };

export function AttachmentItem({ attachment: a, file, onSignedOut, action, save }: ItemProps) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ readonly text: string; readonly error: boolean } | null>(null);
  const download = async () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    const outcome = await saveFile(await file(a.attachmentId), save);
    setBusy(false);
    if (outcome === "signedOut") return onSignedOut();
    if (outcome !== "saved") setNote({ text: SAVE_TEXT[outcome], error: true });
  };
  const copy = () => {
    setNote(null);
    const clipboard = globalThis.navigator?.clipboard;
    if (clipboard === undefined) return setNote({ text: t.copyFailed, error: true });
    void clipboard.writeText(a.citation.reference).then(
      () => setNote({ text: t.copied, error: false }),
      () => setNote({ text: t.copyFailed, error: true }),
    );
  };
  const d = a.description;
  return (
    <li data-research-attachment={a.attachmentId}>
      <p><Tag>{t.kinds[a.kind]}</Tag> <strong>{d.title}</strong></p>
      <p className="meta">{a.fileName} · {sizeHr(a.byteSize)} · {d.includeInSubmission ? t.inPackage : t.notInPackage}</p>
      <KeyValueList items={[
        { id: "reference", label: t.reference, value: a.citation.reference },
        { id: "inText", label: t.inText, value: a.citation.inText },
      ]} />
      <Details summary={t.version(a.version)}>
        <KeyValueList items={[
          { id: "authors", label: t.form.authors, value: d.authors.join("; ") },
          ...(d.description === null ? [] : [{ id: "description", label: t.form.description, value: d.description }]),
          ...(d.license === null ? [] : [{ id: "license", label: t.form.license, value: d.license }]),
          { id: "size", label: t.size, value: sizeHr(a.byteSize) },
          { id: "sha", label: t.fingerprint, value: <code>{a.sha256}</code> },
        ]} />
      </Details>
      <ActionRow>
        <Button tone="secondary" size="small" onClick={copy}>{t.copyReference}</Button>
        <Button tone="secondary" size="small" busy={busy} busyLabel={t.downloading} onClick={() => void download()}>{t.download}</Button>
        {action}
      </ActionRow>
      {note !== null && <p className="meta" role={note.error ? "alert" : "status"}>{note.text}</p>}
    </li>
  );
}
