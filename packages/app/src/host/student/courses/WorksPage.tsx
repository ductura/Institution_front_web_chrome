"use client";

// "Moji radovi" (WEB-2103, NF-1): every work of the student as a sheet in the list, and the chosen one beside it. The
// filters of the address (`q`, `godina`, `stanje`) are where the page starts; from there it narrows as the student types.
import { hrCount, type ListSort } from "@ductura/ui";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import { appHref } from "../../../../../../src/components/index.ts";
import { useHost } from "../../context";
import { offeredOr, useDefaultedState } from "../../settings/views/use-default-state";
import { useViewDefaults } from "../../settings/views/use-view-defaults";
import { FocusList } from "../../shared/Grouped";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { LoadAlert } from "../../states/States";
import ActionLog from "../action-log/ActionLog";
import { StagesStatus, WorkStages, useCourseStages } from "../course-stages/CourseStages";
import { courseSlots } from "../home/desk";
import { shortDate, wholeNumber } from "../home/format";
import { daysTo } from "../home/groups";
import { homeText } from "../home/messages.hr";
import { flatRows, type TaskRow } from "../home/model";
import { studentHostHr as messagesHr } from "../i18n/messages.hr.ts";
import { Find, ICONS, LookPage } from "../look/Look";
import { NumbersStatus, NumbersStrip, useMyNumbers } from "../my-numbers/MyNumbers";
import { myNumbersText } from "../my-numbers/messages.hr";
import { archiveText } from "../portfolio/archive-messages.hr";
import { paperReader } from "../read/paper";
import { readWorksProgress, type WorksProgress } from "../read/progress";
import { worksOf, yearsOf, type WorksFilter } from "../read/works-view.ts";
import { deletionText } from "../work-deletion/messages.hr";
import { EnrollLink, State, useExtensions } from "./CoursesPages";
import { coursesText as t } from "./messages.hr";
import { MiniSheet, type MiniKind } from "./MiniSheet";
import { effectiveDue, isPastDue, rowKind, STATE_FILTERS, stateFilterOf, yearLabel, type StateFilter } from "./model";
import { readCourses, type CoursesRead } from "./read";
import { revisionView, useCourseRevisionState } from "./useCourseRevisions";
import { WorkPanel } from "./WorkPanel";
import { usePublishedGrades } from "./published-grades";
import { PUBLISHED_TITLE, PUBLISHED_UNREAD } from "../rubric/published";
import { WorkTags } from "./WorkTags";
import { ownColors, useStudyMarks } from "./study-marks";
import { arrangeWorks, GROUP_MODES, groupWorks, inFilter, inState, recoverWorks, withPublished, WORK_SORTS, type GroupMode, type Picked, type Work } from "./works-list";
import { worksText as w } from "./WorksPage.messages.hr";
import WorkActions from "../overview/WorkActions";
import { useRecentWorkspaces, useLastWorkspace } from "./WorksPage.resume";
import look from "../look/look.module.css";
import styles from "./WorksPage.module.css";

const shared = messagesHr.student.works;
const HERE = "/student/moji-radovi";
const PANEL = "radovi-rad";
const DISPLAY = "radovi-prikaz";
const rowId = (id: string) => `radovi-${id}`;

/** Under this width the chosen work opens in the list, below its own row. */
const NARROW = "(max-width: 899.98px)";
function listenNarrow(notify: () => void) {
  const media = window.matchMedia?.(NARROW);
  media?.addEventListener?.("change", notify);
  return () => media?.removeEventListener?.("change", notify);
}

