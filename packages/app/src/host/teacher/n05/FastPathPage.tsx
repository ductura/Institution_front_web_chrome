"use client";

import { LinkArrow, PanelTabs, RowAction, Select } from "@ductura/ui";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { PrivateNotes } from "./PrivateNotes";
import { useReviewLedger } from "../assignment-card/review-ledger";
import { confirmReview, inspect, type Check } from "./review";
import { createApi } from "../../../../../../src/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { readTeacherCourses, type TeacherCoursesCall } from "../../../../../../src/components/teacher/teacher-courses-read";
// The editor's writing face, by that name.
import "../../submitted/uzor/fontovi.css";
import { ProcessSummaryView } from "../../../../../../src/components/summary/ProcessSummaryView";
import { bySurname, fullName, shownText, textRuns, type FastPathRecord, type FastPathStudent } from "../../../../../../src/components/teacher/fast-path";
import { readFastPath } from "../../../../../../src/components/teacher/fast-path/read";
import { fastPathControlsHr as c } from "../../../../../../src/components/teacher/fast-path/messages.hr";
import { liveWorkHref, SUMMARY_ANCHOR } from "../../../../../../src/components/teacher/LiveWorkFrame";
import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr";
import { nextPath } from "../../../bases";
import { useHost } from "../../context";
import { TeacherPage, useTeacherRead } from "../../pages";
import { TeacherFrame } from "../shell/TeacherPage";
import { fastPathHostText as t } from "./messages.hr";
import { assignmentOf, detailLines, fastPathPath, fastPathRead, fastPathTasks, stateText, type FastPathAnswer } from "./model";

import styles from "./fast.module.css";

const fp = messagesHr.fastPath;

/** N-05 "Brz put" (WEB-2142): the works of the assignment in `?zadatak=`, one after another, read only. */
type Tasks = readonly { value: string; label: string }[];

/** NZ-1: the teacher's assignments for the chooser; null while unread, empty when the read fails or has none. */
function useTasks(): Tasks | null {
  const [tasks, setTasks] = useState<Tasks | null>(null);
  useEffect(() => {
    let live = true;
    void readTeacherCourses(createApi()).catch(() => null).then((read) => {
      if (live) setTasks(read?.kind === "ready" ? fastPathTasks(read.courses, Date.now()) : []);
    });
    return () => {
      live = false;
    };
  }, []);
  return tasks;
}

/**
 * The chooser "Zadatak": choosing only selects, the button "Otvori" opens that assignment's works (as in
 * TaskPicker; WCAG 3.2.2, an arrow key on a closed select must not navigate). The chooser stays mounted
 * across the new read, so the focus stays on it.
 */
function TaskChooser({ tasks, current }: { tasks: Tasks; current: string }) {
  const { base } = useHost();
  const router = useRouter();
  const listed = tasks.some((o) => o.value === current);
  const [chosen, setChosen] = useState(listed ? current : "");
  useEffect(() => {
    setChosen(tasks.some((o) => o.value === current) ? current : "");
  }, [tasks, current]);
  if (tasks.length === 0) return null;
  const open = () => {
    if (chosen !== "" && chosen !== current) router.push(nextPath(base, fastPathPath(chosen)));
  };
  return (
    <form className={styles.chooser} onSubmit={(event) => {
      event.preventDefault();
      open();
    }}>
      <Select label={t.task} value={chosen} options={[...tasks]} placeholder={listed ? undefined : fp.pickAssignment}
        onChange={(event) => setChosen(event.target.value)} />
      <RowAction onClick={open}>{t.open}</RowAction>
    </form>
  );
}

export default function FastPathPage({ read = readFastPath }: { read?: (assignmentId: string) => Promise<FastPathAnswer> }) {
  const params = useSearchParams();
  const asked = assignmentOf(params.get("zadatak"));
  const student = params.get("student");
  const tasks = useTasks();
  // NZ-1: without `?zadatak=` the first assignment of the teacher's courses is shown, with the chooser.
  const assignmentId = asked ?? (tasks?.[0]?.value ?? null);
  if (assignmentId === null) {
    return (
      <TeacherFrame compact align="start" title={t.title} lead={t.lead}>
        <section className="card"><p className="note" role="status">{tasks === null ? t.tasksLoading : fp.pickAssignment}</p></section>
      </TeacherFrame>
    );
  }
  return <AssignmentFastPath student={student} assignmentId={assignmentId} read={read}
    chooser={tasks === null ? null : <TaskChooser tasks={tasks} current={assignmentId} />} />;
}

