"use client";
import {useHiddenCardFields} from "../settings/display/CardFields";

import { focusHit, useRoleTarget } from "../shell/search/role-target";
import { Grouped } from "../shared/Grouped";
import { useReturnScroll, useReturnState } from "../shared/return-state";
import { RowMore } from "../shared/RowMore";
import { SearchField, searchMatcher, SegmentedControl, Button, CalmRow, CalmRows, Card, Dialog, KeyValueList, Notice, Select, Tag, TaskCard, TaskCardList, TextField } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { goToSignIn } from "@/client/api";
import { appHref } from "@/components/index";
import { pluralHr } from "@/lib/i18n/hr";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { facultySettingsMessages } from "./faculty-settings/messages.hr";
import { CourseUnits } from "./reports/People";
import { milestoneTemplateMessages } from "./milestone-template/messages.hr";
import { coverageMessages } from "../lekta/coverage/messages.hr";
import { teacherImportMessages } from "./isvu/teacher-import/messages.hr";
import { announcementMessages } from "./announcements/messages.hr";
import { usageMessages } from "./usage-metrics/messages.hr";
import { workAccessMessages } from "./work-access/messages.hr";
import { thesisOverviewMessages } from "./thesis-overview/messages.hr";
import { mentorWorkloadMessages } from "./mentor-workload/messages.hr";
import { thesisReportMessages } from "./thesis-overview/report/messages.hr";
import { deletionRequestsMessages } from "./deletion-requests/messages.hr";
import { MESSAGES_HR as examTermsMessages } from "./faculty-exam-terms/model";
import { courseOpeningsMessages } from "./course-openings/messages.hr";
import { legalAddendumMessages } from "./legal-addendum/messages.hr";
import { newYearMessages } from "./new-year/messages.hr";
import { workTemplateMessages } from "./work-template/messages.hr";
import { assignGroupTeacher, createCourseGroup, groupName, MAX_GROUP_NAME, type GroupOutcome } from "./groups";
import { courseGroupMessages as g, institutionHostMessages as h, newCourseMessages as nc } from "./messages.hr";
import { HandoverTool } from "./course-handover/HandoverTool";
import styles from "./InstitutionPanels.module.css";
import { NewCourseCard, NextYearDialog } from "./NewCourse";
import { PlainFailed, PlainSection } from "./Plain";
import { RowAction } from "./RowAction";
import { personActionMessages as pa } from "./users/messages.hr";
import { PersonActionDialog, type PersonAction } from "./users/PersonActions";
import { ActionRow, ToolRow } from "./ToolRow";
import { TransferPanel } from "./mentor-transfer/TransferPanel";
import { openCount, parsePendingTransfer, type PendingTransfer } from "./mentor-transfer/transfer";
import { nextYearFields, type NewCourseFields } from "./new-course";
import {
  changeTeacherRole, readAcademicYears, readAdminCourses, readTeacherRoles,
  type FailedKind, type InstitutionCourse, type Read, type RoleAction, type RoleOutcome, type TeacherRoles,
} from "./reads";
import { chosenYear, dateOf, displayName, overviewCounts, yearLabel } from "./views";

type State<T> = { kind: "loading" } | Read<T>;

const failure = (kind: FailedKind, unavailable: string): string =>
  kind === "signedOut" ? h.signedOut : kind === "denied" ? h.denied : unavailable;

/** One read per visit and per "Pokušaj ponovno". */
function useRead<T>(read: () => Promise<Read<T>>): [State<T>, () => void] {
  const [state, setState] = useState<State<T>>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ kind: "loading" });
    void read().then((value) => {
      if (live) setState(value);
    });
    return () => {
      live = false;
    };
    // `read` is a fresh closure each render; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  return [state, () => setAttempt((n) => n + 1)];
}

function Waiting({ title }: { title: string }) {
  return <Card level={2} title={title} busy />;
}

function Failed({ title, message, retry, retryLabel }: { title: string; message: string; retry: () => void; retryLabel: string }) {
  return (
    <Card level={2} title={title}>
      <p role="alert">{message}</p>
      <Button tone="secondary" onClick={retry}>{retryLabel}</Button>
    </Card>
  );
}

// ---- /ustanova (A-01) -------------------------------------------------------------------------

