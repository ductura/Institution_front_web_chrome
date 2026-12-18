"use client";

import { Grouped } from "../../shared/Grouped";
import { useReturnState } from "../../shared/return-state";
import {
  Button, Dialog, LinkArrow, PracticeBadge, SegmentedControl, Select, TaskCard, TaskCardLink, TaskCardList, TaskGroupHead, TextField, ToastRegion,
  hrCount, timeLeftOf, useToasts, type TimeLeftLabels,
} from "@ductura/ui";
import { useRouter, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { createApi, goToSignIn } from "../../../../../../src/client/api";
import type { TeachingTeamView } from "../../../../../../src/client/teaching-team";
import { appHref } from "../../../../../../src/components/shell/nav";
import { codeOutcome } from "../../../../../../src/components/teacher/kolegiji/course-codes";
import { newAssignmentHref } from "../../../../../../src/components/teacher/links";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { useHost } from "../../context";
import { courseSlot } from "../../student/home/desk";
import { leafDate, rowClock } from "../../student/home/format";
import { homeText } from "../../student/home/messages.hr";
import { Leaf, Num } from "../../student/home/TasksDesk";
import desk from "../../student/home/TasksDesk.module.css";
import page from "../../student/courses/coursePage.module.css";
import { readTeam } from "../teaching-team/team-read";
import { followUp, openRevisions } from "../assignment-facts/read";
import { canRevoke, chosenInstant, codeStateOf, codeStateText, firstValidUntil, revocationOf, type CodeState } from "./code-state";
import { assignmentCardMessages as t } from "./messages.hr";
import {
  byNextDeadline, courseOverviewPath, coursePagePath, dueText, enrolledText, nextDeadline, pickedPath, roleOf, taskOptions, taskPaths,
  type CardRole, type TaskPick,
} from "./model";
import { usePractice } from "./practice";
import styles from "./AssignmentCards.module.css";

type Failure = keyof typeof t.errors;

/** The role and the people of one course from the teaching-team view; null while unread or when it failed. */
function useTeam(courseId: string): { view: TeachingTeamView | null; done: boolean } {
  const [state, setState] = useState<{ view: TeachingTeamView | null; done: boolean }>({ view: null, done: false });
  useEffect(() => {
    let live = true;
    void readTeam(courseId).then((answer) => {
      if (live) setState({ view: answer.kind === "ready" ? answer.view : null, done: true });
    });
    return () => {
      live = false;
    };
  }, [courseId]);
  return state;
}

/** NAS-12: "Dorada: n otvorenih" from teacher.assignment-follow-up.get; "nedostupno" while unread or when it failed. */
function useOpenRevisions(assignmentId: string): { done: boolean; count: number | null } {
  const [state, setState] = useState<{ done: boolean; count: number | null }>({ done: false, count: null });
  useEffect(() => {
    let live = true;
    void followUp(createApi(), assignmentId).then((read) => {
      if (live) setState({ done: true, count: openRevisions(read) });
    });
    return () => { live = false; };
  }, [assignmentId]);
  return state;
}

/** One fact of the course, as on the student's course page (`coursePage.module.css` `.facts`). */
function Field({ name, children }: { name: string; children: string }) {
  return <div><dt>{name}</dt><dd>{children}</dd></div>;
}

/** The caller's role in the card being drawn, for the task entries inside it (NZ-1). */
const CardRoleContext = createContext<CardRole>("unknown");

/**
 * NZ-1: the entries of one assignment, each a page of the host: Predaje, Uredi (nova verzija), Kopiraj zadatak,
 * Produljenje and Izvoz. Brz put kroz radove (with `?zadatak=`) is the card's own link (`AssignmentTaskCard`).
 * A collaborator reads and comments only (INVENTAR §7 t. 5), so the entries that write are not offered to them;
 * the server decides the rest.
 */
export function TaskActions({ assignment, inRow = false }: {
  assignment: { readonly id: string; readonly title: string };
  /** In a list row the row itself already links to the submissions: the entry is not repeated, and the entries take the row's link look. */
  inRow?: boolean;
}) {
  const { base } = useHost();
  const role = useContext(CardRoleContext);
  const paths = taskPaths(assignment.id);
  // Only a known holder: while the team view is unread (or failed), no entry that writes is offered.
  const writes = role === "holder";
  const link = (path: string, label: string) => (
    <a className={desk.open} href={appHref(base, path)} aria-label={`${label}: ${assignment.title}`}>{label}<LinkArrow /></a>
  );
  const revisions = useOpenRevisions(assignment.id);
  return (
    <>
    {revisions.done ? <p className={styles.rowFact}>{t.openRevisions(revisions.count)}</p> : null}
    {inRow && !writes ? null : <div className={styles.rowActs} role="group" aria-label={`${t.taskActions}: ${assignment.title}`}>
      {inRow ? null : link(paths.submissions, t.submissions)}
      {writes ? link(paths.edit, t.edit) : null}
      {writes ? link(paths.copy, t.copy) : null}
      {writes ? link(paths.extension, t.taskExtension) : null}
      {writes ? link(paths.merlin, t.taskMerlin) : null}
    </div>}
    </>
  );
}

const timeLabels: TimeLeftLabels = {
  days: (days) => homeText.timeLeft.replace("{n}", hrCount(days, homeText.dayForms)),
  hours: (hours, minutes) => homeText.timeLeftHours.replace("{h}", String(hours)).replace("{m}", String(minutes)),
};

/**
 * Daniel 8. 12.: one assignment as the card of the student's "Moji zadaci": the deadline's leaf, the title and
 * its deadline, the one link "Brz put kroz radove" with the time left, and the facts and the entries behind
 * the chevron (`children`, then `TaskActions`).
 */
export function AssignmentTaskCard({ course, assignment, practice, children }: {
  course: TeacherCourse; assignment: TeacherCourse["assignments"][number];
  practice: Parameters<typeof PracticeBadge>[0]["practice"]; children?: ReactNode;
}) {
  const { base } = useHost();
  const now = Date.now();
  const passed = Date.parse(assignment.dueAt) < now;
  const time = timeLeftOf(assignment.dueAt, now, timeLabels);
  const tone = passed ? "late" : time?.near ? "near" : undefined;
  const date = leafDate(assignment.dueAt);
  const id = `zadatak-${assignment.id}`;
  return (
    <TaskCard as="li" slot={courseSlot(course.name)} title={assignment.title} time={time}
      leaf={date ? { day: date.day, month: homeText.monthsShort[date.month - 1] ?? "", tone } : null}
      metaId={`${id}-rok`}
      meta={<>
        <span data-tone={tone}>{t.due} {dueText(assignment.dueAt)}{passed ? `, ${t.deadlinePassed}` : ""}</span>
        <PracticeBadge practice={practice} />
      </>}
      action={<TaskCardLink href={appHref(base, taskPaths(assignment.id).fastPath)} aria-label={`${t.fastPath}: ${assignment.title}`}
        aria-describedby={`${id}-rok`}>{t.fastPath}</TaskCardLink>}
      details={<>{children}<TaskActions assignment={assignment} /></>}
      detailsLabel={`${t.detailsFor}: ${assignment.title}`} detailsId={`${id}-pojedinosti`} />
  );
}

/** The card's own task list (the cards with the entries only), used when no task facts are passed in. */
function CardTasks({ course }: { course: TeacherCourse }) {
  const practice = usePractice(course.assignments);
  return (
    <TaskCardList>
      {course.assignments.map((assignment) => (
        <AssignmentTaskCard key={assignment.id} course={course} assignment={assignment} practice={practice.get(assignment.id)} />
      ))}
    </TaskCardList>
  );
}

/**
 * NZ-2: "Produljenje roka…" and "Izvoz za Merlin…" ask which assignment of the course; every assignment is
 * offered, one whose deadline has passed too (Daniel, NF-4 odluka 5). "Nastavi" is a link to that page.
 */
function TaskPicker({ course, pick, onClose }: { course: TeacherCourse; pick: TaskPick | null; onClose: () => void }) {
  const { base } = useHost();
  const [chosen, setChosen] = useState("");
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setChosen("");
    setTried(false);
  }, [pick]);
  const path = pick === null ? null : pickedPath(course, pick, chosen);
  const selected = course.assignments.find((task) => task.id === chosen);
  return (
    <Dialog open={pick !== null} title={pick === null ? "" : t.pickTitle[pick]} onClose={onClose}
      actions={<>
        {path === null ? <Button onClick={() => setTried(true)}>{t.pickGo}</Button>
          : <a className="btn" href={appHref(base, path)}>{t.pickGo}<LinkArrow /></a>}
        <Button tone="secondary" onClick={onClose}>{t.cancel}</Button>
      </>}>
      {pick === null ? null : <p className="note">{t.pickLead[pick]}</p>}
      <Select label={t.pickLabel} placeholder={t.pickPlaceholder} value={chosen} options={taskOptions(course, Date.now())}
        error={tried && path === null ? t.pickNone : undefined}
        onChange={(event) => { setChosen(event.target.value); setTried(false); }} />
      {path !== null && selected && (
        <p className={`meta ${styles.selectedTask}`} data-selected-task>
          {selected.title}, {t.due.toLowerCase()} {dueText(selected.dueAt)}
        </p>
      )}
    </Dialog>
  );
}

