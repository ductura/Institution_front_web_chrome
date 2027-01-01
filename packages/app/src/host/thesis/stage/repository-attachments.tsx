"use client";

// ED-NOV-02: the attachments submitted with the thesis, each to be saved and added in the repository by hand. The
// package lists them without the content; the file is read on request and checked against the digest in the package.
import { useState } from "react";

import { createApi, goToSignIn } from "@/client/api";
import { Button } from "@ductura/ui";

import type { SecondPackage } from "../../../../../../src/client/repository-package";
import { saveFile, type Save } from "../../editor/attachments/download";
import { attachmentsHr } from "../../editor/attachments/messages.hr";
import { sizeHr } from "../../editor/attachments/model";
import { attachmentsPort, type FileRead } from "../../editor/attachments/port";
import { repositoryHr as t } from "./repository-messages.hr";
import styles from "./repository.module.css";

type Item = SecondPackage["attachments"][number];
export type ReadFile = (attachmentId: string) => Promise<FileRead>;
const liveFile: ReadFile = (attachmentId) => attachmentsPort(createApi()).file(attachmentId);

function Attachment({ item, file, save }: { item: Item; file: ReadFile; save: Save }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const download = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const read = await file(item.attachmentId);
    const { sha256, byteSize } = item;
    const outcome = await saveFile(read.kind === "ok" ? { ...read, attachment: { ...read.attachment, sha256, byteSize } } : read, save);
    setBusy(false);
    if (outcome === "signedOut") goToSignIn(window.location.pathname);
    else if (outcome !== "saved") setProblem(outcome === "mismatch" ? attachmentsHr.downloadMismatch : attachmentsHr.downloadFailed);
  };
  return (
    <li>
      <p><strong>{item.title}</strong></p>
      <p>{[attachmentsHr.kinds[item.kind], item.fileName, sizeHr(item.byteSize)].join(", ")}</p>
      <p>{attachmentsHr.form.authors}: {item.authors.join("; ")}</p>
      {item.license === null ? null : <p>{attachmentsHr.form.license}: {item.license}</p>}
      <Button type="button" tone="secondary" size="small" busy={busy} busyLabel={attachmentsHr.downloading}
        aria-label={t.downloadAttachment.replace("{title}", () => item.title)} onClick={() => void download()}>{attachmentsHr.download}</Button>
      {problem === null ? null : <p role="alert">{problem}</p>}
    </li>
  );
}

export function RepositoryAttachments({ items, save, file = liveFile }: { items: readonly Item[]; save: Save; file?: ReadFile }) {
  return (
    <section aria-label={t.attachmentsTitle}>
      <h4>{t.attachmentsTitle}</h4>
      {items.length === 0 ? <p>{t.attachmentsNone}</p> : (
        <>
          <p>{t.attachmentsHow}</p>
          <ul className={styles.attachments}>{items.map((item) => <Attachment key={item.attachmentId} item={item} file={file} save={save} />)}</ul>
        </>
      )}
    </section>
  );
}