/** Not keyed by the assignment: another assignment reads anew, but the chooser above keeps its place and focus. */
function AssignmentFastPath({ assignmentId, student, read, chooser }: {
  student: string | null;
  assignmentId: string; read: (id: string) => Promise<FastPathAnswer>; chooser: React.ReactNode;
}) {
  const { base } = useHost();
  const [answer, retry] = useTeacherRead(base, async () => fastPathRead(await read(assignmentId)));
  const shown = useRef(assignmentId);
  useEffect(() => {
    if (shown.current === assignmentId) return;
    shown.current = assignmentId;
    retry();
  }, [assignmentId, retry]);
  return (
    <TeacherPage compact align="start" title={t.title} lead={t.lead} read={answer} retry={retry} unavailable={t.unavailable} retryLabel={t.retry}
      notice={chooser} ready={(students) => <FastPathBody key={assignmentId} assignmentId={assignmentId} student={student} students={students} hrefOf={(path) => appHref(base, path)} />} />
  );
}

/** The roster and the chosen work; an assignment without works says so in the prototype's words. */
export function FastPathBody({ students, hrefOf, assignmentId, student }: { assignmentId?: string; student?: string | null; students: readonly FastPathStudent[]; hrefOf: (path: string) => string }) {
  const sorted = bySurname(students);
  const [chosenId, setChosenId] = useState(student ?? sorted[0]?.id);
  useEffect(() => { if (student) setChosenId(student); }, [student]);
  const [drafts, setDrafts] = useState<Map<string, string>>(() => new Map());
  // Drafts have temporary marks. Submitted work is marked only after server confirmation.
  const [marked, setMarked] = useState<ReadonlySet<string>>(() => new Set());
  const updateMark = useCallback((id: string, value: boolean) => {
    setMarked(previous => {
      if (previous.has(id) === value) return previous;
      const next = new Set(previous);
      if (value) next.add(id); else next.delete(id);
      return next;
    });
  }, []);
  const selected = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const link = selected.current;
    const list = link?.parentElement;
    if (!link || !list) return;
    // Keep the selection visible without moving the page or stealing keyboard focus.
    const offset = link.offsetTop - list.scrollTop;
    if (offset < 0) list.scrollTop = link.offsetTop;
    else if (offset + link.offsetHeight > list.clientHeight) list.scrollTop += offset + link.offsetHeight - list.clientHeight;
  }, [chosenId, students]);
  if (sorted.length === 0) {
    return (
      <section className="card center" aria-labelledby="brz-put-prazno">
        <h2 id="brz-put-prazno">{t.emptyTitle}</h2>
        <p className="note" role="status">{t.emptyText}</p>
      </section>
    );
  }
  // The chosen student stays chosen through a new read while still on the list.
  const index = Math.max(0, sorted.findIndex((s) => s.id === chosenId));
  const current = sorted[index]!;
  const work = liveWorkHref(current.documentId);
  const text = shownText(current);
  const documentId = current.documentId;
  const persistent = assignmentId && current.work === "submitted" && documentId && text;
  const step = (to: FastPathStudent | undefined, label: string, direction: -1 | 1) => (
    <button type="button" className={styles.step} aria-label={label} title={label} aria-disabled={to === undefined ? "true" : undefined}
      onClick={() => to && setChosenId(to.id)}>
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d={direction === -1 ? "M12 5l-5 5 5 5" : "M8 5l5 5-5 5"} />
      </svg>
    </button>
  );
  return (
    <div className={styles.layout}>
      <nav className={styles.roster} aria-label={fp.studentsLabel}>
        <p className="meta">{fp.studentsTitle}</p>
        {sorted.map((s) => (
          <a key={s.id} ref={s.id === current.id ? selected : undefined} href="#brz-put-student" aria-current={s.id === current.id ? "true" : undefined}
            onClick={(event) => { event.preventDefault(); setChosenId(s.id); }}>
            <strong>{fullName(s)}</strong><span data-work={s.work}>{marked.has(s.id) && <em aria-label={t.marked}>✓ </em>}{stateText(s)}</span>
            {/* The arrow keeps its place in every row, so the states stay in one column. */}
            <span className={styles.arrow} aria-hidden="true">{s.id === current.id && <LinkArrow />}</span>
          </a>
        ))}
        <p className="meta">{fp.orderNote}</p>
      </nav>
      <section className={styles.reader} aria-labelledby="brz-put-student">
        <div className={styles.toolbar}>
          {step(sorted[index - 1], t.previous, -1)}
          <div aria-live="polite" aria-atomic="true">
            <h2 id="brz-put-student">{fullName(current)}</h2>
            <span>{index + 1} / {sorted.length}</span>
          </div>
          {step(sorted[index + 1], t.next, 1)}
        </div>
        {/* The main action is the work itself; the mark beside it is text. */}
        <div className={styles.actions}>
          {work && <a className={styles.openWork} href={hrefOf(work)}>{fp.openWork}</a>}
          {persistent && assignmentId ? <Review key={documentId} assignmentId={assignmentId} student={current} update={updateMark} />
            : text && <button className={styles.mark} type="button" aria-pressed={marked.has(current.id)}
            onClick={() => updateMark(current.id, !marked.has(current.id))} aria-describedby="brz-put-note">
            {marked.has(current.id) ? t.marked : t.mark}<LinkArrow />
          </button>}
        </div>
        {!persistent && text && <p className={styles.note} id="brz-put-note">{t.note}</p>}
        {current.record ? <Work student={current} record={current.record} summaryHref={work && hrefOf(`${work}#${SUMMARY_ANCHOR}`)} />
          : <p className="note" role="status">{text ? t.recordUnreadable : current.recordUnavailable ? messagesHr.summaryCard.unavailable : t.notStarted}</p>}
        {!current.record && text && <WrittenText student={current} blocks={text} />}
        {assignmentId && documentId && (current.record || current.recordUnavailable) && <PrivateNotes key={documentId} documentId={documentId}
          draft={drafts.get(documentId) ?? ""} change={value => setDrafts(old => {
            const next = new Map(old);
            if (value) next.set(documentId, value);
            else if (old.get(documentId) === drafts.get(documentId)) next.delete(documentId);
            return next;
          })} />}
      </section>
    </div>
  );
}