/** "Novi kolegij i zadatak": the head's action when there are courses, the card's when there are none. */
export function NewCourseLink() {
  const { base } = useHost();
  return <div className="acts"><a className="btn" href={appHref(base, "/nastavnik/zadatak/novi")}>{t.newCourse}<LinkArrow /></a></div>;
}

// Grouped keeps collapsed groups mounted. Mount the team read only while
// visible so reopening never reuses a previous enrolment count.
function CourseEnrollment({ courseId }: { courseId: string }) {
  const team = useTeam(courseId);
  const enrolled = team.done ? enrolledText(team.view) : null;
  return enrolled ? <span>{enrolled}</span> : null;
}

type CoursesView = "all" | "soon" | "quiet";

/** The views of the list: all, those with a deadline still to come, and those without one; each with its count. */
export function courseViews(courses: readonly Pick<TeacherCourse, "assignments">[], now: number): { counts: Record<CoursesView, number>; matches: (course: Pick<TeacherCourse, "assignments">, view: CoursesView) => boolean } {
  const soon = (course: Pick<TeacherCourse, "assignments">) => nextDeadline(course, now) !== null;
  return {
    counts: { all: courses.length, soon: courses.filter(soon).length, quiet: courses.filter((c) => !soon(c)).length },
    matches: (course, view) => view === "all" || (view === "soon") === soon(course),
  };
}

