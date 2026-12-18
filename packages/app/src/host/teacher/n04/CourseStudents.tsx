"use client";

import { InlineChoice } from "../../shared/InlineChoice";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Dialog, LinkArrow, SearchField, searchMatcher, Select, TaskCard, TaskCardLink, TaskCardList } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/shell/nav";
import { focusHit, useRoleTarget } from "../../shell/search/role-target";
import { useHost } from "../../context";
import { TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import {
  extensionLine, groupOptions, listedStudents, loadRoster, notStartedCount, revisionLine, seminarDocumentId, stateLine, stateOptions,
  unavailablePort, workLabel,
  changeLine, type CourseStudentsPort, type RosterData, type RosterRead, type StateFilter, type StudentChange, type StudentChangeAction,
  type StudentOrder,
} from "./model";
import { courseStudentsMessages as text } from "./messages.hr";
import { aggregatePath } from "../course-aggregate/model";
import { issueCodePath } from "../assignment-card/model";
import { signInWhenSignedOut } from "./port";
import { groupPath } from "../group-overview/model";
import { groupOverviewMessages as groupText } from "../group-overview/messages.hr";
import CourseAssistantCard from "../course-assistant/CourseAssistantCard";
import { courseSlot } from "../../student/home/desk";
import type { CourseAssistantPort } from "../course-assistant/port";
import { EMPTY, pruneTo, toggle, type Selection, type Subject } from "../submissions/skupno/model";
import type { SkupnoPort } from "../submissions/skupno/port";
import SkupnoBar, { SelectOne } from "../submissions/skupno/SkupnoBar";
import { skupnoMessages as bulkText } from "../submissions/skupno/messages.hr";

/**
 * N-04 "Popis studenata" (WEB-2143): every student across the assignments of the course, alphabetical,
 * the state of each work in words, "Čeka doradu" as text only. A port with `change` adds removal and permitted
 * return (F4-PM1-R09), each after a confirmation; the server decides who may (403 is said, not hidden).
 * A failed read says "unavailable" with a button, never an empty list.
 */
export default function CourseStudents({ courseId, port = unavailablePort, assistant, skupno, announcements }: {
  courseId: string; port?: CourseStudentsPort;
  /** NF-N-SKUPNO-WEB: the bulk actions over the students ticked; without a port the list has no checkboxes. */
  skupno?: SkupnoPort;
  /** NF-N-OBJAVA-WEB: "Nova objava" and the list of earlier announcements of the course (CourseAnnouncements); the route passes it. */
  announcements?: ReactNode;
  /** F4-PM1-R07: the course's switch of the Asistent; without a port the card is not shown. */
  assistant?: CourseAssistantPort;
}) {
  const { base } = useHost();
  const [read, setRead] = useState<RosterRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [group, setGroup] = useState("");
  const [state, setState] = useState<StateFilter>("");
  const [order, setOrder] = useState<StudentOrder>("surname");
  const [query, setQuery] = useState("");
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
  const title = data?.courseName ? text.courseTitle(data.courseName) : text.title;
  const options = data === null ? [] : groupOptions(data.students);
  const match = searchMatcher(query);
  const shown = data === null ? [] : listedStudents(data.students, options.some((o) => o.value === group) ? group : "", state, order)
    .filter(student => match(student.name ?? text.noName));
  // NF-N-SKUPNO-WEB: the bulk actions act on one assignment; each listed student is a subject of it.
  const assignments = new Map<string, string>();
  for (const s of data?.students ?? []) for (const w of s.works) if (!assignments.has(w.assignmentId)) assignments.set(w.assignmentId, w.title ? `${workLabel(w)}: ${w.title}` : workLabel(w));
  const chosenAssignment = assignments.has(bulkAssignment) ? bulkAssignment : "";
  const subjects: readonly Subject[] = shown.map((s) => {
    const work = s.works.find((w) => w.assignmentId === chosenAssignment);
    return { key: s.studentId, name: s.name ?? text.noName, studentId: work === undefined ? null : s.studentId, documentId: work?.documentId ?? null };
  });
  const selection = pruneTo(picked.courseId === courseId ? picked.keys : EMPTY, subjects);
  const choose = (keys: Selection) => setPicked({ courseId, keys: pruneTo(keys, subjects) });
  // Every student of the course in the course's hue, as on the student's own cards.
  const slot = courseSlot(data?.courseName ?? "");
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
        <TaskCardList>
          {removed.map((r) => (
            <TaskCard key={r.studentId} as="li" slot={slot} title={r.name}
              tools={<Button tone="secondary" size="small" disabled={working}
                onClick={() => setAsk({ op: "return", studentId: r.studentId, name: r.name })}>{text.allowReturn}</Button>} />
          ))}
        </TaskCardList>
      </section>
  );

  return (
    <TeacherPage title={title} lead={text.lead} loading={text.loading} read={teacherRead} retry={() => setAttempt((n) => n + 1)}
      unavailable={text.unavailable} retryLabel={text.retry}
      actions={() => <a className="btn secondary" href={appHref(base, aggregatePath(courseId))}>{text.aggregateLink}<LinkArrow /></a>}
      ready={(roster) => roster.students.length === 0 ? (
        <>
        <section className="card center" aria-labelledby="n04-prazno">
          <h2 id="n04-prazno">{text.emptyTitle}</h2>
          <p className="note">{text.emptyBody}</p>
          <a className="btn" href={appHref(base, issueCodePath(courseId))}>{text.emptyAction}<LinkArrow /></a>
        </section>
        {announcements}
        {removedSection}
        {assistantCard}
        {dialog}
        </>
      ) : (
        <>
          <p className="note" role="status" data-testid="n04-not-started">{text.notStartedCount(notStartedCount(roster.students))}</p>
          <SearchField fill inputRef={search} label={text.search} value={query} onChange={setQuery} resultCount={shown.length} />
          <div className="acts" role="group" aria-label={text.filter}>
            {options.length > 0 && (
              <Select label={text.filter} options={[...options]} value={options.some((o) => o.value === group) ? group : ""}
                onChange={(event) => setGroup(event.target.value)} />
            )}
            {options.some((o) => o.value === group) && group !== "" && (
              <a className="btn secondary" data-testid="n04-group-overview" href={appHref(base, groupPath(courseId, group))}>{groupText.openOverview(group)}<LinkArrow /></a>
            )}
            <Select label={text.stateLabel} options={[...stateOptions(roster.students)]} value={state}
              onChange={(event) => setState(event.target.value as StateFilter)} />
            <InlineChoice<StudentOrder> label={text.orderLabel} value={order} onChange={setOrder}
              options={[{ value: "surname", label: text.orderSurname }, { value: "state", label: text.orderState }]} />
            {(state || group) && (
              <Button tone="secondary" size="small" onClick={() => { clearFilters(); search.current?.focus(); }}>{text.clearFilters}</Button>
            )}
          </div>
          {done !== null && (done.outcome === "done" || done.outcome === "nothing"
            ? <p className="note" role="status" data-testid="n04-change">{changeLine(done.op, done.outcome)}</p>
            : <p className="note" role="alert" data-testid="n04-change">{changeLine(done.op, done.outcome)}</p>)}
          {shown.length === 0 && <p className="note" role="status">{text.noMatch}</p>}
          {skupno !== undefined && shown.length > 0 && (
            <SkupnoBar subjects={subjects} selection={selection} onSelection={choose} assignmentId={chosenAssignment === "" ? null : chosenAssignment} port={skupno}>
              <Select label={bulkText.assignmentLabel} placeholder={bulkText.noAssignment} value={chosenAssignment}
                onChange={(event) => setBulkAssignment(event.target.value)}
                options={[...assignments].map(([value, label]) => ({ value, label }))} />
            </SkupnoBar>
          )}
          <TaskCardList>
            {shown.map((student) => {
              const name = student.name ?? text.noName;
              const docs = student.works.map(seminarDocumentId).filter((doc): doc is string => doc !== null);
              // One student, one card: the name and group, each work's state in words, the seminar paper to
              // open, and the removal and the return behind the chevron (DIZ-KARTICE-STUDENTI).
              return (
                <TaskCard key={student.studentId} as="li" slot={slot} marks={{ "data-testid": "n04-student" }}
                  title={<span id={`n04-name-${student.studentId}`} className="title">{name}{student.group ? `, ${student.group}` : ""}</span>}
                  meta={student.works.length === 0 ? <span>{text.noWorks}</span> : student.works.map((work) => {
                    const waits = revisionLine(work);
                    const extended = extensionLine(work);
                    return <span key={work.assignmentId} data-testid="n04-work">{workLabel(work)}: {stateLine(work)}.{extended === null ? "" : ` ${extended}`}{waits === null ? "" : ` ${waits}`}</span>;
                  })}
                  action={docs.length === 0 ? null : docs.map((doc, i) => (
                    <TaskCardLink key={doc} tone={i === 0 ? "primary" : "secondary"} href={appHref(base, `/nastavnik/rad/${encodeURIComponent(doc)}`)}>{text.openSeminar}</TaskCardLink>
                  ))}
                  details={port.change === undefined ? undefined : (
                    <span className="acts">
                      <Button tone="secondary" size="small" disabled={working}
                        onClick={() => setAsk({ op: "remove", studentId: student.studentId, name })}>{text.remove}</Button>
                      <Button tone="secondary" size="small" disabled={working}
                        onClick={() => setAsk({ op: "return", studentId: student.studentId, name })}>{text.allowReturn}</Button>
                    </span>
                  )}
                  foot={skupno === undefined ? undefined : (
                    <SelectOne subject={subjects.find((x) => x.key === student.studentId)!} selection={selection} onChange={(key) => choose(toggle(selection, key))} />
                  )}
                  detailsLabel={text.actionsFor(name)} detailsId={`n04-upis-${student.studentId}`} />
              );
            })}
          </TaskCardList>
          {announcements}
          {removedSection}
          {assistantCard}
          {dialog}
        </>
      )} />
  );
}
