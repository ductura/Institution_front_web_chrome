"use client";
import {useHiddenCardFields} from "../../settings/display/CardFields";

import { NewAnnouncement, TeacherDashboard, UpcomingDeadlines } from "./TeacherDashboard";
import list from "./CourseList.module.css";
import { Grouped } from "../../shared/Grouped";
import { useReturnState } from "../../shared/return-state";
import {
  Button, CalmFilters, CalmRow, CalmRows, Dialog, PracticeBadge, Select, TaskCard, TaskCardLink, TaskCardList, TaskGroupHead, TextField, ToastRegion,
  hrCount, timeLeftOf, useToasts, type TimeLeftLabels,
} from "@ductura/ui";
import { useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { createApi, goToSignIn } from "../../../../../../src/client/api";
import type { TeachingTeamView } from "../../../../../../src/client/teaching-team";
import { appHref } from "../../../../../../src/components/shell/nav";
import { codeOutcome } from "../../../../../../src/components/teacher/kolegiji/course-codes";
import { newAssignmentHref } from "../../../../../../src/components/teacher/links";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { useHost } from "../../context";
import { EnrolmentQr } from "../enrolment-qr/EnrolmentQr";
import { courseSlot } from "../../student/home/desk";
import { leafDate, rowClock } from "../../student/home/format";
import { homeText } from "../../student/home/messages.hr";
import { readTeam } from "../teaching-team/team-read";
import { followUp, openRevisions } from "../assignment-facts/read";
import { canRevoke, chosenInstant, codeStateOf, codeStateText, firstValidUntil, revocationOf, type CodeState } from "./code-state";
import { assignmentCardMessages as t } from "./messages.hr";
import {
  byNextDeadline, courseOverviewPath, coursePagePath, dueText, enrolledText, nextDeadline, pickedPath, roleOf, taskOptions, taskPaths,
  type CardRole, type TaskPick,
} from "./model";
import { usePractice } from "./practice";
import { groupPath } from "../group-overview/model";
import { rosterPath } from "../n04/model";
import { aggregatePath } from "../course-aggregate/model";
import styles from "./AssignmentCards.module.css";
import { RequestCountContext } from "./CourseProgress";
import { SubmissionsPanel } from "./SubmissionsPanel";

type Failure = keyof typeof t.errors;

/** The role and the people of one course from the teaching-team view; null while unread or when it failed. */
type TeamChange = (view: TeachingTeamView | null) => void;

function useTeam(courseId: string) {
  const [state, setState] = useState<{ view: TeachingTeamView | null; done: boolean }>({ view: null, done: false });
  const updated = useRef(false);
  const onTeamChange = useCallback((view: TeachingTeamView | null) => {
    updated.current = true;
    setState({ view, done: true });
  }, []);
  useEffect(() => {
    let live = true;
    updated.current = false;
    void readTeam(courseId).then((answer) => {
      if (live && !updated.current) setState({ view: answer.kind === "ready" ? answer.view : null, done: true });
    });
    return () => {
      live = false;
    };
  }, [courseId]);
  return { ...state, onTeamChange };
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

function Field({ name, children }: { name: string; children: string }) {
  return <div><span className={styles.label}>{name}</span>{children}</div>;
}

/** The caller's role in the card being drawn, for the task entries inside it (NZ-1). */
const CardRoleContext = createContext<CardRole>("unknown");

/**
 * NZ-1: the entries of one assignment, each a page of the host: Predaje, Uredi (nova verzija), Kopiraj zadatak,
 * Produljenje and Izvoz. Brz put kroz radove (with `?zadatak=`) is the card's own link (`AssignmentTaskCard`).
 * A collaborator reads and comments only (INVENTAR §7 t. 5), so the entries that write are not offered to them;
 * the server decides the rest.
 */
export function TaskActions({ assignment }: { assignment: { readonly id: string; readonly title: string } }) {
  const { base } = useHost();
  const role = useContext(CardRoleContext);
  const paths = taskPaths(assignment.id);
  // Only a known holder: while the team view is unread (or failed), no entry that writes is offered.
  const writes = role === "holder";
  const link = (path: string, label: string) => (
    <a className="btn secondary small" href={appHref(base, path)} aria-label={`${label}: ${assignment.title}`}>{label}</a>
  );
  const revisions = useOpenRevisions(assignment.id);
  return (
    <>
    {revisions.done ? <p className="meta">{t.openRevisions(revisions.count)}</p> : null}
    <div className={styles.management} role="group" aria-label={`${t.taskActions}: ${assignment.title}`}>
      {link(paths.submissions, t.submissions)}
      {writes ? link(paths.edit, t.edit) : null}
      {writes ? link(paths.copy, t.copy) : null}
      {writes ? link(paths.edit + "?medurokovi=1", "Međurokovi") : null}
      {writes ? link(paths.extension, t.taskExtension) : null}
      {writes ? link(paths.merlin, t.taskMerlin) : null}
    </div>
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
          : <a className="btn" href={appHref(base, path)}>{t.pickGo}</a>}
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
  return <div className="acts"><a className="btn" href={appHref(base, "/nastavnik/zadatak/novi")}>{t.newCourse}</a></div>;
}

// Grouped keeps collapsed cards mounted. Mount the team read only while
// visible so reopening never reuses a previous enrolment count.
function CourseEnrollment({ courseId, hidden }: { courseId: string; hidden: boolean }) {
  const team = useTeam(courseId);
  const enrolled = team.done ? enrolledText(team.view) : null;
  return !hidden && enrolled ? <span data-card-detail="enrollment">{enrolled}</span> : null;
}

/**
 * Daniel 9. 12.: one course of N-01 as the student's "Moji kolegiji" card: the next deadline's leaf, the name,
 * one line (year, enrolled, tasks) and "Otvori kolegij", which leads to the course page with everything else.
 */
export function CourseListCard({ course, expanded = true }: { course: TeacherCourse; expanded?: boolean }) {
  const { base } = useHost();
  const hiddenFields = useHiddenCardFields();
  const [tasksOpen, setTasksOpen] = useReturnState("teacher-courses:tasks:" + course.id, false);
  const now = Date.now();
  const next = nextDeadline(course, now);
  const clock = next === null ? null : rowClock(next.dueAt, now);
  return (
    <CalmRow className={list.row} title={course.name} headingLevel={2}
      details={<>
        {expanded && <div className={list.shortcuts}>
          <a href={appHref(base, rosterPath(course.id))} aria-label={`${t.studentList}, ${course.name}`}>{t.studentList}</a>
          <a href={appHref(base, aggregatePath(course.id))} aria-label={`Pregled kolegija, ${course.name}`}>Pregled kolegija</a>
        </div>}
        {course.assignments.length > 0 && (
        <details open={tasksOpen} onToggle={event => setTasksOpen(event.currentTarget.open)}>
          <summary className={list.toggle}>{t.tasks} <span>{course.assignments.length}</span></summary>
          {tasksOpen && course.assignments.map(a => (
            <div key={a.id} className={list.task}>
              <span>{a.title} <small>{dueText(a.dueAt)}</small></span>
              <TaskCardLink tone="secondary" href={appHref(base, taskPaths(a.id).submissions)}
                aria-label={`Predaje za ${a.title}`}>Predaje</TaskCardLink>
            </div>
          ))}
        </details>
        )}
      </>}
      meta={<>
        {!hiddenFields.includes("year") && <span data-card-detail="year">{course.academicYear}</span>}
        {expanded ? <CourseEnrollment courseId={course.id} hidden={hiddenFields.includes("enrollment")} /> : null}
        {!hiddenFields.includes("assignmentTotal")&&<span data-card-detail="assignmentTotal">{course.assignments.length === 0 ? t.noTasksLine : hrCount(course.assignments.length, t.taskForms)}</span>}
        {next && !hiddenFields.includes("next") ? <span data-card-detail="next">{t.nextLine} {next.title}</span> : null}
      </>}
      trail={clock === null ? undefined : <><b>{clock.time}</b><span>{clock.day}</span></>}
      actions={<TaskCardLink tone="primary" href={appHref(base, coursePagePath(course.id))} aria-label={`${t.openCourse}: ${course.name}`}>{t.openCourse}</TaskCardLink>} />
  );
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
export function AssignmentCard({ course, here, onIssued, onRevoked, extra, teamPanel, setting, tasks, askCode = false, head = true }: {
  course: TeacherCourse; here: string; onIssued: () => void; onRevoked: (text: string) => void; extra?: React.ReactNode; setting?: React.ReactNode;
  teamPanel?: ((onTeamChange: TeamChange) => ReactNode) | undefined;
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
  const [section, setSection] = useReturnState<"tasks" | "students" | "settings">("course:section:" + course.id, "tasks");
  const [expanded, setExpanded] = useReturnState("course:more:" + course.id, false);
  const students = !head && section === "students";
  const settings = !head && section === "settings";
  const [requestCount, setRequestCount] = useState<number>();
  const teamRoot = useRef<HTMLDivElement>(null);
  const groupCounts = new Map<string, number>();
  if (students && team.view?.role === "holder") {
    for (const { groupId } of team.view.students) {
      if (groupId) groupCounts.set(groupId, (groupCounts.get(groupId) ?? 0) + 1);
    }
  }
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
  // A delayed reply belongs only to the uninterrupted holder role that requested it.
  const holderEpoch = useRef(0);
  // NZ-13: only the holder issues and revokes, so only the holder reads the state of the code.
  useEffect(() => {
    if (role !== "holder") {
      setCode(null);
      setCodeState(null);
      setCopied(null);
      setOpen(false);
      setRevokeOpen(false);
      setPick(null);
      setFailure(null);
      setBusy(false);
      setUntilInvalid(false);
      return;
    }
    let live = true;
    void createApi()("institution.enrollment-code-state.get", { params: { courseId: course.id }, query: undefined, body: undefined })
      .catch(() => ({ ok: false, status: 0, code: "unexpected" }) as const)
      .then((answer) => { if (live) setCodeState((now) => now ?? codeStateOf(answer, Date.now())); });
    return () => { live = false; holderEpoch.current++; };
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
    if (busy || role !== "holder") return;
    const epoch = holderEpoch.current;
    if (!chosen.ok) return setUntilInvalid(true);
    const validUntil = chosen.instant;
    setBusy(true);
    setFailure(null);
    const answer = await createApi()("institution.enrollment-code.post", {
      params: { courseId: course.id }, query: undefined, body: { validUntil },
    }).catch(() => ({ ok: false, status: 0, code: "unexpected" }) as const);
    if (holderEpoch.current !== epoch) return;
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
    if (busy || role !== "holder") return;
    const epoch = holderEpoch.current;
    setBusy(true);
    setFailure(null);
    const answer = await createApi()("institution.enrollment-code-revocation.post", {
      params: { courseId: course.id }, query: undefined, body: {},
    }).catch(() => ({ ok: false, status: 0, code: "unexpected" }) as const);
    if (holderEpoch.current !== epoch) return;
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
    if (code === null || role !== "holder") return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  }

  const small = "btn secondary small";
  const unknown = (value: string | null) => value ?? t.unavailableValue;
  const roleText = role === "holder" ? t.roleHolder : role === "collaborator" ? t.roleCollaborator : null;
  return (
    <CardRoleContext.Provider value={role}>
    <section className={styles.course} aria-labelledby={head ? id : undefined} aria-label={head ? undefined : course.name}>
      {/* Daniel 8. 12.: the course is a group head, as on the student's "Moji zadaci"; its tasks are the cards. */}
      {head ? <TaskGroupHead id={id} slot={courseSlot(course.name)} name={course.name} count={course.assignments.length} /> : null}
      {head && (
        <div className={styles.kv}>
          <Field name={t.role}>{unknown(roleText)}</Field>
          <Field name={t.enrolled}>{unknown(team.done ? enrolledText(team.view) : null)}</Field>
          <Field name={t.codeField}>{role === "collaborator" ? t.codeHolderIssues : codeStateText(codeState ?? { kind: "unknown" })}</Field>
          {course.assignments.length === 0 ? <Field name={t.tasks}>{t.noTasks}</Field>
            : <Field name={t.nextDeadline}>{next ? dueText(next.dueAt) : t.noDeadline}</Field>}
        </div>
      )}
      {role === "holder" && code ? (
        <>
          <p className={styles.code} aria-label={t.codeLabel}>{code}</p>
          <p className="meta">{t.codeOnce}</p>
          <p className="meta">{t.codeHowTo}</p>
          <EnrolmentQr code={code} />
          <div className="acts">
            <button type="button" className={small} onClick={() => void copy()}>{t.copyCode}</button>
          </div>
          {copied === null ? null : <p className="meta" role={copied === "failed" ? "alert" : "status"}>{copied === "done" ? t.copied : t.copyFailed}</p>}
        </>
      ) : null}
      {head ? (
        <>
          <div className="acts">
            <a className={small} href={link(rosterPath(course.id))}>{t.studentList}</a>
            {role === "holder" ? <a className={small} href={link(newAssignmentHref(course.id))}>{t.addTask}</a> : null}
            <a className={small} href={link(courseOverviewPath(course.id))}>{t.overview}</a>
          </div>
          {tasks ?? <CardTasks course={course} />}
        </>
      ) : (
        <>
          <div className={styles.switcher} role="group" aria-label="Prikaz kolegija">
            {([["tasks", t.tasks], ["students", "Studenti"], ["settings", "Postavke"]] as const).map(([key, title]) =>
              <button type="button" key={key} aria-pressed={section === key} onClick={() => setSection(key)}>{title}</button>)}
          </div>
          <div className={styles.columns} data-appearance-group={"course-"+section} data-appearance-flow="stack">
            <section data-appearance-block="tasks" data-appearance-element="course-tasks" className={styles.assignments} hidden={section !== "tasks"}>
              <div className={styles.between}>
                <h2>{t.tasks} <span>{course.assignments.length}</span></h2>
                {role === "holder" && <a className={styles.add} href={link(newAssignmentHref(course.id))}>{t.addTask}</a>}
              </div>
              <RequestCountContext.Provider value={setRequestCount}>
                {hasTasks ? (tasks ?? <CardTasks course={course} />) : <p>{t.noTasks}</p>}
              </RequestCountContext.Provider>
            </section>
            <section data-appearance-block={students?"students":"submissions"} data-appearance-element={students?"course-students":"course-submissions"} hidden={settings}>
              {students ? <>
                <div className={styles.between}>
                  <h2>Studenti{team.view?.role === "holder" && <> <span>{team.view.students.length}</span></>}</h2>
                  {role === "holder" && <NewAnnouncement courses={[course]} />}
                </div>
                <a className={styles.entry} href={link(rosterPath(course.id))}>
                  <span>Popis studenata i objave
                    {role !== "holder" && <small>{team.done ? unknown(enrolledText(team.view)) : t.loading}</small>}</span>
                </a>
              </> : !settings && <SubmissionsPanel key={course.id} course={course} team={team.view} requests={requestCount}
                onRequests={() => setPick("extension")} />}
            </section>
            {students && <section data-appearance-block="groups" data-appearance-element="course-groups">
              <div className={styles.between}><h2>Grupe {team.view && <span>{team.view.groups.length}</span>}</h2>
                {teamPanel && <button className="btn secondary small" type="button" onClick={() => {
                  const toggle = teamRoot.current?.querySelector<HTMLButtonElement>("button[aria-expanded]");
                  if (toggle?.getAttribute("aria-expanded") === "false") toggle.click();
                  toggle?.focus();
                  toggle?.scrollIntoView?.({ block: "start" });
                }}>Uredi grupe i tim</button>}
              </div>
              {!team.done ? <p role="status">Učitavanje grupa…</p> : !team.view ? <p>Grupe nisu dostupne.</p>
                : team.view.groups.length === 0 ? <p>Nema grupa za prikaz.</p> : team.view.groups.map(group => {
                  const n = "students" in group ? group.students.length : groupCounts.get(group.id) ?? 0;
                  return n === 0 ? <p className={styles.emptyGroup} key={group.id}>{group.name} <small>Bez studenata</small></p> :
                    <a className={styles.entry} key={group.id} href={link(groupPath(course.id, group.name))}>
                      <span className={styles.groupLine}>{group.name}<small>{hrCount(n, [t.students.one, t.students.few, t.students.many])}</small></span>
                    </a>;
                })}
            </section>}
            <section data-appearance-block="rules" data-appearance-element="course-rules" className={styles.settings} hidden={!settings}>
              <div className={styles.between}><h2>Pravila kolegija</h2></div>
              {setting}
            </section>
            <section data-appearance-block="access" data-appearance-element="course-access" className={styles.access} hidden={!students && !settings && !expanded}>
              {settings && <div className={styles.between}><h2>Pristup</h2></div>}
              <a className={styles.entry} href={link("/nastavnik/kolegiji-i-kodovi")}>
                <span>{t.codeField}<small>{role === "collaborator" ? t.codeHolderIssues : codeStateText(codeState ?? { kind: "unknown" })}</small></span>
              </a>
              <div className={styles.detailMeta}>
                <Field name={t.role}>{unknown(roleText)}</Field>
                {hasTasks && !students && <Field name={t.nextDeadline}>{next ? dueText(next.dueAt) : t.noDeadline}</Field>}
              </div>
            </section>
          </div>
        </>
      )}
      {/* A single team editor survives switching sections, including any unsaved selection. */}
      <details className={styles.more} open={expanded || students || settings}
        onToggle={event => { if (!students && !settings) setExpanded(event.currentTarget.open); }}>
        <summary hidden={students || settings} aria-label={`${t.more}, ${course.name}`}>{t.more}</summary>
        {teamPanel && !head && <div ref={teamRoot} className={styles.extras}>{teamPanel(team.onTeamChange)}</div>}
        <div className="acts">
          {!head && !students && <a className={small} href={link(rosterPath(course.id))}>{t.studentList}</a>}
          {role === "holder" && !students && hasTasks
            ? <button type="button" className={small} aria-haspopup="dialog" onClick={() => setPick("extension")}>{t.extension}</button> : null}
          {role === "holder" && !students && hasTasks
            ? <button type="button" className={small} aria-haspopup="dialog" onClick={() => setPick("merlin")}>{t.merlin}</button> : null}
          {role === "holder" ? <button type="button" className={small} onClick={() => setOpen(true)} aria-label={`${t.newCode}: ${course.name}`}>{t.newCode}</button> : null}
          {role === "holder" && canRevoke(codeState ?? { kind: "unknown" })
            ? <button type="button" className={small} aria-haspopup="dialog" onClick={() => { setFailure(null); setRevokeOpen(true); }} aria-label={`${t.revokeCode}: ${course.name}`}>{t.revokeCode}</button> : null}
        </div>
        {extra ? <div hidden={students} className={styles.extras}>{extra}</div> : null}
      </details>
      <Dialog open={role === "holder" && open} title={t.dialogTitle} onClose={close} dismissible={!busy}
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
      <Dialog open={role === "holder" && revokeOpen} title={t.revokeTitle} onClose={() => { if (!busy) { setRevokeOpen(false); setFailure(null); } }} dismissible={!busy}
        error={failure && revokeOpen ? (failure === "forbidden" ? t.revokeErrors.forbidden : t.revokeErrors.unavailable) : undefined}
        actions={<>
          <Button busy={busy} onClick={() => void revoke()}>{busy ? t.revoking : t.revokeCode}</Button>
          <Button tone="secondary" onClick={() => { if (!busy) { setRevokeOpen(false); setFailure(null); } }}>{t.cancel}</Button>
        </>}>
        <p className="note">{t.revokeLead}</p>
      </Dialog>
      <TaskPicker course={course} pick={role === "holder" ? pick : null} onClose={() => setPick(null)} />
    </section>
    </CardRoleContext.Provider>
  );
}

/** The cards of N-01, or the empty state; the toast region lives here. */
export function AssignmentCards({ courses, here, extra, teamPanel, setting, tasks, head = true }: {
  teamPanel?: (course: TeacherCourse, onTeamChange: TeamChange) => ReactNode;
  courses: readonly TeacherCourse[]; here: string; extra?: (course: TeacherCourse) => React.ReactNode;
  setting?: (course: TeacherCourse) => React.ReactNode;
  tasks?: (course: TeacherCourse) => React.ReactNode; head?: boolean;
}) {
  const { base } = useHost();
  const { toasts, show, dismiss } = useToasts();
  const askCode = useSearchParams().get("kod");
  if (courses.length === 0) {
    return (
      <section className={list.firstCourse} aria-labelledby="teacher-first-course">
        <h2 id="teacher-first-course">{t.empty}</h2>
        <p>{t.emptyLead}</p>
        <a className="btn" href={appHref(base, "/nastavnik/zadatak/novi")}>{t.newCourse}</a>
      </section>
    );
  }
  return (
    <>
      {courses.map((course) => (
        <AssignmentCard key={course.id} course={course} here={here} onIssued={() => show(t.issued)} onRevoked={(text) => show(text)} extra={extra?.(course)}
          teamPanel={teamPanel ? change => teamPanel(course, change) : undefined}
          setting={setting?.(course)} tasks={tasks?.(course)} askCode={askCode === course.id} head={head} />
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
  if (courses.length === 0) return <div className={list.courses}>
    <AssignmentCards courses={courses} here={appHref(base, "/nastavnik/moji-kolegiji")} />
    <TeacherDashboard courses={courses} now={Date.now()} />
  </div>;
  return <CoursesCalm courses={courses} />;
}

function CoursesCalm({ courses }: { courses: readonly TeacherCourse[] }) {
  const [managing, setManaging] = useReturnState("teacher-courses:manage", false);
  const [chosenView, setView] = useReturnState<CoursesView>("teacher-courses:deadline", "all");
  const now = Date.now();
  const { counts, matches } = courseViews(courses, now);
  const view = courses.length > 1 && counts[chosenView] ? chosenView : "all";
  const shown = byNextDeadline(courses, now).filter((course) => matches(course, view));
  return (
    <div className={list.courses}>
      <TeacherDashboard courses={courses} now={now} />
      <details className={list.manage} open={managing} onToggle={event => setManaging(event.currentTarget.open)}>
        <summary>Upravljanje kolegijima</summary>
        <NewCourseLink />
        <UpcomingDeadlines courses={courses} now={now} />
        <Grouped items={shown} label="Po kolegiju" scope="teacher-courses" by={course=>course.name} identity={course=>course.id}
          filters={courses.length < 2 ? null : (
          <CalmFilters className={list.views} label={t.viewsLabel} value={view} onChange={(value) => setView(value as CoursesView)}
            filters={[
              { value: "all", label: t.viewAll, count: counts.all },
              { value: "soon", label: t.viewSoon, count: counts.soon, disabled: counts.soon === 0 },
              { value: "quiet", label: t.viewQuiet, count: counts.quiet, disabled: counts.quiet === 0 },
            ]} />
        )}
          count={items=>items.reduce((sum,course)=>sum+course.assignments.length,0)}
          search={course=>[course.name,course.academicYear,...course.assignments.map(task=>task.title)].join(" ")}>
          {(courses, expanded = true) => <CalmRows label={t.title}>
          {courses.map((course) => <CourseListCard key={course.id} course={course} expanded={expanded} />)}
        </CalmRows>}
        </Grouped>
      </details>
    </div>
  );
}