type OverviewRead = { roles: TeacherRoles; year: string | null; courses: readonly InstitutionCourse[] };

async function readOverview(): Promise<Read<OverviewRead>> {
  const [roles, years] = await Promise.all([readTeacherRoles(), readAcademicYears()]);
  if (roles.kind !== "ok") return roles;
  if (years.kind !== "ok") return years;
  const year = chosenYear(years.value, null);
  if (year === null) return { kind: "ok", value: { roles: roles.value, year, courses: [] } };
  const courses = await readAdminCourses(year);
  return courses.kind === "ok" ? { kind: "ok", value: { roles: roles.value, year, courses: courses.value } } : courses;
}

const number = new Intl.NumberFormat("hr-HR");

/**
 * DIZ-IZBORNIK-ULAZI: the faculty's settings pages, until now reached only by typing the path, named as
 * their pages are (src/routes.ts). They show also while the counts load or fail.
 */
export function SettingsLinks({ base }: { base: string }) {
  const links = [
    { path: "/ustanova/postavke-fakulteta", label: facultySettingsMessages.title },
    { path: "/ustanova/predlozak-etapa", label: milestoneTemplateMessages.title },
    { path: "/ustanova/predlozak-rada", label: workTemplateMessages.title },
    { path: "/ustanova/zavrsni-radovi", label: thesisOverviewMessages.title },
    { path: "/ustanova/otvoreni-kolegiji", label: courseOpeningsMessages.title },
    { path: "/ustanova/nova-godina", label: newYearMessages.title },
    { path: "/ustanova/pokrivenost-profila", label: coverageMessages.title },
    { path: "/ustanova/obavijesti", label: announcementMessages.title },
    { path: "/ustanova/koristenje-sustava", label: usageMessages.title },
    { path: "/ustanova/trag-pristupa", label: workAccessMessages.title },
    { path: "/ustanova/opterecenje-mentora", label: mentorWorkloadMessages.title },
    { path: "/ustanova/uvoz-nastavnika", label: teacherImportMessages.title },
    { path: "/ustanova/izvjesce-za-dekanat", label: thesisReportMessages.title },
    { path: "/ustanova/ispitni-rokovi", label: examTermsMessages.title },
    { path: "/ustanova/zahtjevi-za-brisanje", label: deletionRequestsMessages.title },
    { path: "/ustanova/pravni-dodatak", label: legalAddendumMessages.title },
  ];
  return (
    <Card level={2} title={messagesHr.institutionOverview.settings}>
      <ul>
        {links.map(({ path, label }) => <li key={path}><a href={appHref(base, path)}>{label}</a></li>)}
      </ul>
    </Card>
  );
}

/** The counts of the administrator's own institution, each with what it counts. */
export function OverviewPanel() {
  const hiddenFields = useHiddenCardFields();
  const t = messagesHr.institutionOverview;
  const [state, retry] = useRead(readOverview);
  if (state.kind === "loading") return <Waiting title={h.loading} />;
  if (state.kind !== "ok") return <Failed title={t.title} message={failure(state.kind, t.unavailable)} retry={retry} retryLabel={t.retry} />;
  const counts = overviewCounts(state.value.roles, state.value.courses);
  const year = state.value.year;
  const notes = {
    courses: year === null ? h.noYear : h.coursesNote.replace("{year}", yearLabel(year)),
    students: year === null ? h.noYear : h.studentsNote,
  };
  const order = ["confirmedTeachers", "teacherCandidates", "teachersWithoutAffiliation", "courses", "students"] as const;
  return (
    <Card level={2} title={t.countsLabel}>
      {!hiddenFields.includes("intro") && <p data-card-detail="intro">{t.lead}</p>}
      <KeyValueList items={order.map((key) => ({
        id: key,
        label: t.counts[key].label,
        value: <>{number.format(counts[key])} {(!hiddenFields.includes("notes") || year === null) && <span data-card-detail="notes">{key === "courses" || key === "students" ? notes[key] : t.counts[key].note}</span>}</>,
      }))} />
    </Card>
  );
}

// ---- /ustanova/korisnici (A-02) ---------------------------------------------------------------

