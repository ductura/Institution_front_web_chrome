"use client";

import { useEffect, useState } from "react";
import { createApi } from "../../../../../../../src/client/api";
import { readArchive } from "../../../../../../../src/client/student-archive";
import { askWorkVersions } from "../../../../../../../src/client/work-versions";
import { SubmissionRule } from "./SubmissionRule";
import { dayText } from "../../portfolio/archive-model";
import { submitText } from "./messages.hr";

const t = submitText.retention;
type Work = { assignmentId: string; documentId: string };

// The archive date applies to the work. Neither the submission list nor a revision
// number tells us how many versions the institution will keep.
async function retentionLine({ assignmentId, documentId }: Work): Promise<string> {
  const result = await readArchive();
  if (result.kind !== "ok") return t.unavailable;
  const work = result.works.find(w => w.workId === documentId && w.assignmentId === assignmentId);
  if (!work) return t.unavailable;
  if (work.deletesOn === null) return t.undecided;
  const day = dayText(work.deletesOn);
  return day ? t.scheduled(day) : t.unavailable;
}

function ArchiveDate({ assignmentId, documentId }: Work) {
  const [line, setLine] = useState<string>(t.loading);
  useEffect(() => {
    let current = true;
    void retentionLine({ assignmentId, documentId }).then(text => { if (current) setLine(text); });
    return () => { current = false; };
  }, [assignmentId, documentId]);
  return <p role="status">{line}</p>;
}

// The list comes in pages, newest first; a part of it is never shown as the whole number.
async function versionCount(documentId: string): Promise<string> {
  try {
    const api = createApi();
    // A submitted revision can be listed twice (submission and checkpoint): count revisions.
    const revisions = new Set<number>();
    let before: number | undefined;
    for (;;) {
      const page = await askWorkVersions(documentId, api, before);
      if (!page.ok) return t.countUnavailable;
      for (const version of page.body.versions) revisions.add(version.revision);
      const next = page.body.nextBeforeRevision;
      if (next === null) return t.count(revisions.size);
      if (before !== undefined && next >= before) return t.countUnavailable;
      before = next;
    }
  } catch {
    return t.countUnavailable;
  }
}

function VersionCount({ documentId }: { documentId: string }) {
  const [line, setLine] = useState<string>(t.counting);
  useEffect(() => {
    let current = true;
    void versionCount(documentId).then(text => { if (current) setLine(text); });
    return () => { current = false; };
  }, [documentId]);
  return <p>{line}</p>;
}

export function RetentionNotice(work: Work) {
  return <WorkNotice key={JSON.stringify([work.assignmentId, work.documentId])} {...work} />;
}

function WorkNotice({ assignmentId, documentId }: Work) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>{t.title}</summary>
      {open && <>
        <SubmissionRule documentId={documentId} view="submission" />
        <ArchiveDate assignmentId={assignmentId} documentId={documentId} />
        <VersionCount documentId={documentId} />
      </>}
      <p>{t.versions}</p>
      <p>{t.partial}</p>
    </details>
  );
}
