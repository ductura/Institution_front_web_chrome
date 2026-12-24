"use client";

import step from "./FirstStep.module.css";

import layout from "./roster.module.css";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { InlineChoice } from "../../shared/InlineChoice";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Dialog, LinkArrow, SearchField, searchMatcher, Select } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/shell/nav";
import { focusHit, useRoleTarget } from "../../shell/search/role-target";
import { useHost } from "../../context";
import { TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import {
  extensionLine, gradedCount, groupOptions, lastActivity, whenHr, listedStudents, loadRoster, notStartedCount, revisionLine, seminarDocumentId, stateLine, stateOptions,
  unavailablePort, workLabel,
  changeLine, type CourseStudentsPort, type RosterData, type RosterRead, type StateFilter, type StudentChange, type StudentChangeAction,
  type StudentOrder,
} from "./model";
import { courseStudentsMessages as text } from "./messages.hr";
import { newAnnouncementText } from "./announcements/messages.hr";
import { aggregatePath } from "../course-aggregate/model";
import { issueCodePath } from "../assignment-card/model";
import { signInWhenSignedOut } from "./port";
import { downloadRosterCsv, submittedCount } from "./export";
import { groupPath } from "../group-overview/model";
import { groupOverviewMessages as groupText } from "../group-overview/messages.hr";
import CourseAssistantCard from "../course-assistant/CourseAssistantCard";

import type { CourseAssistantPort } from "../course-assistant/port";
import { EMPTY, pruneTo, toggle, type Selection, type Subject } from "../submissions/skupno/model";
import type { SkupnoPort } from "../submissions/skupno/port";
import SkupnoBar from "../submissions/skupno/SkupnoBar";
import { skupnoMessages as bulkText } from "../submissions/skupno/messages.hr";

/**
 * N-04 "Popis studenata" (WEB-2143): every student across the assignments of the course, alphabetical,
 * the state of each work in words, "Čeka doradu" as text only. A port with `change` adds removal and permitted
 * return (F4-PM1-R09), each after a confirmation; the server decides who may (403 is said, not hidden).
 * A failed read says "unavailable" with a button, never an empty list.
 */
type CourseStudentsProps = {
  courseId: string; port?: CourseStudentsPort;
  /** NF-N-SKUPNO-WEB: the bulk actions over the students ticked; without a port the list has no checkboxes. */
  skupno?: SkupnoPort;
  /** NF-N-OBJAVA-WEB: "Nova objava" and the list of earlier announcements of the course (CourseAnnouncements); the route passes it. */
  announcements?: ReactNode | ((course: string, group: string) => ReactNode);
  /** F4-PM1-R07: the course's switch of the Asistent; without a port the card is not shown. */
  assistant?: CourseAssistantPort;
};

export default function CourseStudents(props: CourseStudentsProps) {
  return <CourseRoster key={props.courseId} {...props} />;
}

function CourseRoster({ courseId, port = unavailablePort, assistant, skupno, announcements }: CourseStudentsProps) {
  const { base } = useHost();
  const [read, setRead] = useState<RosterRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [group, setGroup] = useReturnState("teacher-roster:group:" + courseId, "");
  const [state, setState] = useReturnState<StateFilter>("teacher-roster:state:" + courseId, "");
  const [order, setOrder] = useReturnState<StudentOrder>("teacher-roster:order:" + courseId, "surname");
  const [query, setQuery] = useReturnState("teacher-roster:query:" + courseId, "");
  const search = useRef<HTMLInputElement>(null);
  const clearFilters = () => { setGroup(""); setState(""); setQuery(""); };
  const hit = useRoleTarget("student:" + courseId + ":");
  useEffect(() => {
    if (hit) clearFilters();
  }, [hit]);
  const focused = useRef<typeof hit>(null);
  useEffect(() => {
    if (hit && hit !== focused.current && read?.kind === "ready" && !group && !state && !query) {
      focusHit(document.getElementById("n04-name-" + hit.id));
      focused.current = hit;
    }
  }, [hit, read, group, state, query]);

  const [ask, setAsk] = useState<{ op: StudentChangeAction; studentId: string; name: string } | null>(null);
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState<{ op: StudentChangeAction; outcome: StudentChange } | null>(null);
  // Students removed here stay offered for "Dopusti povratak": the roster no longer lists them.
  const [removed, setRemoved] = useState<readonly { studentId: string; name: string }[]>([]);
  const [picked, setPicked] = useState<{ courseId: string; keys: Selection }>({ courseId, keys: EMPTY });
  const [bulkAssignment, setBulkAssignment] = useState("");
  const inFlight = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);

  const send = async () => {
    if (ask === null || port.change === undefined || inFlight.current) return;
    inFlight.current = true;
    setWorking(true);
    let outcome: StudentChange;
    try { outcome = await port.change(ask.op, courseId, ask.studentId); } catch { outcome = "unknown"; }
    inFlight.current = false;
    setWorking(false);
    setDone({ op: ask?.op, outcome });
    setAsk(null);
    // A removal or a return that changed something: read the roster again, never patch it by hand.
    if (outcome === "done") {
      setAttempt((n) => n + 1);
      const { studentId, name } = ask;
      setRemoved((list) => ask?.op === "remove"
        ? (list.some((r) => r.studentId === studentId) ? list : [...list, { studentId, name }])
        : list.filter((r) => r.studentId !== studentId));
    }
  };

  useEffect(() => {
    let live = true;
    setRead(null);
    void loadRoster(port, courseId).then((next) => {
      if (!live) return;
      signInWhenSignedOut(next, base, courseId);
      setRead(next);
    });
    return () => { live = false; };
  }, [courseId, port, attempt, base]);

  const data = read?.kind === "ready" ? read.data : null;
  useReturnScroll(data !== null && !hit);
  const title = data?.courseName ? text.courseTitle(data.courseName) : text.title;
  const options = data === null ? [] : groupOptions(data.students);
  const match = searchMatcher(query);
  // A list of a state that was not read may miss students: no count and no "nobody"; the notice says why.
  const unknownList = data?.unread?.some((unread) => unread === state) ?? false;
  const visibleGroup = options.some((o) => o.value === group) ? group : "";
  const shown = data === null ? [] : listedStudents(data.students, visibleGroup, state, order)
    .filter(student => match(student.name ?? text.noName));
  // NF-N-SKUPNO-WEB: the bulk actions act on one assignment; each listed student is a subject of it.
  const assignments = new Map<string, string>();
  for (const s of data?.students ?? []) for (const w of s.works) if (!assignments.has(w.assignmentId)) assignments.set(w.assignmentId, w.title ? `${workLabel(w)}: ${w.title}` : workLabel(w));
  const chosenAssignment = assignments.has(bulkAssignment) ? bulkAssignment : "";
  const subjects: readonly Subject[] = shown.map((s) => {
    const work = s.works.find((w) => w.assignmentId === chosenAssignment);
    return { key: s.studentId, name: s.name ?? text.noName, studentId: work === undefined ? null : s.studentId, documentId: work?.documentId ?? null,
      submissionRevision: work?.status === "submitted" ? work.version ?? undefined
        : work?.status === "unknown" || work?.version != null ? undefined : null };
  });
  const selection = pruneTo(picked.courseId === courseId ? picked.keys : EMPTY, subjects);
  const choose = (keys: Selection) => setPicked({ courseId, keys: pruneTo(keys, subjects) });
  const [managing, setManaging] = useReturnState<string | null>("teacher-roster:managing:" + courseId, null);
  const teacherRead: TeacherRead<RosterData> | null = read === null ? null : read.kind === "ready" ? { kind: "ready", value: read.data } : { kind: read.kind };

  const assistantCard = assistant === undefined ? null : <CourseAssistantCard courseId={courseId} port={assistant} onSignedOut={() => signInWhenSignedOut({ kind: "signedOut" }, base, courseId)} />;

  const dialog = (
    <Dialog open={ask !== null} dismissible={!working} onClose={() => setAsk(null)} initialFocus={safe}
      title={ask === null ? "" : ask?.op === "return" ? text.returnTitle(ask.name) : text.removeTitle(ask.name)}
      actions={(
        <>
          <Button tone={ask?.op === "return" ? "primary" : "danger"} busy={working} onClick={() => void send()}>{ask?.op === "return" ? text.allowReturn : text.remove}</Button>
          <Button ref={safe} tone="secondary" disabled={working} onClick={() => setAsk(null)}>{text.cancel}</Button>
        </>
      )}>
      <p>{ask?.op === "return" ? text.returnNote : text.removeNote}</p>
    </Dialog>
  );

  const removedSection = removed.length === 0 ? null : (
    <section aria-label={text.removedHeading} data-testid="n04-removed">
        <h3>{text.removedHeading}</h3>
        <ul className={layout.students}>
          {removed.map((r) => (
            <li className={layout.person} key={r.studentId}>
              <strong>{r.name}</strong>
              <Button tone="secondary" size="small" disabled={working}
                onClick={() => setAsk({ op: "return", studentId: r.studentId, name: r.name })}>{text.allowReturn}</Button>
            </li>
          ))}
        </ul>
      </section>
  );

  const afterRoster = (
    <div className={layout.followup}>
      {typeof announcements === "function" ? announcements(data?.courseName ?? "", visibleGroup) : announcements}
      {removedSection}
      {assistantCard}
    </div>
  );

  return (
    <TeacherPage align="start" title={title} lead={text.lead} loading={text.loading} read={teacherRead} retry={() => setAttempt((n) => n + 1)}
      unavailable={text.unavailable} retryLabel={text.retry}
      actions={() => (
        <div className={layout.shortcuts}>
          <a className={layout.back} href={appHref(base, `/nastavnik/moji-kolegiji/${encodeURIComponent(courseId)}`)}>Natrag na kolegij</a>
          <a className={layout.summary} href={appHref(base, aggregatePath(courseId))}>{text.aggregateLink}</a>
          {announcements && <a className="btn" href={visibleGroup && typeof announcements === "function" ? "#objava-grupi" : "#nova-objava"}>{newAnnouncementText.open}{visibleGroup && typeof announcements === "function" ? " – " + visibleGroup : ""}</a>}
        </div>
      )}
      ready={(roster) => roster.students.length === 0 ? (
        <>
        <section className={step.start} aria-labelledby="n04-prazno">
          <h2 id="n04-prazno">{text.emptyTitle}</h2>
          <p className="note">{text.emptyBody}</p>
          <a className="btn" href={appHref(base, issueCodePath(courseId))}>{text.emptyAction}</a>
        </section>
        {afterRoster}
        {dialog}
        </>
      ) : (
        <>
          <div className={layout.roster} data-selected={selection.size > 0}>
            <div className={layout.toolbar}>
              <div role="group" aria-label="Brzi odabir studenata" className={layout.segments}>
                {(["", "submitted", "writing", "notStarted"] as const).map(value => (
                  <button type="button" key={value} aria-pressed={state === value} onClick={() => setState(value)}>
                    {value === "" ? text.allGroups : value === "writing" ? text.writing : text.stateFilter[value]}
                  </button>
                ))}
              </div>
              <p className={layout.count} role="status" data-testid="n04-not-started">{text.notStartedCount(notStartedCount(roster.students))}</p>
            </div>
            <SearchField fill inputRef={search} label={text.search} placeholder="Ime ili prezime" value={query} onChange={setQuery} resultCount={shown.length} />
            <div className={layout.filters} role="group" aria-label={text.filter}>
              {options.length > 0 && (
                <Select label={text.filter} options={[...options]} value={visibleGroup}
                  onChange={(event) => setGroup(event.target.value)} />
              )}
              {options.some((o) => o.value === group) && group !== "" && (
                <a className="btn secondary" data-testid="n04-group-overview" href={appHref(base, groupPath(courseId, group))}>{groupText.openOverview(group)}<LinkArrow /></a>
              )}
              <Select label={text.stateLabel} options={[...stateOptions(roster.students, roster.unread)]} value={state}
                onChange={(event) => setState(event.target.value as StateFilter)} />
              {(state || group || query) && (
                <Button tone="secondary" size="small" onClick={() => { clearFilters(); search.current?.focus(); }}>{text.clearFilters}</Button>
              )}
            </div>
            {done !== null && (done.outcome === "done" || done.outcome === "nothing"
              ? <p className="note" role="status" data-testid="n04-change">{changeLine(done.op, done.outcome)}</p>
              : <p className="note" role="alert" data-testid="n04-change">{changeLine(done.op, done.outcome)}</p>)}
            {roster.unread !== undefined && (
              <div className="note" role="status" data-testid="n04-unread">
                {roster.unread.map((state) => text.unreadNote[state]).join(" ")} {text.unreadHint}{" "}
                <Button tone="secondary" size="small" onClick={() => setAttempt((n) => n + 1)}>{text.retry}</Button>
              </div>
            )}
            {shown.length === 0 && !unknownList && <p className="note" role="status">{text.noMatch}</p>}
            {skupno !== undefined && shown.length > 0 && (
              <SkupnoBar subjects={subjects} selection={selection} onSelection={choose} assignmentId={chosenAssignment === "" ? null : chosenAssignment} port={skupno}
                workHref={(doc) => appHref(base, `/nastavnik/rad/${encodeURIComponent(doc)}`)}>
                <Select label={bulkText.assignmentLabel} placeholder={bulkText.noAssignment} value={chosenAssignment}
                  onChange={(event) => setBulkAssignment(event.target.value)}
                  options={[...assignments].map(([value, label]) => ({ value, label }))} />
              </SkupnoBar>
            )}
            <div className={layout.listHeading}>
              <h2>Studenti {!unknownList && <span>{shown.length}</span>}</h2>
              <InlineChoice<StudentOrder> label={text.orderLabel} value={order} onChange={setOrder}
                options={[{ value: "surname", label: text.orderSurname }, { value: "state", label: text.orderState }]} />
            </div>
            <ul className={layout.students}>
              {shown.map(({ studentId, name: display, works, group: studentGroup }) => {
                const name = display ?? text.noName;
                const expanded = managing === studentId;
                const title = <span id={`n04-name-${studentId}`} className="title">{name}{studentGroup && <span className={layout.group}>, {studentGroup}</span>}</span>;
                const count = submittedCount({ studentId, name: display, works, group: studentGroup });
                const single = works.length === 1 ? works[0] : undefined;
                const waiting = works.some(work => revisionLine(work) !== null);
                const writing = works.filter(work => work.status === "writing").length;
                const tone = waiting ? undefined : single?.status ?? (count.total && count.submitted === count.total ? "submitted" : undefined);
                const submitted = text.submittedOf(count.submitted, count.total);
                const summary = waiting ? text.stateFilter.revision
                  : single?.status === "submitted" ? text.stateFilter.submitted
                  : single ? stateLine(single) : works.length ? submitted : text.noWorks;
                const interactive = port.change !== undefined || works.length > 0;
                const identity = (
                  <>
                    {title}
                    <span className={layout.state} data-work-state={tone}
                      id={`n04-state-${studentId}`}>{summary}
                      {!waiting && !single && writing > 0 && <span className={layout.writingCount} data-work-state="writing">{text.writing}: {writing}</span>}
                    </span>
                  </>
                );
                return (
                  <li key={studentId} data-return-row={studentId} data-testid="n04-student">
                    <div className={layout.person}>
                      {skupno !== undefined && (
                        <label>
                          <input type="checkbox" checked={selection.has(studentId)} aria-label={bulkText.selectOne(name)}
                            onChange={() => choose(toggle(selection, studentId))} />
                        </label>
                      )}
                      {interactive ? (
                        <button className={layout.toggle} type="button"
                          aria-expanded={expanded}
                          aria-controls={`n04-upis-${studentId}`} onClick={() => setManaging(expanded ? null : studentId)}>
                          {port.change && <span className={layout.actionPrefix}>{text.actionsPrefix} </span>}
                          {identity}
                        </button>
                      ) : <div className={layout.staticRow}>{identity}</div>}
                    </div>
                    <div className={layout.details} hidden={!expanded} id={`n04-upis-${studentId}`}>
                      {works.length > 0 && <p data-testid="n04-predano">{submitted}</p>}
                      {(() => {
                        const student = { studentId, name: display, works, group: studentGroup };
                        const activity = lastActivity(student);
                        const graded = gradedCount(student);
                        const when = activity.kind === "at" ? whenHr(activity.iso) : null;
                        return (
                          <>
                            {activity.kind !== "unknown" && <p data-testid="n04-aktivnost">{when === null ? text.noActivity : text.lastActivity(when)}</p>}
                            {graded !== null && <p data-testid="n04-ocijenjeno">{text.gradedOf(graded.graded, graded.submitted)}</p>}
                          </>
                        );
                      })()}
                      <div className={layout.works}>
                        {works.map((work) => {
                          const waits = revisionLine(work);
                          const extended = extensionLine(work);
                          const doc = seminarDocumentId(work);
                          const label = workLabel(work);
                          return (
                            <div key={work.assignmentId} className={layout.work} data-testid="n04-work">
                              <div>
                                <strong>{work.title && work.title !== label ? `${label}: ${work.title}` : label}</strong>
                                <div data-work-state={work.status}>{stateLine(work)}.</div>
                                {extended && <div>{extended}</div>}
                                {waits && <div>{waits}</div>}
                              </div>
                              {doc && <a className="btn small" href={appHref(base, `/nastavnik/rad/${encodeURIComponent(doc)}`)}>{text.openSeminar}</a>}
                            </div>
                          );
                        })}
                      </div>
                      {expanded && port.change !== undefined && (
                        <div className={layout.actions}>
                          <Button tone="secondary" size="small" disabled={working}
                            onClick={() => setAsk({ op: "remove", studentId, name })}>{text.remove}</Button>
                          <Button tone="secondary" size="small" disabled={working}
                            onClick={() => setAsk({ op: "return", studentId, name })}>{text.allowReturn}</Button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {shown.length > 0 && (
              <div className={layout.export}>
                <Button tone="secondary" size="small" data-testid="n04-izvoz" aria-describedby="n04-izvoz-napomena"
                  onClick={() => downloadRosterCsv(shown, data?.courseName)}>{text.exportCsv}</Button>
                <p className="note" id="n04-izvoz-napomena">{text.exportNote}</p>
              </div>
            )}
          </div>
          {afterRoster}
          {dialog}
        </>
      )} />
  );
}
