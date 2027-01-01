"use client";
import {useHiddenCardFields} from "../../settings/display/CardFields";

import { DeskParts } from "../../settings/display/DeskSettings";
import step from "../n04/FirstStep.module.css";

import { useReturnState } from "../../shared/return-state";
import { useTableVisit } from "../../shared/useTableVisit";
import { Grouped } from "../../shared/Grouped";
import { useEffect, useState, type ReactNode } from "react";

import { DataTable, LinkArrow, SegmentedControl, Select, TaskCard, TaskCardLink, TaskCardList, searchMatcher } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/shell/nav";
import { goToSignIn } from "../../../../../../src/client/api";
import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import {
  afterDeadlineText, allRows, cardDeadline, filteredRows, groupFilterOptions, stateFilterOptions, recordFilterOptions, type N17StateFilter, type N17RecordFilter, type N17Order, deadlineText, loadN17, recordText, revisionText, sortedRows, stateText, summaryLine, timeText,
  unavailablePort, workHref, type N17Card, type N17Port, type N17Row, type N17Read,
} from "./model";
import { rosterPath } from "../n04/model";
import { courseStudentsMessages } from "../n04/messages.hr";
import { n17Messages as text } from "./messages.hr";
import ExportActions from "./ExportActions";
import { exportCourses } from "./export";
import styles from "./overview.module.css";

/**
 * N-17 "Zbirni pregled" (WEB-2149): one card per assignment with a meta line and a task card per student,
 * sorted by surname, no ranking and no grade. A failed read says so with a button, never an empty list.
 */
