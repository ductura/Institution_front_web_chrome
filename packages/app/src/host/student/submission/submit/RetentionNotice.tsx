"use client";

import { useEffect, useState } from "react";
import { readArchive } from "../../../../../../../src/client/student-archive";
import { readWorkRetention, type WorkRetention } from "../../../../../../../src/client/work-retention";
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

function SubmissionRule({ documentId }: { documentId: string }) {
  const [rule, setRule] = useState<WorkRetention | null>();
  useEffect(() => {
    let current = true;
    void readWorkRetention(documentId).then(value => { if (current) setRule(value); });
    return () => { current = false; };
  }, [documentId]);
  if (rule === undefined) return <p role="status">{t.checking}</p>;
  if (rule === null) return <p role="status">{t.missing}</p>;
  if (rule.state === "not_submitted") return <p role="status">{t.notSubmitted}</p>;
  if (rule.state === "not_set") return <p role="status">{t.notSet} {t.next}</p>;
  return <div role="status" style={{ overflowWrap: "anywhere" }}>
    <strong>{t.previous}</strong>
    <p>{rule.kind === "years" ? t.years(rule.years) + " " + t.starts[rule.starts] : t[rule.kind]}</p>
    <p>{t.list(rule.listName, rule.listMark)}</p>
    <p>{t.noDeletion} {t.next}</p>
  </div>;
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
        <SubmissionRule documentId={documentId} />
        <ArchiveDate assignmentId={assignmentId} documentId={documentId} />
      </>}
      <p>{t.versions}</p>
      <p>{t.partial}</p>
    </details>
  );
}
