"use client";

// FUN-ETAPE-PREDAJA-WEB (FUN2-P1): the student's stages of the works of course assignments, mounted on "Moji radovi":
// the state of each stage, the teacher's note after a return, and "Predaj etapu" for a stage not sent yet or returned.
// The teacher's side (approve, return for revision) is the section "Međurokovi" of the teacher's work view.
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, type RailIconName } from "@ductura/ui";
// The Lucide set of the rail, as InstitutionLoading takes the mark: the app's icon library changes in a PR of its own.
import { RailIcon } from "../../../../../ui/src/components/side-shell/rail-icons";

import { createApi, goToSignIn } from "@/client/api";
import { maySubmit, submitMilestone, type StudentMilestone } from "../../../../../../src/client/milestone-submit";
import { appHref } from "../../../../../../src/components/shell/nav";
import { dueText } from "../../shared/milestone-due";
import { protoDateTime, shortDate } from "../home/format";
import { useHost } from "../../context";
import { LoadAlert } from "../../states/States";
import { courseStagesText as t } from "./messages.hr";
import { StageVersions, WorkVersions } from "../../shared/milestone-versions/StageVersions";
import { readCourseStages, type StageWork, type StagesView } from "./read";
import css from "../works-blocks.module.css";

type Notice = keyof typeof t.notices;
type Submit = (workId: string, milestoneId: string) => ReturnType<typeof submitMilestone>;

/** The mark of a stage: its number while it waits for the student, a shape once it is with the teacher or done. */
const MARK: Partial<Record<StudentMilestone["state"], RailIconName>> = { submitted: "hourglass", revision_requested: "revise", approved: "check" };

/**
 * DIZ-POPIS-RADOVI (Daniel 12. 12., "sve mora biti identično cijelo vrijeme"): every stage is the same row with the
 * same slots, in the same order: the mark, the title with its day and state, then the files and "Predaj etapu" on one
 * line, always in the same place. A slot with nothing in it keeps its room, so nothing moves from stage to stage. What
 * only some stages have (the teacher's note, the revision deadline) comes last, under the row, never between the slots.
 * The state is the mark's shape and a word, never colour alone. The versions of a stage open under the row.
 */
function Stage({ item, index, current, busy, onSubmit }: { item: StudentMilestone; index: number; current: boolean; busy: boolean; onSubmit: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  // Once opened, the files stay mounted while the panel is hidden: an upload under way keeps its answer and preview.
  const [opened, setOpened] = useState(false);
  const when = (iso: string | null) => (iso === null || dueText(iso) === null ? null : protoDateTime(iso));
  const due = when(item.dueAt);
  const revisionDue = when(item.revisionDueAt);
  const submitted = when(item.submittedAt);
  const approved = when(item.approvedAt);
  const visible = busy ? t.submitting : item.state === "revision_requested" ? t.resubmit : t.submit;
  const day = item.dueAt === null || due === null ? null : shortDate(item.dueAt);
  const mark = MARK[item.state];
  const note = item.state === "revision_requested" && item.revisionComment !== null && item.revisionComment !== "" ? item.revisionComment : null;
  const panel = `stage-files-${item.id}`;
  return (
    <li data-testid={`course-stage-${item.id}`} className={css.step} data-state={item.state} data-current={current ? "" : undefined}>
      <span className={css.mark} aria-hidden="true">{mark === undefined ? index + 1 : <RailIcon name={mark} />}</span>
      <div className={css.head}>
        <h3>{item.title}</h3>
        <p className={css.meta}>
          <span className="visually-hidden">{due === null ? t.noDue : `${t.due} ${due}`}</span>
          {day === null ? null : <span aria-hidden="true" className={css.day}>{day}</span>}
          <span className={css.word}>{t.states[item.state]}</span>
        </p>
        {item.state === "submitted" && submitted !== null ? <p className="visually-hidden">{`${t.submittedAt} ${submitted}`}</p> : null}
        {item.state === "approved" && approved !== null ? <p className="visually-hidden">{`${t.approvedAt} ${approved}`}</p> : null}
      </div>
      <div className={css.actions}>
        <button type="button" className={css.filesButton} aria-expanded={open} aria-controls={panel} title={t.files} onClick={() => { setOpened(true); setOpen((o) => !o); }}>
          <span className="visually-hidden">{`${t.files}: ${item.title}`}</span>
          <RailIcon name="files" />
        </button>
        <span className={css.submitSlot}>
          {maySubmit(item) ? (
            <Button tone="secondary" busy={busy} aria-label={t.submitFor(visible, item.title)} onClick={() => onSubmit(item.id)}>
              {visible}
            </Button>
          ) : null}
        </span>
      </div>
      {item.description !== "" || note !== null || (item.state === "revision_requested" && revisionDue !== null) ? (
        <div className={css.extra}>
          {item.description !== "" ? <p className={css.about}>{item.description}</p> : null}
          {note !== null ? <p className={css.note}><span className={css.noteLabel}>{t.revisionComment}:</span> {note}</p> : null}
          {item.state === "revision_requested" && revisionDue !== null ? <p className={css.about}>{`${t.revisionDue} ${revisionDue}`}</p> : null}
        </div>
      ) : null}
      <div id={panel} className={css.files} hidden={!open}>
        {opened ? <StageVersions milestoneId={item.id} stage={item.title} level={4} /> : null}
      </div>
    </li>
  );
}

export type CourseStagesRead = {
  readonly view: StagesView | null;
  /** The read runs again after "Pokušaj ponovno"; a read after "Predaj etapu" is not one. */
  readonly again: boolean;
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
  const [asked, setAsked] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  // A ref, not the state: two clicks in the same tick must send one request.
  const sending = useRef(false);

  useEffect(() => {
    let active = true;
    setView(null);
    void read(createApi()).then((next) => { if (active) { setView(next); setAsked(false); } });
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

  const retry = useCallback(() => { setAsked(true); setAttempt((x) => x + 1); }, []);
  return { view, again: asked && view === null, retry, busyId, notice, send, versionsSessionEnded };
}

/** The stages of one work, inside its card: one line each, the versions of the stage under it. */
export function WorkStages({ work, stages }: { work: StageWork; stages: CourseStagesRead }) {
  // The current stage is the first one not approved.
  const first = work.milestones.findIndex((m) => m.state !== "approved");
  return (
    <WorkVersions documentId={work.workId} student onSessionEnd={stages.versionsSessionEnded}>
      <ol aria-label={t.workLabel(work.title)} className={css.track}>
        {work.milestones.map((item, i) => (
          <Stage key={item.id} item={item} index={i} current={i === first} busy={stages.busyId === item.id} onSubmit={(id) => stages.send(work.workId, id)} />
        ))}
      </ol>
    </WorkVersions>
  );
}

/** What the page says about the stages once, beside them: a read that did not answer and the outcome of "Predaj etapu". */
export function StagesStatus({ stages }: { stages: CourseStagesRead }) {
  const { view, again, notice } = stages;
  return (
    <>
      {view === null && !again ? <p role="status" className="visually-hidden">{t.loading}</p> : null}
      {view?.kind === "signedOut" ? <p role="alert" className={css.notice}>{t.signedOut}</p> : null}
      {view?.kind === "unavailable" || again ? <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: stages.retry, busy: again ? t.loading : undefined }} /> : null}
      {notice !== null ? <p role={notice === "saved" ? "status" : "alert"} className={css.notice}>{t.notices[notice]}</p> : null}
    </>
  );
}