/** `today` (NTE-PLO-1) stands above the table, in every state of the page. */
export default function N17Overview({ port = unavailablePort, initialView = "list", today }: { port?: N17Port; initialView?: "table" | "list"; today?: ReactNode }) {
  const [view, setView] = useReturnState<string>("overview:view", initialView);
  const { base } = useHost();
  const [read, setRead] = useState<N17Read | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [stateFilter, setStateFilter] = useReturnState<N17StateFilter>("overview:state", "");
  const [groupFilter, setGroupFilter] = useReturnState("overview:group", "");
  const [recordFilter, setRecordFilter] = useReturnState<N17RecordFilter>("overview:record", "");
  const [order, setOrder] = useReturnState<N17Order>("overview:order", "surname");
  // A chosen group that the read no longer has counts as "all": the select, the rows and "Očisti filtre" agree.
  const rows = read?.kind === "ready" ? allRows(read.cards) : [];
  const groups = groupFilterOptions(rows);
  const group = groups.some((o) => o.value === groupFilter) ? groupFilter : "";
  // Keep even empty groups selectable so a change of state never silently resets the group.
  const groupCounts = new Map<string, number>();
  for (const row of filteredRows(rows, stateFilter, "", recordFilter)) {
    const key = row.group || "";
    groupCounts.set("", (groupCounts.get("") ?? 0) + 1);
    if (key) groupCounts.set(key, (groupCounts.get(key) ?? 0) + 1);
  }

  useEffect(() => {
    let live = true;
    setRead(null);
    void loadN17(port).then((next) => {
      if (!live) return;
      if (next.kind === "signedOut") goToSignIn(appHref(base, "/nastavnik/zbirni-pregled"));
      setRead(next);
    });
    return () => { live = false; };
  }, [port, attempt, base]);

  const retry = () => setAttempt((n) => n + 1);
  const teacherRead: TeacherRead<readonly N17Card[]> | null = read === null ? null : read.kind === "ready" ? { kind: "ready", value: read.cards } : { kind: read.kind };
  const task = (id: string, rest: string) => appHref(base, `/nastavnik/zadatak/${encodeURIComponent(id)}/${rest}`);
  // NZ-2: the overview of one course (from its card) says so and leads back to all courses.
  const scope = read?.kind === "ready" && read.course !== undefined ? (
    <p className="meta">{text.courseScope(read.course)} <a href={appHref(base, "/nastavnik/zbirni-pregled")}>{text.allCourses}<LinkArrow /></a></p>
  ) : null;
  return (
    <TeacherPage align="start" title={text.title} lead={today ? "" : text.lead} loading={text.loading} read={teacherRead} retry={retry}
      unavailable={text.unavailable} retryLabel={text.retry} notice={today ? <>{scope}{today}</> : scope}
      ready={(cards) => cards.length === 0 ? (
        <section className={step.start} aria-labelledby="n17-prazno">
          <h2 id="n17-prazno">{text.emptyTitle}</h2>
          <p className="note">{text.emptyBody}</p>
          <a className="btn" href={appHref(base, "/nastavnik/zadatak/novi")}>{text.emptyAction}<LinkArrow /></a>
        </section>
      ) : (
        <DeskParts board="teacher" header={<>
          {/* With "Što danas" above, the description of the table belongs to the table. */}
          {today ? <p className="note">{text.lead}</p> : null}
          <div className={styles.filters} role="group" aria-label={text.filters.label} data-testid="n17-filters">
            <SegmentedControl className={styles.view} slide label="Način prikaza" value={view} onChange={setView}
              options={[{ value: "table", label: "Tablica" }, { value: "list", label: "Popis" }]} />
            <Select label={text.filters.stateLabel} options={[...stateFilterOptions(filteredRows(rows, "", group, recordFilter))]} value={stateFilter}
              onChange={(event) => setStateFilter(event.target.value as N17StateFilter)} />
            {groups.length > 0 && (
              <Select label={text.filters.groupLabel} options={groups.map(({ value }) => ({
                value, label: `${value || text.filters.allGroups} (${groupCounts.get(value) ?? 0})`,
              }))} value={group}
                onChange={(event) => setGroupFilter(event.target.value)} />
            )}
            {rows.some((r) => r.submitted) || recordFilter !== "" ? (
              <Select label={text.filters.recordLabel} options={[...recordFilterOptions(filteredRows(rows, stateFilter, group))]} value={recordFilter}
                onChange={(event) => setRecordFilter(event.target.value as N17RecordFilter)} />
            ) : null}
            <Select label={text.filters.orderLabel} value={order} onChange={(event) => setOrder(event.target.value as N17Order)}
              options={[{ value: "surname", label: text.filters.bySurname }, { value: "submitted", label: text.filters.bySubmitted }]} />
            {stateFilter !== "" || group !== "" || recordFilter !== "" ? (
              <button type="button" className="btn secondary" onClick={() => { setStateFilter(""); setGroupFilter(""); setRecordFilter(""); }}>{text.filters.clear}</button>
            ) : null}
          </div>
          {exportCourses(cards).length === 0 ? null : (
            <details className={styles.downloads} aria-labelledby="n17-izvoz-kolegiji" data-testid="n17-course-exports">
              <summary className={styles.exports}><h2 id="n17-izvoz-kolegiji">{text.export.coursesHeading}</h2></summary>
              {exportCourses(cards).map((course) => (
                <ExportActions key={course.id} scope="course" id={course.id} label={course.name} noteId={`n17-izvoz-kolegij-${course.id}`} />
              ))}
            </details>
          )}
        </>} timeline={
          <div className={styles.legend}>
            <span>{text.filters.state.submitted}</span>
            <span>{"U pisanju"}</span>
            <span>{text.other}</span>
          </div>
        } tasks={
          <Grouped items={cards} summary={items => <SubmissionLine cards={items} group={group} />} label="Po kolegiju" scope="teacher-works" by={card=>card.courseName}
            identity={card=>card.courseId??card.courseName}
            search={card => {
              const title = [card.title, card.courseName].join(" ");
              return card.rows?.length ? card.rows.map(row => title + " " + row.name) : title;
            }}
            alternative={{label:"Po statusu",by:card=>card.rows===null?"Nedostupno":card.rows.length===0?"Bez studenata":card.rows.every(row=>row.submitted)?"Svi predali":"Čeka predaje"}}>
          {(grouped, expanded = true, term = "") => grouped.map((card) => {
            const match = searchMatcher(term);
            const shown = (rows: readonly N17Row[]) => filteredRows(rows, stateFilter, group, recordFilter)
              .filter(row => !term || match([card.title, card.courseName, row.name].join(" ")));
            return (
            <section key={card.assignmentId} className={styles.assignment} aria-labelledby={`n17-${card.assignmentId}`} data-testid="n17-card">
              <h2 id={`n17-${card.assignmentId}`}>{text.cardTitle(card.courseName, card.title)}</h2>
              {cardDeadline(card, Date.now()) === null ? null : <p className="meta">{cardDeadline(card, Date.now())}</p>}
              <div className={`acts ${styles.taskActions}`} role="group" aria-label={`${text.taskActions}: ${card.title}`}>
                <a className="btn secondary small" href={task(card.assignmentId, "predaje")}>{text.submissions}<LinkArrow /></a>
                {card.role === "holder" ? <a className="btn secondary small" href={task(card.assignmentId, "produljenje")}>{text.extension}<LinkArrow /></a> : null}
                {card.role === "holder" ? <a className="btn secondary small" href={task(card.assignmentId, "merlin")}>{text.merlin}<LinkArrow /></a> : null}
              </div>
              <ExportActions scope="assignment" id={card.assignmentId} label={card.title} noteId={`n17-izvoz-${card.assignmentId}`} />
              {card.rows === null ? (
                <>
                  <p className="note" role="alert">{text.cardUnavailable}</p>
                  <div className="acts"><button type="button" className="btn secondary" onClick={retry}>{text.retry}</button></div>
                </>
              ) : card.rows.length === 0 ? (
                <p className="note">{text.noStudents} {card.courseId && (
                  <a href={appHref(base, rosterPath(card.courseId))}>{courseStudentsMessages.link}</a>
                )}</p>
              ) : (
                <>
                  <p className="meta">{summaryLine(card.rows)}</p>
                  <MarkedRows table={view === "table"} card={card} rows={shown(card.rows)} order={order} active={expanded} base={base} />
                </>
              )}
            </section>
          ); })}
          </Grouped>
        } />
      )} />
  );
}