function WrittenText({ student, blocks }: { student: FastPathStudent; blocks: FastPathRecord["blocks"] }) {
  return (
    <>
    <p className={styles.byline}>{fp.textLabel}, {fullName(student)}</p>
    <article data-submitted-text="" className={styles.document} aria-label={fp.textLabel}>
      {textRuns(blocks).map((run, i) => {
        if (run.kind === "heading") return <h3 key={i}>{run.texts[0]}</h3>;
        if (run.kind === "bulletItem") return <ul key={i}>{run.texts.map((s, j) => <li key={j}>{s}</li>)}</ul>;
        if (run.kind === "quote") return <blockquote key={i}>{run.texts.map((s, j) => <p key={j}>{s}</p>)}</blockquote>;
        return <p key={i}>{run.texts[0]}</p>;
      })}
    </article>
    </>
  );
}

function Work({ student, record, summaryHref }: { student: FastPathStudent; record: FastPathRecord; summaryHref: string | null }) {
  // The shared tabs (Daniel 4 Dec 2026): the open tab's pill slides, as everywhere else in the app.
  const summary = (
    <div style={{ display: "grid", gap: 12 }}>
      <ProcessSummaryView summary={record.summary} />
      {summaryHref && <a href={summaryHref}>{c.openSummary}<LinkArrow /></a>}
    </div>
  );
  return (
    <>
      <details className={styles.facts}>
        <summary>{stateText(student)}, {t.details}</summary>
        {detailLines(student, record).map((line) => (
        <div key={line.key} className="sb-kv"><span>{line.label}</span><b data-line={line.key}>{line.value}</b></div>
        ))}
      </details>
      <PanelTabs label={fp.viewLabel} tabs={[
        { id: "text", label: fp.views.text, content: <WrittenText student={student} blocks={record.blocks} /> },
        { id: "summary", label: fp.views.summary, content: summary },
      ]} />
    </>
  );
}

function Review({ assignmentId, student, update }: {
  assignmentId: string; student: FastPathStudent; update: (id: string, value: boolean) => void;
}) {
  const ledger = useReviewLedger();
  const [check, setCheck] = useState<Check | "loading" | "saving">("loading");
  const [retry, refresh] = useState(0);
  const live = useRef(false);
  const id = student.documentId!;
  const record = useCallback((result: Check) => {
    if (typeof result === "object") ledger?.remember(id, result.reviewedAt ? result.revision : null, result.reviewedAt);
    if (!live.current) return;
    update(student.id, typeof result === "object" && !!result.reviewedAt);
    setCheck(result);
  }, [id, ledger, student.id, update]);
  useEffect(() => {
    let active = true;
    live.current = true;
    setCheck("loading");
    void inspect(id).then(result => { if (active) record(result); });
    return () => { live.current = false; active = false; };
  }, [id, record, retry]);
  const done = typeof check === "object" && !!check.reviewedAt;
  const action = () => {
    if (check === "unavailable") { refresh(n => n + 1); return; }
    if (typeof check !== "object" || done) return;
    setCheck("saving");
    void confirmReview(assignmentId, student, check.revision, () => live.current).then(record);
  };
  return <button type="button" className={styles.mark} aria-pressed={done} onClick={action}
    disabled={done || check === "loading" || check === "saving" || check === "stale"}>
    {check === "loading" ? "Provjera oznake…" : check === "saving" ? "Spremanje…" :
      check === "stale" ? "Rad se promijenio. Ponovno otvorite zadatak." :
      check === "unavailable" ? "Provjeri oznaku ponovno" : done ? t.marked : t.mark}
    {!done && (check === "unavailable" || typeof check === "object") && <LinkArrow />}
  </button>;
}
