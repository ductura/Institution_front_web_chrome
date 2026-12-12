"use client";

// FUN-ETAPE-PREDAJA-WEB (FUN2-P1): the student's stages of the works of course assignments, mounted on "Moji radovi":
// the state of each stage, the teacher's note after a return, and "Predaj etapu" for a stage not sent yet or returned.
// The teacher's side (approve, return for revision) is the section "Međurokovi" of the teacher's work view.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Button, PageState } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { maySubmit, submitMilestone, type StudentMilestone } from "../../../../../../src/client/milestone-submit";
import { appHref } from "../../../../../../src/components/shell/nav";
import { dueText } from "../../teacher/work-milestones/model";
import { protoDateTime, shortDate } from "../home/format";
import { useHost } from "../../context";
import { courseStagesText as t } from "./messages.hr";
import { StageVersions, WorkVersions } from "../../shared/milestone-versions/StageVersions";
import { readCourseStages, type StageWork, type StagesView } from "./read";
import css from "../works-blocks.module.css";

type Notice = keyof typeof t.notices;
type Submit = (workId: string, milestoneId: string) => ReturnType<typeof submitMilestone>;

/**
 * DIZ-POPIS-RADOVI (Daniel 12. 12., "manje teksta, više vizualnog"): a stage is a step on the work's track. Its state is
 * the shape of its mark (empty: not sent; half: waiting for the teacher; full with a tick: approved; broken ring:
 * returned), never colour alone; the state word stays for screen readers and is written out only where something is
 * asked of the student (the current step and a returned one). The day is short ("1. 12."); the full dates stay readable
 * to screen readers. The versions of a stage fold under "Datoteke".
 */
function Stage({ item, current, busy, onSubmit }: { item: StudentMilestone; current: boolean; busy: boolean; onSubmit: (id: string) => void }) {
  const when = (iso: string | null) => (iso === null || dueText(iso) === null ? null : protoDateTime(iso));
  const due = when(item.dueAt);
  const revisionDue = when(item.revisionDueAt);
  const submitted = when(item.submittedAt);
  const approved = when(item.approvedAt);
  const visible = busy ? t.submitting : item.state === "revision_requested" ? t.resubmit : t.submit;
  const day = item.dueAt === null || due === null ? null : shortDate(item.dueAt);
  const spoken = current || item.state === "revision_requested";
  return (
    <li data-testid={`course-stage-${item.id}`} className={css.step} data-state={item.state} data-current={current ? "" : undefined}>
      <span className={css.mark} aria-hidden="true" />
      <h3>{item.title}</h3>
      <p className={css.day}>
        <span className="visually-hidden">{due === null ? t.noDue : `${t.due} ${due}`}</span>
        <span aria-hidden="true">{day ?? "–"}</span>
      </p>
      <p className={spoken ? css.word : "visually-hidden"}>{t.states[item.state]}</p>
      {item.description !== "" ? <p className={css.about}>{item.description}</p> : null}
      {item.state === "submitted" && submitted !== null ? <p className="visually-hidden">{`${t.submittedAt} ${submitted}`}</p> : null}
      {item.state === "approved" && approved !== null ? <p className="visually-hidden">{`${t.approvedAt} ${approved}`}</p> : null}
      {item.state === "revision_requested" ? (
        <>
          {item.revisionComment !== null && item.revisionComment !== "" ? <p className={css.note}>{t.revisionComment}: {item.revisionComment}</p> : null}
          {revisionDue !== null ? <p className={css.about}>{`${t.revisionDue} ${revisionDue}`}</p> : null}
        </>
      ) : null}
      {maySubmit(item) ? (
        <Button tone="secondary" busy={busy} aria-label={t.submitFor(visible, item.title)} onClick={() => onSubmit(item.id)}>
          {visible}
        </Button>
      ) : null}
      <details className={css.files}>
        <summary title={t.files}>
          <span className="visually-hidden">{`${t.files}: ${item.title}`}</span>
          <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16"><path d="M4 1.5h5.5L12 4v10.5H4zM9.5 1.5V4H12M6 7.5h4M6 10h4" /></svg>
        </summary>
        <StageVersions milestoneId={item.id} stage={item.title} level={4} />
      </details>
    </li>
  );
}

export type CourseStagesRead = {
  readonly view: StagesView | null;
  readonly retry: () => void;
  readonly busyId: string | null;
  readonly notice: Notice | null;
  readonly send: (workId: string, milestoneId: string) => void;
  readonly versionsSessionEnded: () => void;
};

/**
 * The stages of the student's works, read once for "Moji radovi" (DIZ-POPIS-RADOVI: each work's stages sit in its own card).
 * `here` is the path of the page: after sign-in the student comes back there. `read` and `submit` stand in for the client in tests.
 */
export function useCourseStages({ here, read = readCourseStages, submit }: { here: string; read?: typeof readCourseStages; submit?: Submit }): CourseStagesRead {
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

  const retry = useCallback(() => setAttempt((x) => x + 1), []);
  return { view, retry, busyId, notice, send, versionsSessionEnded };
}

/** The stages of one work, inside its card: one line each, the versions of the stage under it. */
export function WorkStages({ work, stages }: { work: StageWork; stages: CourseStagesRead }) {
  // The current step is the first one not approved; the track is drawn full up to it.
  const n = work.milestones.length;
  const first = work.milestones.findIndex((m) => m.state !== "approved");
  const at = first === -1 ? n - 1 : first;
  const track = { "--n": n, "--done": n < 2 ? 0 : (first === -1 ? n - 1 : first) / (n - 1) } as CSSProperties;
  return (
    <WorkVersions documentId={work.workId} student onSessionEnd={stages.versionsSessionEnded}>
      <ul aria-label={t.workLabel(work.title)} className={css.track} style={track}>
        {work.milestones.map((item, i) => (
          <Stage key={item.id} item={item} current={first !== -1 && i === at} busy={stages.busyId === item.id} onSubmit={(id) => stages.send(work.workId, id)} />
        ))}
      </ul>
    </WorkVersions>
  );
}

/** What the page says about the stages once, above the cards: a read that did not answer and the outcome of "Predaj etapu". */
export function StagesStatus({ stages }: { stages: CourseStagesRead }) {
  const { view, notice } = stages;
  return (
    <>
      {view === null ? <p role="status" className={css.notice}>{t.loading}</p> : null}
      {view?.kind === "signedOut" ? <p role="alert" className={css.notice}>{t.signedOut}</p> : null}
      {view?.kind === "unavailable" ? <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={stages.retry} /> : null}
      {notice !== null ? <p role={notice === "saved" ? "status" : "alert"} className={css.notice}>{t.notices[notice]}</p> : null}
    </>
  );
}