/** One course card (N-01): role, enrolled, code state, next deadline, the buttons and the tasks. */
export function AssignmentCard({ course, here, onIssued, onRevoked, extra, tasks, askCode = false, head = true }: {
  course: TeacherCourse; here: string; onIssued: () => void; onRevoked: (text: string) => void; extra?: React.ReactNode;
  /** The course's group head; the course page has the name as its h1 instead. */
  head?: boolean;
  /** The tasks with their facts (WEB-2145); without it, title and deadline only. */
  tasks?: React.ReactNode;
  /** NZ-1: `?kod=<courseId>` (from the empty N-04 "Izdaj novi kod") opens dk-h once the holder is known. */
  askCode?: boolean;
}) {
  const { base } = useHost();
  const team = useTeam(course.id);
  const role: CardRole = roleOf(team.view);
  const [codeState, setCodeState] = useState<CodeState | null>(null);
  const [until, setUntil] = useState(() => firstValidUntil(Date.now()));
  const [untilInvalid, setUntilInvalid] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pick, setPick] = useState<TaskPick | null>(null);
  const next = nextDeadline(course, Date.now());
  const hasTasks = course.assignments.length > 0;
  const asked = useRef(false);
  // NZ-13: only the holder issues and revokes, so only the holder reads the state of the code.
  useEffect(() => {
    if (role !== "holder") return;
    let live = true;
    void createApi()("institution.enrollment-code-state.get", { params: { courseId: course.id }, query: undefined, body: undefined })
      .catch(() => ({ ok: false, status: 0, code: "unexpected" }) as const)
      .then((answer) => { if (live) setCodeState((now) => now ?? codeStateOf(answer, Date.now())); });
    return () => { live = false; };
  }, [role, course.id]);
  useEffect(() => {
    if (!askCode || asked.current || role !== "holder") return;
    asked.current = true;
    setOpen(true);
  }, [askCode, role]);
  const id = `kolegij-${course.id}`;
  const link = (path: string) => appHref(base, path);

  function close() {
    if (busy) return;
    setOpen(false);
    setFailure(null);
    setUntilInvalid(false);
  }

  async function issue() {
    const chosen = chosenInstant(until, Date.now());
    if (busy) return;
    if (!chosen.ok) return setUntilInvalid(true);
    const validUntil = chosen.instant;
    setBusy(true);
    setFailure(null);
    const answer = await createApi()("institution.enrollment-code.post", {
      params: { courseId: course.id }, query: undefined, body: { validUntil },
    }).catch(() => ({ ok: false, status: 0, code: "unexpected" }) as const);
    setBusy(false);
    const outcome = codeOutcome(answer);
    if (outcome.kind === "signedOut") return goToSignIn(here);
    if (outcome.kind === "issued") {
      setCode(outcome.code);
      setCopied(null);
      setCodeState({ kind: "valid", validUntil });
      setOpen(false);
      onIssued(); // the toast only after the server's answer (decision 2164)
    } else {
      // An unknown outcome may have replaced the code: never keep claiming the old one.
      if (outcome.kind === "unavailable") { setCode(null); setCodeState({ kind: "unknown" }); }
      setFailure(outcome.kind === "revoked" ? "unavailable" : outcome.kind);
    }
  }

  async function revoke() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    const answer = await createApi()("institution.enrollment-code-revocation.post", {
      params: { courseId: course.id }, query: undefined, body: {},
    }).catch(() => ({ ok: false, status: 0, code: "unexpected" }) as const);
    setBusy(false);
    const result = revocationOf(answer);
    if (result === "signedOut") return goToSignIn(here);
    if (result === "revoked" || result === "nothing") {
      setCode(null);
      setCodeState({ kind: "none" });
      setRevokeOpen(false);
      onRevoked(result === "revoked" ? t.revokeDone : t.revokeNothing);
    } else {
      // An unknown outcome may have revoked the code: never keep claiming it is valid.
      if (result === "unavailable") { setCode(null); setCodeState({ kind: "unknown" }); }
      setFailure(result === "forbidden" ? "forbidden" : "unavailable");
    }
  }

  async function copy() {
    if (code === null) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  }

  const unknown = (value: string | null) => value ?? t.unavailableValue;
  const roleText = role === "holder" ? t.roleHolder : role === "collaborator" ? t.roleCollaborator : null;
  return (
    <CardRoleContext.Provider value={role}>
    <section className={styles.course} aria-labelledby={head ? id : undefined} aria-label={head ? undefined : course.name}>
      {/* Daniel 8. 12.: the course is a group head, as on the student's "Moji zadaci"; its tasks are the cards. */}
      {head ? <TaskGroupHead id={id} slot={courseSlot(course.name)} name={course.name} count={course.assignments.length} /> : null}
      <dl className={`${page.facts} ${styles.facts}`}>
        <Field name={t.role}>{unknown(roleText)}</Field>
        <Field name={t.enrolled}>{unknown(team.done ? enrolledText(team.view) : null)}</Field>
        <Field name={t.codeField}>{role === "collaborator" ? t.codeHolderIssues : codeStateText(codeState ?? { kind: "unknown" })}</Field>
        {course.assignments.length === 0 ? <Field name={t.tasks}>{t.noTasks}</Field>
          : <Field name={t.nextDeadline}>{next ? dueText(next.dueAt) : t.noDeadline}</Field>}
      </dl>
      {code ? (
        <>
          <p className={styles.code} aria-label={t.codeLabel}>{code}</p>
          <p className="meta">{t.codeOnce}</p>
          <p className="meta">{t.codeHowTo}</p>
          <div className={styles.entries}>
            <button type="button" className={desk.open} onClick={() => void copy()}>{t.copyCode}</button>
          </div>
          {copied === null ? null : <p className="meta" role={copied === "failed" ? "alert" : "status"}>{copied === "done" ? t.copied : t.copyFailed}</p>}
        </>
      ) : null}
      <div className={styles.entries}>
        <a className={desk.open} href={link(`/nastavnik/moji-kolegiji/${encodeURIComponent(course.id)}/popis-studenata`)}>{t.studentList}<LinkArrow /></a>
        {role !== "collaborator" ? <a className={desk.open} href={link(newAssignmentHref(course.id))}>{t.addTask}<LinkArrow /></a> : null}
        <a className={desk.open} href={link(courseOverviewPath(course.id))}>{t.overview}<LinkArrow /></a>
      </div>
      {tasks ?? <CardTasks course={course} />}
      {/* Daniel 9. 12.: the three daily entries stay in sight; the rest of the course opens on demand. */}
      <details className={styles.more}>
        <summary aria-label={`${t.more}, ${course.name}`}>{t.more}</summary>
        <div className={styles.entries}>
          {role === "holder" && hasTasks
            ? <button type="button" className={desk.open} aria-haspopup="dialog" onClick={() => setPick("extension")}>{t.extension}</button> : null}
          {role === "holder" && hasTasks
            ? <button type="button" className={desk.open} aria-haspopup="dialog" onClick={() => setPick("merlin")}>{t.merlin}</button> : null}
          {role === "holder" ? <button type="button" className={desk.open} onClick={() => setOpen(true)} aria-label={`${t.newCode}: ${course.name}`}>{t.newCode}</button> : null}
          {role === "holder" && canRevoke(codeState ?? { kind: "unknown" })
            ? <button type="button" className={desk.open} aria-haspopup="dialog" onClick={() => { setFailure(null); setRevokeOpen(true); }} aria-label={`${t.revokeCode}: ${course.name}`}>{t.revokeCode}</button> : null}
        </div>
        {extra ? <div className={styles.extras}>{extra}</div> : null}
      </details>
      <Dialog open={open} title={t.dialogTitle} onClose={close} dismissible={!busy}
        error={failure ? t.errors[failure] : undefined}
        actions={<>
          <Button busy={busy} onClick={() => void issue()}>{busy ? t.issuing : t.issue}</Button>
          <Button tone="secondary" onClick={close}>{t.cancel}</Button>
        </>}>
        <p className="note">{t.dialogLead}</p>
        <TextField label={t.validUntilLabel} hint={t.validUntilHint} type="datetime-local" value={until} busy={busy}
          error={untilInvalid ? t.validUntilInvalid : undefined}
          onChange={(event) => { setUntil(event.target.value); setUntilInvalid(false); }} />
      </Dialog>
      <Dialog open={revokeOpen} title={t.revokeTitle} onClose={() => { if (!busy) { setRevokeOpen(false); setFailure(null); } }} dismissible={!busy}
        error={failure && revokeOpen ? (failure === "forbidden" ? t.revokeErrors.forbidden : t.revokeErrors.unavailable) : undefined}
        actions={<>
          <Button busy={busy} onClick={() => void revoke()}>{busy ? t.revoking : t.revokeCode}</Button>
          <Button tone="secondary" onClick={() => { if (!busy) { setRevokeOpen(false); setFailure(null); } }}>{t.cancel}</Button>
        </>}>
        <p className="note">{t.revokeLead}</p>
      </Dialog>
      <TaskPicker course={course} pick={pick} onClose={() => setPick(null)} />
    </section>
    </CardRoleContext.Provider>
  );
}