export function MyWorksPage({ filter }: { filter: WorksFilter }) {
  const { base } = useHost();
  const [read, setRead] = useState<CoursesRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // STE-RAD-1: course and own tag narrow the list too; they are not part of the address.
  // NF-1 P-5: `?stanje=` is read here (the route passes q and godina); a value outside the closed set is "sve".
  const start: Picked = { q: filter.q, year: filter.year, state: stateFilterOf(useSearchParams().get("stanje")), course: "", tag: "" };
  useEffect(() => {
    let live = true;
    setRead(null);
    // A discarded Strict Mode mount must not start a second set of course requests.
    queueMicrotask(() => {
      if (!live) return;
      void readCourses(createApi(), true).then((r) => { if (live) setRead(r); });
    });
    return () => { live = false; };
  }, [attempt]);
  const { revisions, settled } = useCourseRevisionState(read);
  const extensions = useExtensions(read);
  const ready = read !== null && read.kind === "ready" ? read : null;
  const [progress, setProgress] = useState<WorksProgress | null>(null);
  useEffect(() => {
    if (ready === null) return;
    let live = true;
    void readWorksProgress().then((next) => { if (live) setProgress(next); });
    return () => { live = false; };
  }, [ready]);
  // A returned work can move from Submitted to the first group once its new deadline arrives.
  useReturnScroll(ready !== null && settled);
  const works = useMemo((): Work[] => {
    if (ready === null) return [];
    // Project once, before filtering, setting overdue work apart and sorting by deadline.
    const view = revisionView(ready.courses, ready.states, revisions);
    const now = Date.now();
    const rows = flatRows(view.courses, view.states, { submitted: ready.submitted ?? new Map(), extensions }, progress);
    return worksOf(view.courses, view.states).map((item, i) => {
      const kind = rowKind(item.noticeFirst, item.state);
      const revision = revisions.get(item.assignmentId);
      const row: TaskRow = revision === undefined ? rows[i]! : { ...rows[i]!, revision };
      return { id: item.assignmentId, item, row, kind, late: isPastDue(kind, effectiveDue(item.dueAt, item.extendedDueAt), now) };
    });
  }, [ready, revisions, extensions, progress]);
  const courses = new Set(works.map((work) => work.item.courseName)).size;
  // One header for every state of the page; the search field stands in it once there is a list to search.
  const frame = (find: ReactNode, children: ReactNode) => (
    <LookPage title={shared.title} sub={works.length === 0 ? null : w.onCourses.replace("{works}", hrCount(works.length, t.workForms)).replace("{courses}", hrCount(courses, w.courseForms))}
      actions={ready === null ? null : (
        <>
          {find}
          <span className={styles.places}>
            <a href={appHref(base, "/student/moji-zadaci/arhiva")} aria-describedby="archive-hint">{archiveText.title}{ICONS.arrow}</a>
            <a href={appHref(base, "/student/moji-radovi/brisanje")} aria-describedby="deletion-hint">{deletionText.title}{ICONS.arrow}</a>
            <span className={look.sr} id="archive-hint">{w.archiveHint}</span>
            <span className={look.sr} id="deletion-hint">{deletionText.linkHint}</span>
          </span>
        </>
      )}>
      <p className={look.sr}>{`${shared.lede} ${myNumbersText.lead}`}</p>
      {children}
      {ready === null ? null : <Sample href={appHref(base, "/ogledni-rad")} />}
      {/* KONZ-STUDENT-WEB: who opened the works and sessions and who changed a grade (student.action-log.get). */}
      {works.length > 0 ? <ActionLog here="/student/moji-radovi" /> : null}
    </LookPage>
  );
  if (ready === null) return frame(null, <div className={look.state}><State read={read} retry={retry} here={HERE} base={base} signedOut={t.signedOutWorks} /></div>);
  if (works.length === 0) return frame(null, <div className={look.state}><p role="status">{`${shared.emptyHeading} ${shared.emptyBody}`}</p><div className={styles.enrol}><EnrollLink base={base} /></div></div>);
  return <Shelf key={JSON.stringify(start)} works={works} courses={ready.courses} start={start} settled={settled} retry={retry} frame={frame} />;
}

const MINI: Record<TaskRow["kind"], MiniKind> = { predano: "sent", obavijest: "notice", rad: "text", zadatak: "cover" };