type RoleStep =
  | { kind: "idle" }
  | { kind: "asking" | "working"; action: RoleAction; personId: string; name: string }
  | { kind: "done"; action: RoleAction; personId: string; name: string; outcome: RoleOutcome["kind"]; pendingTransfer?: RoleOutcome["pendingTransfer"] };

const outcomeLine = (action: RoleAction, kind: RoleOutcome["kind"]): string => {
  const o = messagesHr.teacherRoles.outcome;
  switch (kind) {
    case "confirmed": return o.confirmed;
    case "revoked": return o.revoked;
    case "notCandidate": return o.notCandidate;
    case "notConfirmed": return o.notConfirmed;
    case "unauthorized":
    case "forbidden": return o.ended;
    case "invalid": return o.invalid;
    case "unknown": return action === "confirm" ? o.unknownConfirm : o.unknownRevoke;
  }
};


/** The two lists of "Korisnici i uloge" and the dialog that confirms or revokes a teacher role. */
export function UsersPanel() {
  const t = messagesHr.teacherRoles;
  const [state, retry] = useRead(readTeacherRoles);
  const [status, setStatus] = useReturnState("admin-roles:status", "all");
  const hit = useRoleTarget("user:");
  useEffect(() => { if (hit) setStatus("all"); }, [hit]);
  const [step, setStep] = useState<RoleStep>({ kind: "idle" });
  const inFlight = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);
  // The teachers last read: the transfer keeps its choice while the lists are read again after the revocation.
  const lastConfirmed = useRef<TeacherRoles["confirmed"]>([]);
  // IDN-7: the end of a role on a set day, and a person leaving.
  const [asked, setAsked] = useState<PersonAction | null>(null);
  const [personDone, setPersonDone] = useState<{ line: string } | null>(null);
  // Every unfinished transfer stays: the person is no longer in the list, so this is the only way back to it.
  const [departed, setDeparted] = useState<readonly { personId: string; name: string; left: PendingTransfer; onlyIfGone: boolean }[]>([]);
  const personResult = useRef<HTMLDivElement>(null);
  // The row whose button opened the dialog may be gone, so focus goes to the result.
  useEffect(() => { personResult.current?.focus(); }, [personDone]);

  const send = useCallback(async () => {
    if (step.kind !== "asking" || inFlight.current) return;
    inFlight.current = true;
    const { action, personId, name } = step;
    setStep({ ...step, kind: "working" });
    const { kind, pendingTransfer } = await changeTeacherRole(action, personId);
    inFlight.current = false;
    // Only an unknown outcome keeps the dialog: it offers "Provjeri stanje". Any other closes it and the lists are read again.
    setStep({ kind: "done", action, personId, name, outcome: kind, pendingTransfer });
    if (kind !== "unknown") retry();
  }, [step, retry]);

  const working = step.kind === "working";
  const unknown = step.kind === "done" && step.outcome === "unknown";
  const open = step.kind === "asking" || working || unknown;
  const revoking = step.kind !== "idle" && "revoke" === step.action;
  const copy = revoking ? t.revokeDialog : t.confirmDialog;
  const line = step.kind === "done" && !unknown ? outcomeLine(step.action, step.outcome) : null;
  const transfer = step.kind === "done" ? step.pendingTransfer : undefined;
  const transferLine = transfer && transfer.mentorships.length + transfer.committees.length + transfer.courses.length > 0
    ? t.outcome.pendingTransfer.replace("{mentorships}", String(transfer.mentorships.length))
      .replace("{committees}", String(transfer.committees.length)).replace("{courses}", String(transfer.courses.length))
    : null;
  // The write and the subsequent list refresh have independent outcomes.
  const success = step.kind === "done" && (step.outcome === "confirmed" || step.outcome === "revoked");
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (step.kind === "done" && step.outcome !== "unknown") result.current?.focus();
  }, [step]);
  const feedback = line !== null && step.kind === "done" ? (
    <div ref={result} tabIndex={-1} className={styles.roleResult}>
      {success ? <p role="status"><strong>{step.name}</strong> <span>{line}</span></p> : (
        <p role="alert">{state.kind === "ok" ? line : "Radnja nije provedena."}</p>
      )}
      {transferLine !== null && <p role="note">{transferLine}</p>}
    </div>
  ) : null;
  // NF-A-MENTOR-PRIJENOS-WEB: what the revoked person still holds, with the choice of who takes it over.
  if (state.kind === "ok") lastConfirmed.current = state.value.confirmed;
  const personFeedback = personDone === null ? null
    : <div ref={personResult} tabIndex={-1} className={styles.roleResult}><p role="status">{personDone.line}</p></div>;
  const revoked = step.kind === "done" && step.outcome === "revoked" ? step : null;
  const openTransfer = revoked?.pendingTransfer === undefined ? null : parsePendingTransfer(revoked.pendingTransfer);
  const transferPanel = revoked !== null && openTransfer !== null && transferLine !== null ? (
    <div className={styles.transfer}>
      <TransferPanel key={revoked.personId} fromId={revoked.personId} fromName={revoked.name} initial={openTransfer}
        candidates={lastConfirmed.current.filter(p => p.personId !== revoked.personId)} />
    </div>
  ) : null;
  const departedPanel = departed
    .filter(d => !d.onlyIfGone || !lastConfirmed.current.some(p => p.personId === d.personId))
    // A revocation of the same person already offers this transfer above.
    .filter(d => transferPanel === null || d.personId !== revoked?.personId)
    .map(d => (
      <div key={d.personId} className={styles.transfer}>
        <TransferPanel fromId={d.personId} fromName={d.name} initial={d.left}
          candidates={lastConfirmed.current.filter(p => p.personId !== d.personId && !departed.some(o => o.personId === p.personId && !o.onlyIfGone))} />
      </div>
    ));
  if (state.kind === "loading") return <div>{feedback}{personFeedback}{transferPanel}{departedPanel}<PlainSection title={h.loading} busy /></div>;
  if (state.kind !== "ok") return (
    <div>
      {state.kind === "unavailable" && feedback}
      <PlainFailed title={t.title} message={failure(state.kind, t.unavailable)} retry={retry} retryLabel={t.retry} />
    </div>
  );

  const { pending, confirmed } = state.value;
  const target = hit && [...pending, ...confirmed].find(person => person.personId === hit.id);
  const ask = (action: RoleAction, personId: string, name: string) => setStep({ kind: "asking", action, personId, name });
  const leave = () => setStep({ kind: "idle" });
  const check = () => {
    leave();
    retry();
  };

  return (
    <div className={styles.groups}>
      {feedback}
      {personFeedback}
      {transferPanel}
      {departedPanel}
      <Grouped scope="admin-roles" label="Po statusu"
        initialQuery={target ? displayName(target.name, t.unnamed) : ""} queryTrigger={hit ?? undefined}
        filters={<SegmentedControl slide label="Prikaz korisnika" value={status} onChange={setStatus}
          options={[{ value: "all", label: "Svi" }, { value: "pending", label: "Čekaju potvrdu" }, { value: "confirmed", label: "Potvrđeni" }]} />}
        items={[
          ...(pending.length ? pending : [null]).map(person => ({ status: t.pending.heading, person })),
          ...(confirmed.length ? confirmed : [null]).map(person => ({ status: t.confirmed.heading, person })),
        ].filter(row => status === "all" || row.status === (status === "pending" ? t.pending.heading : t.confirmed.heading))}
        by={row => row.status}
        count={rows => rows.filter(row => row.person !== null).length}
        search={row => row.person ? displayName(row.person.name, t.unnamed) : ""}>
        {(rows, _expanded, _term, mode) => {
          const names = rows.map(row => row.status);
          const people = new Set(rows.map(row => row.person));
          // Under a group's own heading the list needs no second one.
          const list = (heading: string, content: ReactNode) => !names.includes(heading) ? null
            : mode === "flat" || mode === undefined ? <PlainSection title={heading}>{content}</PlainSection>
              : <div className={styles.people}>{content}</div>;
          return <>
            {list(t.pending.heading, pending.length === 0 ? <p>{t.pending.empty}</p> : <>
              <p>{t.pending.note}</p>
              <CalmRows dense label={t.pending.heading}>
                {pending.filter(p => people.has(p)).map((p) => {
                  const name = displayName(p.name, t.unnamed);
                  return (
                    <CalmRow key={p.personId} className={styles.person} title={name}
                      meta={p.revokedAt ? `${t.pending.revokedOn} ${dateOf(p.revokedAt)}` : undefined}
                      actions={<RowAction opens disabled={working} onClick={() => ask("confirm", p.personId, name)}>{t.confirmAction}</RowAction>} />
                  );
                })}
              </CalmRows>
            </>)}
            {list(t.confirmed.heading, confirmed.length === 0 ? <p>{t.confirmed.empty}</p> : (
              <CalmRows dense label={t.confirmed.heading}>
                {confirmed.filter(c => people.has(c)).map((c) => {
                  const name = displayName(c.name, t.unnamed);
                  return (
                    <CalmRow key={c.personId} className={styles.person} title={name}
                      meta={<>
                        <span>{t.confirmed.confirmedOn} {dateOf(c.confirmedAt)}</span>
                        {c.forReview ? <span>{t.review.note}</span> : null}
                      </>}
                      trail={c.forReview ? t.review.mark : undefined}
                      actions={<RowMore label={pa.more} name={pa.moreFor.replace("{name}", name)} disabled={working} actions={[
                        { label: t.revokeAction, danger: true, run: () => ask("revoke", c.personId, name) },
                        { label: pa.leaveAction, danger: true, run: () => setAsked({ kind: "leave", personId: c.personId, name }) },
                      ]}>
                        <RowAction opens disabled={working} onClick={() => setAsked({ kind: "expiry", personId: c.personId, name })}>{pa.expiryAction}</RowAction>
                      </RowMore>} />
                  );
                })}
              </CalmRows>
            ))}
          </>;
        }}
      </Grouped>
      <Dialog
        open={open}
        title={copy.title}
        dismissible={!working}
        onClose={leave}
        initialFocus={safe}
        error={unknown && step.kind === "done" ? outcomeLine(step.action, "unknown") : undefined}
        actions={unknown ? (
          <>
            <Button onClick={check}>{t.check}</Button>
            <RowAction ref={safe} onClick={leave}>{t.close}</RowAction>
          </>
        ) : (
          <>
            <Button busy={working} onClick={() => void send()}>
              {revoking ? t.revokeAction : t.confirmAction}
            </Button>
            <RowAction ref={safe} disabled={working} onClick={leave}>{t.cancel}</RowAction>
          </>
        )}
      >
        {step.kind !== "idle" ? <p>{t.person}: <strong>{step.name}</strong></p> : null}
        <div role="status">{step.kind === "working" ? (
          <p>{revoking ? "Opoziv uloge je u tijeku…" : "Potvrda uloge je u tijeku…"}</p>
        ) : null}</div>
        {unknown ? null : <ul>{copy.points.map((point) => <li key={point}>{point}</li>)}</ul>}
      </Dialog>
      {asked ? (
        <PersonActionDialog key={`${asked.kind}:${asked.personId}`} asked={asked} onClose={() => setAsked(null)}
          onDone={(line, left, onlyIfGone = false) => {
            setAsked(null);
            setPersonDone({ line });
            if (left && openCount(left) > 0) {
              const { personId, name } = asked;
              setDeparted(before => [...before.filter(d => d.personId !== personId), { personId, name, left, onlyIfGone }]);
            }
            retry();
          }} />
      ) : null}
    </div>
  );
}

