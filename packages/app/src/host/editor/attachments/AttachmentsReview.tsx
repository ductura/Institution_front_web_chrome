"use client";

// WEB-PRILOZI-ISTR: the attachments read-only, for the mentor (N-07 "Što je student predao", teacher.research-
// attachments.get) and for the student once the work is submitted (student.research-attachments.get). The package of
// the submission comes first: its state, when it was fixed, the SHA-256 of its manifest and the attachments in it.
// Before a submission fixes it, the work's current attachments are listed.
import { Card, KeyValueList, PageState } from "@ductura/ui";
import { useCallback, useEffect, useState } from "react";

import { AttachmentItem } from "./AttachmentItem";
import type { Save } from "./download";
import { attachmentsHr as t } from "./messages.hr";
import type { Attachment, Package } from "./model";
import type { FileRead, ListRead } from "./port";
import type { Stamp } from "../../settings/region/region";
import { useRegion } from "../../settings/region/use-region";

export type ReviewProps = {
  readonly title: string;
  readonly load: () => Promise<ListRead>;
  readonly file: (attachmentId: string) => Promise<FileRead>;
  readonly onSignedOut: () => void;
  readonly level?: 2 | 3;
  readonly save?: Save;
};

const momentHr = (iso: string, dateTime: Stamp["dateTime"]): string => {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? iso : dateTime(at);
};

function packageLine(p: Package, dateTime: Stamp["dateTime"]): string {
  if (p.state === "confirmed") return p.submittedAt === null ? t.package.confirmed("") : t.package.confirmed(momentHr(p.submittedAt, dateTime));
  return p.state === "pending" ? t.package.pending : t.package.none;
}

export function AttachmentsReview({ title, load, file, onSignedOut, level = 2, save }: ReviewProps) {
  const region = useRegion("hr");
  const [read, setRead] = useState<ListRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void load().then((r) => { if (live) setRead(r); });
    return () => { live = false; };
  }, [load, attempt]);
  useEffect(() => { if (read?.kind === "signedOut") onSignedOut(); }, [read, onSignedOut]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // One level under the card's own title (WCAG 1.3.1: headings never skip a level).
  const Sub = level === 2 ? "h3" : "h4";
  const list = (items: readonly Attachment[]) => (
    <ul aria-label={title}>
      {items.map((a) => <AttachmentItem key={a.attachmentId} attachment={a} file={file} onSignedOut={onSignedOut} save={save} />)}
    </ul>
  );
  return (
    <Card title={title} level={level}>
      {read === null ? <PageState kind="loading" label={t.loading} />
        : read.kind === "unavailable" ? <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={retry} />
        : read.kind === "signedOut" ? <p className="note" role="status">{t.signedOut}</p>
        : read.kind === "notFound" ? <p className="note" role="status">{t.notFound}</p>
        : <div data-research-package={read.listing.submission.state}>
          <Sub>{t.package.title}</Sub>
          <p className="note" role="status">{packageLine(read.listing.submission, region.dateTime)}</p>
          {read.listing.submission.manifestSha256 !== null && <KeyValueList items={[
            { id: "manifest", label: t.package.manifest, value: <code>{read.listing.submission.manifestSha256}</code> },
          ]} />}
          {read.listing.submission.state === "none"
            ? read.listing.attachments.length === 0 ? <p className="note">{t.emptyReadOnly}</p> : list(read.listing.attachments)
            : read.listing.submission.attachments.length === 0 ? <p className="note">{t.package.emptyPackage}</p> : list(read.listing.submission.attachments)}
        </div>}
    </Card>
  );
}
