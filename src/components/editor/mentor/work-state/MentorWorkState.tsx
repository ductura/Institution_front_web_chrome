"use client";

import { HIDDEN_TIME } from "../../../../client/hidden-time";
import { Button, Details } from "@ductura/ui";
import { useEffect, useMemo, useState } from "react";
import { readConsultationVersions, type VersionsPage } from "../../../../client/consultation-records";
import type { WorkMilestone } from "../../../../client/work-milestones";
import { onWorkMilestonesChanged } from "../../../../client/work-milestones-changed";
import { MentoredStudents } from "../../../teacher/mentored-students/MentoredStudents";
import { MentorTime, WorkTimeline } from "../timeline/WorkTimeline";
import { readMilestones, workStatus } from "../timeline/work-timeline";
import { inDaysText } from "../days";
import { afterSteps, readAfterStage, type AfterRead } from "./after-stage";
import { mentorWorkHr as t } from "./messages.hr";
import styles from "./MentorWorkState.module.css";

export function MentorWorkState({ documentId, role, submitted, submittedAt, receiptHref }: {
  documentId?: string;
  role: "student" | "teacher";
  submitted?: boolean;
  submittedAt?: string;
  receiptHref?: string;
}) {
  // Returning and resubmitting the same revision starts a new read, even if its text is unchanged.
  const work = useMemo(() => ({ documentId, role }), [documentId, role]);
  const scope = useMemo(() => ({ work, submitted }), [work, submitted]);
  const [history, setHistory] = useState<{ scope: typeof scope; page: VersionsPage | null }>();
  const versions = role === "teacher" && history?.scope !== scope ? undefined : history?.page;
  // Keep the open course picker during this work's refresh, never after a failed read or a switch.
  const showStudents = role === "teacher" && history?.scope.work === work && history.page !== null;
  const [milestones, setMilestones] = useState<WorkMilestone[] | null>();
  const [showTimeline, setShowTimeline] = useState(false);
  const [after, setAfter] = useState<AfterRead>();
  useEffect(() => {
    if (!documentId || !submitted) return setAfter(undefined);
    let live = true;
    void readAfterStage(documentId).then((read) => { if (live) setAfter(read); });
    return () => { live = false; };
  }, [documentId, submitted]);
  useEffect(() => {
    if (!documentId) return;
    let live = true;
    void readConsultationVersions(documentId, null).then((page) => { if (live) setHistory({ scope, page }); });
    void readMilestones(documentId).then((read) => { if (live) setMilestones(read); });
    return () => { live = false; };
  }, [documentId, scope]);

  useEffect(() => {
    if (!documentId) return;
    let live = true;
    const off = onWorkMilestonesChanged(documentId, () => {
      void readMilestones(documentId).then((read) => { if (live && read) setMilestones(read); });
    });
    return () => { live = false; off(); };
  }, [documentId]);

  // A confirmed return supersedes earlier submissions, which still belong on the timeline.
  const status = role === "teacher" && submitted === false ? "inProgress" : workStatus(submitted, versions);
  const submission = versions?.versions.find((version) => version.kind === "submission");
  const submissionTime = submission?.savedMinute ?? submittedAt;
  const next = status === "inProgress" ? milestones?.find((milestone) => milestone.state !== "approved") : undefined;
  return <div className={styles.panel}>
    <section className={styles.state} aria-label={t.state}>
      <h3>{t.state}</h3>
      <p role="status"><strong>{t[status]}</strong></p>
      {next && <p>{t.next}: {next.title}{next.dueAt && <>, {t.due} <MentorTime at={next.dueAt} /> ({inDaysText(next.dueAt)})</>}</p>}
    </section>
    <div className={styles.actions}>
      {documentId && <Button tone="quiet" onClick={() => setShowTimeline(true)}>{t.timeline}</Button>}
      {showStudents && <MentoredStudents role={role} />}
    </div>
    <Details summary={t.after} open={status === "submitted"}>
      {status === "submitted" ? <p>{t.submitted}{submissionTime ? <>, <MentorTime at={submissionTime} /></> : submission && `, ${HIDDEN_TIME}`}</p>
        : <p>{status === "inProgress" ? t.afterWaiting : t[status]}</p>}
      {status === "submitted" && after?.kind === "ok" && <AfterStages read={after} />}
      {status === "submitted" && after?.kind === "unavailable" && <p>{t.afterUnavailable}</p>}
      {status === "submitted" && receiptHref && <p><a href={receiptHref}>{t.receipt}</a></p>}
    </Details>
    {documentId && showTimeline && <WorkTimeline documentId={documentId} milestones={milestones}
      firstPage={versions} onClose={() => setShowTimeline(false)} />}
  </div>;
}

function AfterStages({ read }: { read: Extract<AfterRead, { kind: "ok" }> }) {
  return <>
    {read.stage === "none" && <p>{t.afterNone}</p>}
    <ol aria-label={t.after}>
      {afterSteps(read.stage).map((step) => <li key={step.id} data-on={step.on ? "" : undefined}>{t.afterSteps[step.id]}</li>)}
    </ol>
    <p>{read.defenseAt ? <>{t.defense}: <MentorTime at={read.defenseAt} /></> : t.defenseNone}</p>
  </>;
}