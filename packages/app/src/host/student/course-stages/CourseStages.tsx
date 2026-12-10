"use client";

// FUN-ETAPE-PREDAJA-WEB (FUN2-P1): the student's stages of the works of course assignments, mounted on "Moji radovi":
// the state of each stage, the teacher's note after a return, and "Predaj etapu" for a stage not sent yet or returned.
// The teacher's side (approve, return for revision) is the section "Međurokovi" of the teacher's work view.
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Card, PageState } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { maySubmit, submitMilestone, type StudentMilestone } from "../../../../../../src/client/milestone-submit";
import { appHref } from "../../../../../../src/components/shell/nav";
import { dueText } from "../../teacher/work-milestones/model";
import { useHost } from "../../context";
import { courseStagesText as t } from "./messages.hr";
import { StageVersions, WorkVersions } from "../../shared/milestone-versions/StageVersions";
import { readCourseStages, type StagesView } from "./read";
import css from "../works-blocks.module.css";

type Notice = keyof typeof t.notices;
type Submit = (workId: string, milestoneId: string) => ReturnType<typeof submitMilestone>;

function Stage({ item, busy, onSubmit }: { item: StudentMilestone; busy: boolean; onSubmit: (id: string) => void }) {
  const due = dueText(item.dueAt);
  const revisionDue = dueText(item.revisionDueAt);
  const submitted = dueText(item.submittedAt);
  const approved = dueText(item.approvedAt);
  const visible = busy ? t.submitting : item.state === "revision_requested" ? t.resubmit : t.submit;
  return (
    <li data-testid={`course-stage-${item.id}`} className={css.stage}>
      <h4>{item.title}</h4>
      <p className={css.state}>{t.states[item.state]}</p>
      {item.description !== "" ? <p>{item.description}</p> : null}
      <p>{t.due}: {due ?? t.noDue}</p>
      {item.state === "submitted" && submitted !== null ? <p>{t.submittedAt}: {submitted}</p> : null}
      {item.state === "approved" && approved !== null ? <p>{t.approvedAt}: {approved}</p> : null}
      {item.state === "revision_requested" ? (
        <>
          {item.revisionComment !== null && item.revisionComment !== "" ? <p>{t.revisionComment}: {item.revisionComment}</p> : null}
          {revisionDue !== null ? <p>{t.revisionDue}: {revisionDue}</p> : null}
        </>
      ) : null}
      {maySubmit(item) ? (
        <Button busy={busy} aria-label={t.submitFor(visible, item.title)} onClick={() => onSubmit(item.id)}>
          {visible}
        </Button>
      ) : null}
      <StageVersions milestoneId={item.id} stage={item.title} />
    </li>
  );
}

/** `here` is the path of the page: after sign-in the student comes back there. `read` and `submit` stand in for the client in tests. */
export default function CourseStages({ here, read = readCourseStages, submit }: { here: string; read?: typeof readCourseStages; submit?: Submit }) {
  const { base } = useHost();
  const [view, setView] = useState<StagesView | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  // A ref, not the state: two clicks in the same tick must send one request.
  const sending = useRef(false);

  useEffect(() => {
    let active = true;
    setView(null);
    void read(createApi()).then((next) => { if (active) setView(next); });
    return () => { active = false; };
  }, [attempt, read]);
  useEffect(() => { if (view?.kind === "signedOut") goToSignIn(appHref(base, here)); }, [view, base, here]);
  // A 401 on a work's versions ends the session for the whole page, as the page's own read does.
  const versionsSessionEnded = useCallback(() => setView({ kind: "signedOut" }), []);

  const send = (workId: string, milestoneId: string) => {
    if (sending.current) return;
    sending.current = true;
    setBusyId(milestoneId);
    setNotice(null);
    void (submit ? submit(workId, milestoneId) : submitMilestone(workId, milestoneId)).then((result) => {
      sending.current = false;
      setBusyId(null);
      if (result.kind === "session-expired") { setNotice("sessionExpired"); setView({ kind: "signedOut" }); return; }
      setNotice(result.kind === "saved" ? "saved" : result.kind === "promijenjeno" ? "changed" : "unknown");
      // Every outcome but a certain "saved" is read again: the write may be recorded, so the screen shows the server's state.
      setAttempt((n) => n + 1);
    });
  };

  return (
    <section aria-labelledby="course-stages-title" className={css.section}>
      <h2 id="course-stages-title">{t.title}</h2>
      <p className={css.lede}>{t.lead}</p>
      {view === null ? <PageState kind="loading" label={t.loading} lines={2} /> : null}
      {view?.kind === "empty" ? <PageState kind="empty" text={t.empty} /> : null}
      {view?.kind === "signedOut" ? <p role="alert" className={css.notice}>{t.signedOut}</p> : null}
      {view?.kind === "unavailable" ? <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={() => setAttempt((x) => x + 1)} /> : null}
      {notice !== null ? <p role={notice === "saved" ? "status" : "alert"} className={css.notice}>{t.notices[notice]}</p> : null}
      {view?.kind === "ready" ? (
        <ul className={css.list}>
          {view.works.map((work) => (
            <li key={work.workId}>
              <Card title={work.title}>
                <p className={css.course}>{work.courseName}</p>
                <WorkVersions documentId={work.workId} student onSessionEnd={versionsSessionEnded}>
                  <ul aria-label={t.workLabel(work.title)} className={css.stages}>
                    {work.milestones.map((item) => <Stage key={item.id} item={item} busy={busyId === item.id} onSubmit={(id) => send(work.workId, id)} />)}
                  </ul>
                </WorkVersions>
              </Card>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