// ---- /ustanova/kolegiji (A-03) ----------------------------------------------------------------

type Teachers = TeacherRoles["confirmed"];
type CoursesRead = { years: readonly string[]; year: string | null; courses: readonly InstitutionCourse[]; teachers: Teachers | null };

const groupLine = (outcome: GroupOutcome, done: string): string =>
  outcome === "ok" ? done : outcome === "invalid" ? g.invalid : outcome === "unknown" ? g.unknown : outcome === "forbidden" ? g.forbidden : g.ended;

type GroupToolsProps = {
  course: InstitutionCourse;
  teachers: Teachers | null;
  unnamed: string;
  /** Tells the panel what happened and, after a change, asks it to read the courses again. */
  report: (outcome: GroupOutcome, done: string) => void;
};

/** The groups of one course with a confirmed teacher for each, and a new group. Nothing is shown as done before the server says so. */
function GroupTools({ course, teachers, unnamed, report }: GroupToolsProps) {
  const t = messagesHr.institutionCourses;
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [working, setWorking] = useState(false);
  const inFlight = useRef(false);

  const run = async (action: () => Promise<GroupOutcome>, done: string, onOk: () => void) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setWorking(true);
    const outcome = await action();
    inFlight.current = false;
    setWorking(false);
    if (outcome === "ok") onOk();
    report(outcome, done);
  };

  const names = (group: InstitutionCourse["groups"][number]) => group.teachers.map((teacher) => displayName(teacher.name, unnamed)).join(", ");
  return (
    <>
      {course.groups.length === 0 ? <p className={styles.line}>{t.noGroups}</p> : course.groups.map((group) => {
        const taken = new Set(group.teachers.map((teacher) => teacher.personId));
        const options = (teachers ?? []).filter((teacher) => !taken.has(teacher.personId));
        const chosen = picked[group.groupId] ?? "";
        return (
          <ToolRow key={group.groupId} label={group.name} heading={group.name} toggle={g.assignOpen} toggleFor={group.name} formLabel={`${g.assignLabel}: ${group.name}`}
            note={<>
              <p className={styles.facts}>
                <span>{group.teachers.length === 0 ? t.noTeacher : `${group.teachers.length === 1 ? t.groupTeacher.one : t.groupTeacher.many}: ${names(group)}`}</span>{" "}
                <span>{count(group.students, t.students)}</span>
              </p>
              {group.teachers.length === 0 ? <p>{t.noTeacherNote}</p> : null}
              {teachers !== null && options.length === 0 ? <p>{g.noTeachers}</p> : null}
            </>}
            form={options.length === 0 ? null : (
              <>
                <Select label={`${g.assignLabel}: ${group.name}`} value={chosen} placeholder={g.assignPlaceholder} disabled={working}
                  options={options.map((teacher) => ({ value: teacher.personId, label: displayName(teacher.name, unnamed) }))}
                  onChange={(event) => setPicked({ ...picked, [group.groupId]: event.target.value })} />
                <Button disabled={working || chosen === ""}
                  onClick={() => void run(() => assignGroupTeacher(group.groupId, chosen), g.assigned, () => setPicked({ ...picked, [group.groupId]: "" }))}>{g.assign}</Button>
              </>
            )} />
        );
      })}
      {course.groups.length > 0 && teachers === null ? <p className={styles.line}>{g.teachersUnavailable}</p> : null}
      <ToolRow label={`${g.newGroupHeading}: ${course.name}`} heading={g.newGroupHeading} toggle={g.createOpen} toggleFor={course.name}
        form={<>
          <TextField label={g.nameLabel} hint={g.nameHint} maxLength={MAX_GROUP_NAME} value={name} disabled={working}
            onChange={(event) => setName(event.target.value)} />
          <Button disabled={working || groupName(name) === null}
            onClick={() => void run(() => createCourseGroup(course.courseId, name), g.created, () => setName(""))}>{g.create}</Button>
        </>} />
    </>
  );
}