/** Count assignment/student pairs, not distinct people. A missing read must not look like zero submissions.
 * The state selector filters the detail list, but the ratio always needs all states in its denominator. */
function SubmissionLine({ cards, group }: { cards: readonly N17Card[]; group: string }) {
  if (cards.some(card => card.rows === null)) return <small className={styles.total}>{text.missing}</small>;
  const rows = filteredRows(allRows(cards), "", group);
  if (!rows.length) return <small className={styles.total}>{text.noneInGroup}</small>;
  const submitted = rows.filter(row => row.submitted).length;
  const writing = rows.filter(row => !row.submitted && row.phase === "writing").length;
  const other = rows.length - submitted - writing;
  return (
    <small className={styles.total} data-testid="n17-submission-count">
      <b className={styles.bar} aria-hidden="true">
        {submitted > 0 && <i style={{ flex: submitted }} data-kind="submitted" />}
        {writing > 0 && <i style={{ flex: writing }} data-kind="writing" />}
        {other > 0 && <i style={{ flex: other }} data-kind="other" />}
      </b>
      <b>{text.ratio(submitted, rows.length)}</b>
    </small>
  );
}

/** One student of an assignment: the name, then one line of the facts the table had; the work is its one link. */
function StudentCard({ row, base, assignmentId }: { row: N17Row; base: string; assignmentId: string }) {
  const hiddenFields = useHiddenCardFields();
  const region = useRegion("hr");
  const href = workHref(row);
  const who = row.name ?? text.noName;
  const id = `n17-${assignmentId}-${row.studentId}`;
  return (
    <TaskCard as="li" marks={{ "data-testid": "n17-row-card" }} metaId={id}
      title={<>{who}{row.accommodation === true ? <> <span>{text.accommodation}</span></> : null}</>}
      meta={<>
        <span>{stateText(row)}</span>
        {row.submitted ? <span>{`${text.columns.submittedAt}: ${timeText(row, region)}`}</span> : null}
        {row.submitted && row.afterDeadline ? <span data-tone="late">{text.columns.afterDeadline}</span> : null}
        {/* The assignment says its deadline above; a student says one only when it was extended for them. */}
        {row.deadlineExtended === true ? <span>{deadlineText(row)}</span> : null}
        {row.submitted && !hiddenFields.includes("record") ? <span data-card-detail="record">{`${text.columns.record}: ${recordText(row)}`}</span> : null}
        {row.revision === null || hiddenFields.includes("revision") ? null : <span data-card-detail="revision">{`${text.columns.revision}: ${revisionText(row)}`}</span>}
      </>}
      action={href === null ? undefined : (
        <TaskCardLink href={appHref(base, href)} tone="secondary" aria-label={text.openFor(who)} aria-describedby={id}>{text.open}</TaskCardLink>
      )} />
  );
}