function End({ work: { row, late, published, leads }, now }: { work: Work; now: number }) {
  if (published && (leads || row.kind === "predano")) return <span className={`${look.end} ${look.soon} ${styles.graded}`}>{PUBLISHED_TITLE[published.kind]}{published.grade === null ? null : <em>{published.grade}</em>}</span>;
  if (row.kind === "predano") return <span className={look.end}>{homeText.mz.stamp}{row.submitted ? <em>{shortDate(row.submitted.submittedAt)}</em> : null}</span>;
  const days = daysTo(row.dueAt, now);
  const m = homeText.mz;
  const text = days === null ? "" : late ? m.endLate : days === 0 ? m.endToday : days === 1 ? m.endTomorrow : m.endDays.replace("{n}", hrCount(days, homeText.dayForms));
  const state = row.unknown ? m.unknown : row.revision ? m.onRevision : row.kind === "obavijest" ? m.noticeFirst
    : row.kind === "rad" && row.words !== undefined ? hrCount(row.words, homeText.wordForms).replace(String(row.words), wholeNumber(row.words)) : null;
  return (
    <span className={days !== null && days <= 3 ? `${look.end} ${look.soon}` : look.end}>
      {text}{state === null ? null : <em>{state}</em>}
    </span>
  );
}

/** The list with its views, order and headings, and the chosen work beside it. */
function Shelf({ works: listed, courses, start, settled, retry, frame }: { works: readonly Work[]; courses: readonly { id: string; name: string }[]; start: Picked; settled: boolean; retry: () => void; frame: (find: ReactNode, children: ReactNode) => ReactNode }) {
  const { base } = useHost();
  // Kept for this history entry and signed-in shell only: the typed words never reach the address.
  const [q, setQuery] = useReturnState("works:query", start.q);
  const [year, setYear] = useReturnState("works:year", start.year);
  const [state, setState] = useReturnState<StateFilter>("works:state", start.state);
  const [course, setCourse] = useReturnState("works:course", start.course);
  const [tag, setTag] = useReturnState("works:tag", start.tag);
  const marks = useStudyMarks();
  const [mode, setMode] = useReturnState<GroupMode>("works:mode", "state");
  const [open, setOpen] = useReturnState("works:filtersOpen", false);
  // Undefined: the page chooses; null: on a phone the student closed the open work.
  const [picked, setPicked] = useReturnState<string | null | undefined>("works:focus", undefined);
  // POST-WEB-ZADANI-PRIKAZI-POPISI-LOGIKA: both start from the person's default views (a sort this list lacks shows the due date).
  const views = useViewDefaults(null);
  const [order, setOrder] = useDefaultedState<ListSort>("works:sort", offeredOr(views.worksSort.effective, WORK_SORTS, "rok"));
  const [completed, setCompleted] = useDefaultedState("works:completed", views.showCompleted.value);
  const numbers = useMyNumbers("/student/moji-radovi");
  const grades = usePublishedGrades(listed, numbers, "/student/moji-radovi");
  const works = useMemo(() => withPublished(listed, grades.of), [listed, grades.of]);
  const stages = useCourseStages({ here: "/student/moji-radovi" });
  const narrow = useSyncExternalStore(listenNarrow, () => window.matchMedia?.(NARROW).matches ?? false, () => false);
  const [reader] = useState(() => paperReader());
  const now = Date.now();
  const slots = useMemo(() => ownColors(courseSlots(works.map((work) => work.item.courseName)), courses, marks), [works, courses, marks]);
  const years = yearsOf(works.map((work) => work.item));
  if (year !== "" && !years.includes(year)) years.push(year);

  // The view of submitted works cannot hide them.
  const onlySubmitted = state === "predano";
  const courseNames = [...new Set(works.map((work) => work.item.courseName))].sort((a, b) => a.localeCompare(b, "hr"));
  const tagNames = [...new Set(works.flatMap((work) => marks.tags[work.id] ?? []))].sort((a, b) => a.localeCompare(b, "hr"));
  // A removed tag or a course no longer read cannot keep hiding the list.
  const ofCourse = courseNames.includes(course) ? course : "";
  const ofTag = tagNames.includes(tag) ? tag : "";
  const matching = inFilter(works, { q, year, course: ofCourse, tag: ofTag }, marks.tags);
  const found = inState(matching, state);
  const visible = arrangeWorks(found, order, completed || onlySubmitted);
  const hidden = found.length - visible.length;
  const groups = groupWorks(visible, mode);
  const flat = groups.flatMap((group) => group.items);
  // Same filters as the list. The state is checked again before the last open work leads, active revisions included.
  const lastId = useLastWorkspace();
  const [progressOpen, showProgress] = useState(false);
  const recent = useRecentWorkspaces().flatMap(id => flat.filter(work => work.kind === "work" && work.id === id));
  const last = settled ? flat.find((work) => work.id === lastId && work.kind === "work") : undefined;
  // The grades come after the list: the work open by itself stays the one it was before them.
  const first = groupWorks(arrangeWorks(found.map((work) => ({ ...work, leads: false })), order, completed || onlySubmitted), mode)[0]?.items[0]?.id;
  const chosen = flat.find((work) => work.id === picked) ?? (picked === null && narrow ? undefined : settled ? last ?? flat.find((work) => work.id === first) ?? flat[0] : undefined);
  const missingStates = found.length === 0 && state !== "sve" && matching.some((work) => work.item.state === null);
  const recovery = found.length > 0 || missingStates ? null : recoverWorks(works, { q, year, state, course: ofCourse, tag: ofTag }, marks.tags);
  const change = (next: Partial<Picked>) => {
    if (next.q !== undefined) setQuery(next.q);
    if (next.year !== undefined) setYear(next.year);
    if (next.state !== undefined) setState(next.state);
    if (next.course !== undefined) setCourse(next.course);
    if (next.tag !== undefined) setTag(next.tag);
    setPicked(narrow ? null : undefined);
  };

  const focus = useRef<{ id: string; scroll: boolean } | null>(null);
  useEffect(() => {
    const target = focus.current;
    if (target === null) return;
    focus.current = null;
    const row = document.getElementById(rowId(target.id));
    row?.focus({ preventScroll: true });
    if (target.scroll) row?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  });
  const pick = (work: Work, from: "row" | "keys") => {
    const close = narrow && from === "row" && chosen?.id === work.id;
    setPicked(close ? null : work.id);
    focus.current = { id: work.id, scroll: narrow && !close };
  };
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const at = flat.findIndex((work) => rowId(work.id) === (event.target as HTMLElement).id);
    const next = at < 0 ? undefined : flat[at + (event.key === "ArrowDown" ? 1 : -1)];
    if (at >= 0) event.preventDefault();
    if (next === undefined) return;
    if (narrow) document.getElementById(rowId(next.id))?.focus();
    else pick(next, "keys");
  };

  const written = chosen !== undefined && (chosen.kind === "work" || chosen.kind === "submitted");
  const n = numbers.view?.kind === "ready" ? numbers.view.items.find((one) => one.work.assignmentId === chosen?.id) : undefined;
  const s = stages.view?.kind === "ready" ? stages.view.works.find((one) => one.assignmentId === chosen?.id && one.milestones.length > 0) : undefined;
  const panel = chosen === undefined ? null : (
    <section className={look.panel} id={PANEL} key={chosen.id} aria-label={w.chosen} data-return-row={narrow ? undefined : chosen.id}>
      <WorkPanel work={chosen} slot={slots.get(chosen.item.courseName)} now={now} base={base} reader={reader} last={chosen === last}
        figures={!written ? null : <><NumbersStatus read={numbers} />{n === undefined ? null : <NumbersStrip n={n} />}</>}
        tags={<WorkTags workId={chosen.id} workTitle={chosen.item.title} tags={marks.tags[chosen.id] ?? []} />}
        stages={!written || (s === undefined && stages.notice === null && !stages.again && stages.view?.kind !== "unavailable") ? null : <><StagesStatus stages={stages} />{s === undefined ? null : <><h3>{w.stages}</h3><WorkStages work={s} stages={stages} /></>}</>} />
      {written ? <WorkActions key={chosen.id} id={chosen.id} workId={n?.work.workId} submitted={chosen.kind === "submitted"}/> : null}
    </section>
  );
  const groupModes = GROUP_MODES.filter((one) => one !== "year" || years.length > 1 || mode === "year");
  const count = (list: readonly Work[]) => hrCount(list.length, t.workForms);
  const tabs = STATE_FILTERS.map((key) => ({ key, size: arrangeWorks(inState(matching, key), order, completed || key === "predano").length }))
    // A state without a work is not offered, unless it is the one asked for.
    .filter(({ key, size }) => size > 0 || key === state || key === "sve" || key === "zapredati" || key === "predano");
  return (
    <>{frame(<Find value={q} onChange={(next) => change({ q: next })} label={w.find} />, (
      <div className={`${look.desk} ${styles.side}`}>
        <section className={look.list} aria-labelledby="radovi-popis">
          <h2 id="radovi-popis" className={look.sr}>{w.list}</h2>
          {settled && recent.length > 1 ? <details>
            <summary>Nedavno otvoreno</summary>
            {recent.map(work => <button key={work.id} type="button" className={look.btn} onClick={() => pick(work, "keys")}>{work.item.title}</button>)}
          </details> : null}
          {settled && matching.length > 0 && <details onToggle={event=>showProgress(event.currentTarget.open)}>
            <summary>Napredak po kolegiju</summary>
            {progressOpen && groupWorks(matching,"course").map(group=>{
              const tasks = group.items.filter(work=>work.kind!=="notice");
              const sent = tasks.filter(work=>work.kind==="submitted").length;
              return <section key={group.items[0]!.id}>
                <h3>{group.items[0]!.item.courseName}</h3>
                <p className={look.quiet}>{tasks.some(work=>work.item.state===null)
                  ? "Stanje predaja nije dostupno." : `Predano ${sent} od ${tasks.length}`}</p>
                {tasks.filter(work=>work.kind==="work" || work.kind==="submitted").map(work=>
                  <button type="button" className={look.btn} key={work.id} onClick={()=>{
                    if (work.kind==="submitted") setCompleted(true);
                    setState("sve");
                    pick(work,"keys");
                  }}>{work.item.title}{work.row.words===undefined ? "" : ", Broj riječi " + wholeNumber(work.row.words)}</button>)}
              </section>;
            })}
          </details>}
          <div className={styles.line}>
          <div className={`${look.tabs} ${styles.tabs}`} role="group" aria-label={w.tabsLabel}>
            {tabs.map(({ key, size }) => <button key={key} type="button" aria-pressed={key === state} onClick={() => change({ state: key })}>{w.tabs[key]}<span>{size}</span></button>)}
          </div>
          <button type="button" className={styles.display} aria-expanded={open} aria-controls={DISPLAY} onClick={() => setOpen(!open)}>
            <span className={look.sr}>{w.display}: </span>
            {[w.groups[mode], order === "rok" ? t.sortByDue.toLowerCase() : t.sortByTitle.toLowerCase(), year === "" ? null : yearLabel(year), ofCourse || null, ofTag || null].filter((part) => part !== null).join(", ")}
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          </div>
          <div id={DISPLAY} className={styles.prefs} role="group" aria-label={t.listControls} hidden={!open}>
            <Choice label={shared.year} name="godina" value={year} onChange={(next) => change({ year: next })}
              options={[["", shared.allYears], ...years.map((one) => [one, yearLabel(one)] as const)]} />
            {courseNames.length > 1 ? <Choice label={w.course} name="kolegij" value={ofCourse} onChange={(next) => change({ course: next })}
              options={[["", w.anyCourse], ...courseNames.map((one) => [one, one] as const)]} /> : null}
            {tagNames.length > 0 ? <Choice label={w.tag} name="oznaka" value={ofTag} onChange={(next) => change({ tag: next })}
              options={[["", w.anyTag], ...tagNames.map((one) => [one, one] as const)]} /> : null}
            <Choice label={w.group} name="grupiranje" value={mode} onChange={(next) => setMode(next as GroupMode)} options={groupModes.map((one) => [one, w.groups[one]] as const)} />
            <Choice label={t.sortLabel} name="poredak" value={order} onChange={(next) => setOrder(next as ListSort)} options={[["rok", t.sortByDue], ["naziv", t.sortByTitle]]} />
            <label className={styles.check}>
              <input type="checkbox" checked={completed || onlySubmitted} disabled={onlySubmitted} aria-describedby={onlySubmitted ? "radovi-samo-predano" : undefined} onChange={(event) => setCompleted(event.target.checked)} />
              {t.showCompleted}
            </label>
            {onlySubmitted ? <p id="radovi-samo-predano" className={look.quiet}>{t.completedFixed}</p> : null}
          </div>
          {grades.unread ? <div className={look.notice}><LoadAlert body={PUBLISHED_UNREAD} retry={{ label: t.retry, onRetry: grades.retry }} /></div> : null}
          {missingStates ? <div className={look.notice}><LoadAlert body={t.worksStateUnavailable} retry={{ label: t.retry, onRetry: retry }} /></div> : found.length === 0 ? (
            <div className={look.none}>
              <p role="status">{shared.noMatch}</p>
              <div className={look.under}>
                {recovery === null ? null : <button type="button" className={look.link} onClick={() => change(recovery.change)}>{recovery.label}</button>}
                <button type="button" className={look.link} onClick={() => change({ q: "", year: "", state: "sve", course: "", tag: "" })}>{`${shared.reset} (${count(works)})`}</button>
              </div>
            </div>
          ) : (
            <>
              <p className={look.sr} role="status">{visible.length === 0 ? null : w.found.replace("{n}", count(found))}</p>
              <FocusList items={flat} pager={[Math.max(0, flat.findIndex((work) => work.id === chosen?.id)), (next) => { if (flat[next] !== undefined) setPicked(flat[next].id); }]}>
                {(shown) => (
                  <div className={look.items} onKeyDown={keys}>
                    {groupWorks(shown, mode).map(({ heading, items }) => (
                      <Group key={heading ?? ""} heading={heading}>
                        {items.map((work) => (
                          <li key={work.id} data-return-row={work.id} data-slot={slots.get(work.item.courseName)} data-kind={work.row.kind}>
                            <button type="button" className={look.row} id={rowId(work.id)} aria-expanded={work === chosen} aria-controls={work === chosen ? PANEL : undefined} onClick={() => pick(work, "row")}>
                              <MiniSheet kind={work.row.revision ? "revision" : MINI[work.row.kind]} words={work.row.words} />
                              <span><strong>{work.row.title}</strong><span className={look.course}>{work.row.course}</span>{marks.tags[work.id] === undefined ? null : <span className={styles.rowTags}>{marks.tags[work.id]!.join(", ")}</span>}</span>
                              <End work={work} now={now} />
                            </button>
                            {narrow && work === chosen ? panel : null}
                          </li>
                        ))}
                      </Group>
                    ))}
                  </div>
                )}
              </FocusList>
              {hidden === 0 ? null : (
                <p className={look.none} role="status">
                  {visible.length === 0 ? w.allSubmitted : w.hidden.replace("{n}", hrCount(hidden, t.workForms))}{" "}
                  <button type="button" className={look.link} onClick={() => setCompleted(true)}>{w.showSubmitted}</button>
                </p>
              )}
            </>
          )}
        </section>
        {narrow ? null : panel}
      </div>
    ))}</>
  );
}

function Group({ heading, children }: { heading: string | null; children: ReactNode }) {
  return <>{heading === null ? null : <h3>{heading}</h3>}<ul aria-label={heading ?? w.list}>{children}</ul></>;
}

function Choice({ label, name, value, options, onChange }: { label: string; name: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void }) {
  return (
    <label>{label}
      <select name={name} value={value} autoComplete="off" onChange={(event) => onChange(event.target.value)}>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  );
}

/** Daniel 18. 12.: the sample is one row like a work, with its own button. */
function Sample({ href }: { href: string }) {
  return (
    <section aria-labelledby="sample-work-heading" className={styles.sample} data-slot="draft">
      <MiniSheet kind="text" words={1500} />
      <div>
        <h2 id="sample-work-heading">{w.sample.heading}</h2>
        <p>{w.sample.title}. <span className={look.quiet}>{w.sample.note}</span></p>
      </div>
      <a className={styles.open} href={href} target="_blank" rel="noopener noreferrer">{w.sample.open}{ICONS.arrow}</a>
    </section>
  );
}