const count = (n: number, forms: { one: string; few: string; many: string }) => `${n} ${pluralHr(n, forms.one, forms.few, forms.many)}`;

type CourseRowProps = {
  course: InstitutionCourse;
  hidden: boolean;
  meta: ReactNode;
  children: ReactNode;
};

/** One course: the name, one line of facts and one action; the team, the groups and their tools open under it. */
function CourseRow({ course, hidden, meta, children }: CourseRowProps) {
  const [open, setOpen] = useState(false);
  // Once opened, the details stay mounted, so an unfinished form survives closing and filtering.
  const [seen, setSeen] = useState(false);
  const id = `kolegij-${course.courseId}-tim`;
  return (
    <CalmRow headingLevel={2} className={[styles.course, hidden && styles.gone, !open && styles.shut].filter(Boolean).join(" ")}
      title={<span id={`kolegij-${course.courseId}`} hidden={hidden}>{course.name}</span>} meta={meta}
      actions={
        <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={seen ? id : undefined} aria-label={`${h.courseMore}, ${course.name}`}
          onClick={() => { setSeen(true); setOpen((was) => !was); }}>{h.courseMore}</button>
      }
      details={seen ? <div id={id}>{children}</div> : undefined} />
  );
}

/** The courses of one academic year with their holder, team and groups, read only. Students are counted, never named. */
export function CoursesPanel({ here }: { here?: string } = {}) {
  const hiddenFields = useHiddenCardFields();
  const t = messagesHr.institutionCourses;
  const unnamed = messagesHr.teacherRoles.unnamed;
  const [asked, setAsked] = useReturnState<string | null>("admin-courses:year", null);
  const [query, setQuery] = useReturnState("admin-courses:query", "");
  const hit = useRoleTarget("adminCourse:");
  useEffect(() => {
    if (hit) {
      setQuery("");
      setAsked(null);
    }
  }, [hit, setAsked, setQuery]);
  const [state, retry] = useRead<CoursesRead>(async () => {
    // The teachers are read whether or not a year exists: the first course of an institution needs a holder.
    const [years, roles] = await Promise.all([readAcademicYears(), readTeacherRoles()]);
    if (years.kind !== "ok") return years;
    const year = chosenYear(years.value, asked);
    if (year === null) return { kind: "ok", value: { years: years.value, year, courses: [], teachers: roles.kind === "ok" ? roles.value.confirmed : null } };
    const courses = await readAdminCourses(year);
    if (courses.kind !== "ok") return courses;
    // A failed read of the teachers is not an empty list: the groups stay, the assignment says it is unavailable.
    return { kind: "ok", value: { years: years.value, year, courses: courses.value, teachers: roles.kind === "ok" ? roles.value.confirmed : null } };
  });
  const [change, setChange] = useState<{ ok: boolean; text: string } | null>(null);
  const [next, setNext] = useState<{ name: string; fields: NewCourseFields } | null>(null);
  const [adding, setAdding] = useState(false);
  const report = useCallback((outcome: GroupOutcome, done: string) => {
    setChange({ ok: outcome === "ok", text: groupLine(outcome, done) });
    // Whatever the answer, the list is read again: an unknown outcome is settled by what the server holds.
    if (outcome === "ok" || outcome === "unknown") retryRef.current();
  }, []);
  const retryRef = useRef<() => void>(() => undefined);
  retryRef.current = retry;
  // After a handover the courses are read again, whatever the answer: the server says who holds the course now.
  const settled = useCallback((outcome: { ok: boolean; text: string } | null) => {
    setChange(outcome);
    retryRef.current();
  }, []);
  // A created course leads to the list of its own year; the list is read again even when that is the year already shown.
  const shownYear = useRef<string | null>(null);
  const created = useCallback((outcome: { academicYear: string; name: string }) => {
    setNext(null);
    setQuery("");
    setChange({ ok: true, text: nc.outcome.created.replace("{name}", outcome.name).replace("{year}", yearLabel(outcome.academicYear)) });
    if (outcome.academicYear === shownYear.current) retryRef.current();
    else setAsked(outcome.academicYear);
  }, [setAsked, setQuery]);
  // An ended sign-in goes to the sign-in and back to this page; without a page to return to it only says so.
  const ended = useCallback(() => {
    if (here !== undefined) goToSignIn(here);
    setChange({ ok: false, text: h.signedOut });
  }, [here]);
  const focused = useRef<typeof hit>(null);
  useEffect(() => {
    if (hit && !query && hit !== focused.current && state.kind === "ok" && state.value.courses.some(course => course.courseId === hit.id)) {
      focusHit(document.getElementById("kolegij-" + hit.id));
      focused.current = hit;
    }
  }, [hit, query, state]);
  useReturnScroll(state.kind === "ok");
  // A year picked in the list asks again for its own courses.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else retry();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  if (state.kind === "loading") return <PlainSection title={h.loading} busy />;
  if (state.kind !== "ok") return <PlainFailed title={t.title} message={failure(state.kind, t.unavailable)} retry={retry} retryLabel={t.retry} />;
  const { years, year, courses, teachers } = state.value;
  shownYear.current = year;
  const tools = (
    <NewCourseCard key={`new-${year ?? ""}-${years.join()}`} knownYears={years} year={year} teachers={teachers} unnamed={unnamed}
      onCreated={created} onEnded={ended} />
  );
  if (year === null) {
    return (
      <section>
        <div role="status">{change?.ok === true ? <p>{change.text}</p> : null}</div>
        <PlainSection title={t.noCourses}><p>{t.emptyNote}</p></PlainSection>
        {tools}
      </section>
    );
  }
  const names = (people: readonly { name: Parameters<typeof displayName>[0] }[]) => people.map((p) => displayName(p.name, unnamed)).join(", ");
  const matches = searchMatcher(query);
  const visible = new Set(courses.filter(course => !query.trim() || matches([
    course.name, course.holder && displayName(course.holder.name, unnamed), names(course.team),
    ...course.groups.flatMap(group => [group.name, names(group.teachers)]),
  ].join(" "))));
  return (
    <section aria-label={t.yearHeading.replace("{year}", yearLabel(year))}>
      <div role="status">{change?.ok === true ? <p>{change.text}</p> : null}</div>
      <div role="alert">{change !== null && !change.ok ? <p>{change.text}</p> : null}</div>
      <div className={styles.bar}>
        <Select label={t.yearsLabel} value={year} options={years.map((y) => ({ value: y, label: yearLabel(y) }))}
          onChange={(event) => { setQuery(""); setAsked(event.target.value); }} />
        {courses.length === 0 ? null : <>
          <SearchField fill label="Kolegij, nastavnik ili grupa" value={query} onChange={setQuery} resultCount={visible.size} />
          {/* The page's one gold button; an open form has its own. */}
          <Button tone={adding ? "secondary" : "primary"} aria-expanded={adding} onClick={() => setAdding((open) => !open)}>{nc.heading}</Button>
        </>}
      </div>
      <CourseUnits key={year} year={year} />
      {courses.length === 0 ? <PlainSection title={t.emptyYear}><p>{t.emptyNote}</p></PlainSection> : null}
      {/* Daniel 9. 12.: the form opens with one click; a year without courses shows it at once. */}
      {adding || courses.length === 0 ? tools : null}
      {courses.length > 0 && visible.size === 0 ? <p role="status">Nema kolegija za taj upit.</p> : null}
      {courses.length === 0 ? null : (
        <div className={styles.courses} hidden={!visible.size}><CalmRows dense label={t.yearHeading.replace("{year}", yearLabel(year))}>
          {/* Keep unfinished group forms mounted while filtering. */}
          {courses.map((course) => (
            <CourseRow key={course.courseId} course={course} hidden={!visible.has(course)}
              meta={<>
                {!hiddenFields.includes("students") && <span data-card-detail="students">{count(course.students, t.enrolled)}</span>}
                {(!hiddenFields.includes("holder") || course.holder === null) && <span data-card-detail="holder">{t.holder}: {course.holder === null ? t.noHolder : displayName(course.holder.name, unnamed)}</span>}
              </>}>
              {(!hiddenFields.includes("team")||!course.team.length)&&<p className={styles.line} data-card-detail="team">{t.team}: {course.team.length === 0 ? t.noTeam : names(course.team)}</p>}
              <GroupTools course={course} teachers={teachers} unnamed={unnamed} report={report} />
              <StudentActions />
              <HandoverTool course={course} year={year} unnamed={unnamed} onSettled={settled} onEnded={ended} />
              <ActionRow label={`${nc.nextYear.heading}: ${course.name}`} heading={nc.nextYear.heading} action={(
                <RowAction opens aria-label={`${nc.nextYear.action}, ${course.name}`} onClick={() => {
                  const fields = nextYearFields(course, year);
                  if (fields !== null) setNext({ name: course.name, fields });
                }}>{nc.nextYear.action}</RowAction>
              )} />
            </CourseRow>
          ))}
        </CalmRows></div>
      )}
      {next === null ? null : (
        <NextYearDialog key={`${next.name}-${next.fields.academicYear}`} courseName={next.name} fields={next.fields} knownYears={years}
          teachers={teachers} unnamed={unnamed} onCreated={created} onEnded={ended} onClose={() => setNext(null)} />
      )}
    </section>
  );
}

// ---- removal and return of a student (OPE-R03) -------------------------------------------------

/**
 * The administrator does not remove or return a student: the server lets only the course's teacher do it, so the
 * screen says so instead of offering buttons that could only be refused.
 */
export function StudentActions() {
  const t = h.student;
  return (
    <section className={styles.line} aria-label={t.heading}>
      <h3>{t.heading}</h3>
      <p>{t.teacherOnly} {t.directEnrolment}</p>
    </section>
  );
}