function MarkedRows({ card, rows, order, active, base, table }: {
  table: boolean;
  order: N17Order;
  card: N17Card; rows: readonly N17Row[]; active: boolean; base: string;
}) {
  const region = useRegion("hr");
  const tableVisit = useTableVisit("overview:" + card.assignmentId);
  const [result, setResult] = useState<{ card: N17Card; marks: ReadonlyMap<string, boolean> | null }>();
  useEffect(() => {
    if (!active || !card.loadMarks) return;
    let live = true;
    void card.loadMarks().then((marks) => {
      if (live) setResult({ card, marks });
    });
    return () => { live = false; };
  }, [active, card]);
  const marks = result?.card === card ? result.marks : undefined;
  return (
    <>
      {card.loadMarks && marks === undefined && <p className="note" role="status">{text.loadingMarks}</p>}
      {(card.accommodationsUnavailable || marks === null) && <p className="note" role="status">{text.accommodationsUnavailable}</p>}
      {rows.length === 0 ? <p className="note" role="status">{text.filters.noMatch}</p> : table ? (
        <DataTable<N17Row> caption={text.tableLabel} rows={sortedRows(rows, order)} empty={text.filters.noMatch}
          rowKey={row => row.studentId} summaryColumn="state"
          columnPicker={{ scope: "teacher-overview", optional: ["deadline", "submitted"] }} showCount
          {...tableVisit}
          columns={[
            { id: "student", header: text.columns.student, rowHeader: true, sortValue: row => row.name,
              cell: row => <>{row.name ?? text.noName}{(marks?.get(row.studentId) ?? row.accommodation) && <> {text.accommodation}</>}</> },
            { id: "deadline", header: text.columns.deadline, cell: deadlineText, sortValue: row => row.dueAt ? Date.parse(row.dueAt) : null },
            { id: "submitted", header: text.columns.submittedAt, cell: row => timeText(row, region), sortValue: row => row.submitted && row.requestedMinute ? Date.parse(row.requestedMinute) : null },
            { id: "state", header: text.columns.state, cell: stateText, sortValue: stateText },
          ]}
          details={row => (
            <div className={styles.rowDetails}>
              {row.afterDeadline && <span>{text.columns.afterDeadline}</span>}
              {row.submitted && <span>{text.columns.record}: {recordText(row)}</span>}
              {row.revision !== null && <span>{text.columns.revision}: {revisionText(row)}</span>}
              {workHref(row) !== null && (
                <TaskCardLink href={appHref(base, workHref(row)!)} tone="secondary" aria-label={text.openFor(row.name ?? text.noName)}>{text.open}</TaskCardLink>
              )}
            </div>
          )} />
      ) : (
        <TaskCardList label={text.tableLabel}>
          {sortedRows(rows, order).map((row) => {
            const mark = marks?.get(row.studentId);
            return <StudentCard key={row.studentId} row={mark === undefined ? row : { ...row, accommodation: mark }} base={base} assignmentId={card.assignmentId} />;
          })}
        </TaskCardList>
      )}
    </>
  );
}