/** The cards of N-01, or the empty state; the toast region lives here. */
export function AssignmentCards({ courses, here, extra, tasks, head = true }: {
  courses: readonly TeacherCourse[]; here: string; extra?: (course: TeacherCourse) => React.ReactNode;
  tasks?: (course: TeacherCourse) => React.ReactNode; head?: boolean;
}) {
  const { base } = useHost();
  const { toasts, show, dismiss } = useToasts();
  const askCode = useSearchParams().get("kod");
  if (courses.length === 0) {
    return (
      <section className="card center">
        <h2>{t.empty}</h2>
        <p className="note">{t.emptyLead}</p>
        <a className="btn" href={appHref(base, "/nastavnik/zadatak/novi")}>{t.newCourse}<LinkArrow /></a>
      </section>
    );
  }
  return (
    <>
      {courses.map((course) => (
        <AssignmentCard key={course.id} course={course} here={here} onIssued={() => show(t.issued)} onRevoked={(text) => show(text)} extra={extra?.(course)}
          tasks={tasks?.(course)} askCode={askCode === course.id} head={head} />
      ))}
      <ToastRegion toasts={toasts} onDismiss={dismiss} label={t.toastLabel} closeLabel={t.toastClose} />
    </>
  );
}

/** Daniel 9. 12.: N-01 as a list of compact course cards; a `?kod=` of an older link goes on to its course page. */
export function CourseListCards({ courses }: { courses: readonly TeacherCourse[] }) {
  const { base } = useHost();
  const router = useRouter();
  const askCode = useSearchParams().get("kod");
  useEffect(() => {
    if (askCode !== null && courses.some((c) => c.id === askCode)) {
      router.replace(appHref(base, `${coursePagePath(askCode)}?kod=${encodeURIComponent(askCode)}`));
    }
  }, [askCode, base, courses, router]);
  if (courses.length === 0) return <AssignmentCards courses={courses} here={appHref(base, "/nastavnik/moji-kolegiji")} />;
  return <CoursesList courses={courses} />;
}

/**
 * Daniel 18. 12.: N-01 drawn as the student's "Moji zadaci": the views as the sliding glass switch with their
 * counts, each course a group whose count is the number of its rows, and "Bez grupiranja" one list of every
 * assignment by deadline, each row naming its course.
 */
function CoursesList({ courses }: { courses: readonly TeacherCourse[] }) {
  const [chosenView, setView] = useReturnState<CoursesView>("teacher-courses:deadline", "all");
  const now = Date.now();
  const { counts, matches } = courseViews(courses, now);
  const view = courses.length > 1 && counts[chosenView] ? chosenView : "all";
  const shown = byNextDeadline(courses, now).filter((course) => matches(course, view));
  const views: [CoursesView, string][] = [["all", t.viewAll], ["soon", t.viewSoon], ["quiet", t.viewQuiet]];
  // Daniel 18. 12.: a view's number is the number of rows it shows, as on the group heads, not of its courses.
  const rows = (which: CoursesView) =>
    courses.filter((course) => matches(course, which)).reduce((sum, course) => sum + course.assignments.length, 0);
  return (
    <div className={`${desk.desk} ${styles.courses}`}>
      <Grouped items={shown} label="Po kolegiju" scope="teacher-courses" by={course=>course.name} identity={course=>course.id}
        filters={courses.length < 2 ? null : (
          <SegmentedControl slide className={desk.filters} label={t.viewsLabel} value={view}
            onChange={(value) => setView(value as CoursesView)}
            options={views.map(([value, label]) => ({
              value, label: <>{label}<Num n={rows(value)} /></>, ariaLabel: `${label}, ${rows(value)}`,
              disabled: value !== "all" && counts[value] === 0,
            }))} />
        )}
        count={items=>items.reduce((sum,course)=>sum+course.assignments.length,0)}
        search={course=>[course.name,course.academicYear,...course.assignments.map(task=>task.title)].join(" ")}>
        {(courses, expanded = true, _term, mode) => mode === "flat"
          ? <AllTasks courses={courses} now={now} />
          : courses.map((course) => <CourseBlock key={course.id} course={course} expanded={expanded} now={now} />)}
      </Grouped>
    </div>
  );
}

const byDue = <T extends { dueAt: string }>(items: readonly T[]) =>
  [...items].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));

/** "Bez grupiranja": every assignment of the shown courses in one list by deadline; each row names its course. */
function AllTasks({ courses, now }: { courses: readonly TeacherCourse[]; now: number }) {
  const rows = byDue(courses.flatMap((course) => course.assignments.map((assignment) => ({ course, assignment, dueAt: assignment.dueAt }))));
  if (rows.length === 0) return <p className={styles.courseEmpty}>{t.noTasksLine}</p>;
  return (
    <ul className={desk.list} aria-label={t.title}>
      {rows.map(({ course, assignment }) => <CourseTaskRow key={assignment.id} course={course} assignment={assignment} now={now} withCourse />)}
    </ul>
  );
}

/** One course inside its group: the year, who is enrolled and the next deadline, "Otvori kolegij", then its assignments as rows. */
function CourseBlock({ course, expanded, now }: { course: TeacherCourse; expanded: boolean; now: number }) {
  const { base } = useHost();
  const next = nextDeadline(course, now);
  return (
    <div className={styles.courseBlock}>
      <h2 className={desk.sr}>{course.name}</h2>
      <div className={styles.courseHead}>
        <p className={styles.courseFacts}>
          <span>{course.academicYear}</span>
          {expanded ? <CourseEnrollment courseId={course.id} /> : null}
          {next ? <span>{t.nextLine} {next.title}</span> : null}
        </p>
        <a className={desk.open} href={appHref(base, coursePagePath(course.id))} aria-label={`${t.openCourse}: ${course.name}`}>
          {t.openCourse}<LinkArrow />
        </a>
      </div>
      {course.assignments.length === 0 ? <p className={styles.courseEmpty}>{t.noTasksLine}</p> : (
        <ul className={desk.list} aria-label={`${t.title}: ${course.name}`}>
          {byDue(course.assignments).map((assignment) => (
            <CourseTaskRow key={assignment.id} course={course} assignment={assignment} now={now} withCourse={false} />
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * One assignment as a row of the student's "Moji zadaci": the deadline's leaf, the title and its deadline, the
 * clock, "Pojedinosti" opening the assignment's entries, and "Predaje".
 */
function CourseTaskRow({ course, assignment, now, withCourse }: {
  course: TeacherCourse; assignment: TeacherCourse["assignments"][number]; now: number; withCourse: boolean;
}) {
  const { base } = useHost();
  const [open, setOpen] = useReturnState("teacher-courses:task:" + assignment.id, false);
  const passed = Date.parse(assignment.dueAt) < now;
  const time = timeLeftOf(assignment.dueAt, now, timeLabels);
  const tone = passed ? "late" : time?.near ? "near" : undefined;
  const clock = rowClock(assignment.dueAt, now);
  const id = `kolegiji-${assignment.id}`;
  return (
    <li className={desk.item} data-slot={courseSlot(course.name)}>
      <span className={desk.disc} aria-hidden="true"><Leaf dueAt={assignment.dueAt} tone={tone} /></span>
      <span className={desk.body}>
        <label className={desk.title} htmlFor={`${id}-gumb`}>{assignment.title}</label>
        <span className={desk.when} id={`${id}-rok`}>
          {withCourse ? <span className={desk.eyebrow}>{course.name}</span> : null}
          <span data-tone={tone}>{t.due} {dueText(assignment.dueAt)}{passed ? `, ${t.deadlinePassed}` : ""}</span>
        </span>
      </span>
      <span className={desk.clock} data-tone={tone} aria-hidden="true">
        {clock ? <><b className={desk.ctime}>{clock.time}</b><span className={desk.cday}>{clock.day}</span></> : null}
      </span>
      <span className={desk.actions}>
        <button type="button" id={`${id}-gumb`} className={desk.more} aria-expanded={open} aria-controls={`${id}-pojedinosti`}
          aria-label={`${t.detailsFor}: ${assignment.title}`} onClick={() => setOpen((was) => !was)}>
          <span aria-hidden="true">{t.details}</span>
          <svg className={desk.chev} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9 6 6 6-6 6" /></svg>
        </button>
        <a className={desk.open} href={appHref(base, taskPaths(assignment.id).submissions)} aria-label={`Predaje za ${assignment.title}`}
          aria-describedby={`${id}-rok`}>{t.submissions}<LinkArrow /></a>
      </span>
      {open ? (
        <div id={`${id}-pojedinosti`} className={desk.details} role="region" aria-label={`${t.detailsFor}: ${assignment.title}`}>
          <TaskActions assignment={assignment} inRow />
        </div>
      ) : null}
    </li>
  );
}
