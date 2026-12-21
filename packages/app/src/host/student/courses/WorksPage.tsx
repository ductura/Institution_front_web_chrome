"use client";

// WEB-2103 (paritet E-4 "Moji radovi"): a row per assignment with the state line
// ("Predano" without a time, the contract has none), "Rok" only for what is not
// submitted, the same filter as before (search and year, A-10), skeleton, a real
// "Pokušaj ponovno" and the empty state with the enrol link.
import { InlineChoice } from "../../shared/InlineChoice";
import { useReturnState, useReturnScroll } from "../../shared/return-state";
import { FocusList } from "../../shared/Grouped";
import { Button, CalmGroup, Details, LinkArrow, ListControls, PageState, SearchField, Select, TaskCardList, hrCount, type ListSort } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { studentHostHr as messagesHr } from "../i18n/messages.hr.ts";
import { filterWorks, worksOf, yearsOf, type WorksFilter } from "../read/works-view.ts";

import { LoadAlert } from "../../states/States";
import { useHost } from "../../context";
import { archiveText } from "../portfolio/archive-messages.hr";
import { deletionText } from "../work-deletion/messages.hr";
import { useLastWorkspace } from "./WorksPage.resume";
import { rowRoute } from "../home/model";
import { homeText } from "../home/messages.hr";
import { coursePageText, coursesText as t } from "./messages.hr";
import { effectiveDue, isPastDue, matchesState, rowKind, STATE_FILTERS, stateFilterOf, submittedLine, type RowKind, type StateFilter } from "./model";
import { EnrollLink, Frame, State, TaskItem, useExtensions, whenHr, yearLabel } from "./CoursesPages";
import { revisionView, useCourseRevisionState } from "./useCourseRevisions";
import { readCourses, type CoursesCall } from "./read";
import { courseSlot } from "../home/desk";
import { NumbersStatus, NumbersStrip, useMyNumbers } from "../my-numbers/MyNumbers";
import { myNumbersText } from "../my-numbers/messages.hr";
import ActionLog from "../action-log/ActionLog";
import { StagesStatus, WorkStages, useCourseStages } from "../course-stages/CourseStages";
import own from "./courses.module.css";
import styles from "./WorksPage.module.css";
import { createApi } from "../../../../../../src/client/api.ts";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useCallback, type ReactNode } from "react";
import type { CoursesRead } from "./read";
import { useDefaultedState, offeredOr } from "../../settings/views/use-default-state";
import { useViewDefaults } from "../../settings/views/use-view-defaults";

const w = messagesHr.student.works;
const STATE_TEXT = {
  notice: w.state.notice, not_started: w.state.notStarted, in_progress: w.state.inProgress,
} as const;

// Groups by state; "Rok prošao" stays its own folding group below.
const GROUPS = [
  { key: "zapredati", has: (k: RowKind) => k === "work" || k === "task" },
  { key: "obavijest", has: (k: RowKind) => k === "notice" },
  { key: "predano", has: (k: RowKind) => k === "submitted" },
] as const;

export function MyWorksPage({ filter }: { filter: WorksFilter }) {
  const { base } = useHost();
  const [read, setRead] = useState<CoursesRead | null>(null);
  const [filtersOpen, setFiltersOpen] = useReturnState("works:filtersOpen", false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // NF-1 P-5: `?stanje=` is read here (the route passes q and godina); a value outside the closed set is "sve".
  const stateFilter: StateFilter = stateFilterOf(useSearchParams().get("stanje"));
  useEffect(() => {
    let live = true;
    setRead(null);
    // A discarded Strict Mode mount must not start a second set of course requests.
    queueMicrotask(() => {
      if (!live) return;
      void readCourses(createApi() as unknown as CoursesCall, true).then((r) => { if (live) setRead(r); });
    });
    return () => { live = false; };
  }, [attempt]);
  const here = appHref(base, "/student/moji-radovi");
  const ready = read !== null && read.kind === "ready";
  const { revisions, settled } = useCourseRevisionState(read);
  // A returned work can move from Submitted to the first group once its new deadline arrives.
  useReturnScroll(ready && settled);
  // Project once, before filtering, folding overdue work and sorting by deadline.
  const view = ready ? revisionView(read.courses, read.states, revisions) : null;
  const items = view ? worksOf(view.courses, view.states) : [];
  const extensions = useExtensions(read);
  const kindOf = (item: (typeof items)[number]) => rowKind(item.noticeFirst, item.state);
  const now = new Date();
  const pastDue = (item: (typeof items)[number]) => isPastDue(kindOf(item), effectiveDue(item.dueAt, item.extendedDueAt), now.getTime());
  const narrowed = filterWorks(items, filter);
  const shown = narrowed.filter((item) => matchesState(kindOf(item), stateFilter, pastDue(item)));
  // Same filters as the list. Recheck the new state before offering a shortcut, including active revisions.
  const last = useLastWorkspace();
  const resume = settled && last ? shown.find(item => item.assignmentId === last && kindOf(item) === "work") : null;
  // DIZ-ROK-PROSAO: the work whose deadline has passed is a group of its own that folds, unless it is the view asked for
  // or there is nothing else to show (a closed fold alone would hide everything).
  const fold = stateFilter !== "prosao" && shown.some((item) => !pastDue(item));
  const current = fold ? shown.filter((item) => !pastDue(item)) : shown;
  const late = fold ? shown.filter(pastDue) : [];
  const filtered = filter.q !== "" || filter.year !== "" || stateFilter !== "sve";
  const noResults = items.length > 0 && shown.length === 0;
  const missingStates = noResults && stateFilter !== "sve" && narrowed.some(item => item.state === null);
  // Offer only a single change that recovers a match while preserving the student's query.
  const recovery = noResults && !missingStates ? recoverWorks(here, filter, stateFilter, narrowed.length, items, kindOf, pastDue) : null;
  const years = yearsOf(items);
  if (filter.year !== "" && !years.includes(filter.year)) years.push(filter.year);
  const card = (item: (typeof items)[number], foot?: ReactNode) => {
    const kind = kindOf(item);
    const submitted = read !== null && read.kind === "ready" ? read.submitted?.get(item.assignmentId) ?? null : null;
    const due = effectiveDue(item.dueAt, item.extendedDueAt);
    const text = kind === "submitted" ? submittedLine(submitted, whenHr) : kind === "notice" ? STATE_TEXT.notice
      : item.state === null || item.state === "submitted" ? null : STATE_TEXT[item.state];
    const course = (
      <>
        <span>{item.courseName}</span>
        {item.academicYear === "" ? null : <span>{yearLabel(item.academicYear)}</span>}
      </>
    );
    const a = { id: item.assignmentId, title: item.title, dueAt: item.dueAt, extendedDueAt: item.extendedDueAt, noticeFirst: item.noticeFirst };
    const line = (
      <>
        {text === null ? null : <span>{text}</span>}
        {kind === "submitted" || whenHr(due) === "" ? null : <span>{`Rok ${whenHr(due)}`}</span>}
      </>
    );
    return <TaskItem key={item.assignmentId} returnRow a={a} course={course} slot={courseSlot(item.courseName)} kind={kind} now={now} line={line}
      submitted={submitted} revision={revisions.get(item.assignmentId)} extension={extensions.get(item.assignmentId) ?? null} foot={foot} />;
  };
  return (
    <Frame title={w.title} lede={null} align="start">
      <p className="visually-hidden">{`${w.lede} ${myNumbersText.lead}`}</p>
      <State read={read} retry={retry} here="/student/moji-radovi" base={base} signedOut={t.signedOutWorks} />
      {ready && (
        <div className={styles.desk}>
          {resume && (
            <a className={styles.resume} data-resume-work="" href={appHref(base, rowRoute({ id: resume.assignmentId, kind: "rad" }))}>
              <span className={styles.recent}>
                <strong>{resume.title}</strong>
                <span>{resume.courseName}</span>
              </span>
              <span className={styles.action}>
                {revisions.has(resume.assignmentId) ? homeText.next.revise : coursePageText.open.in_progress}
                <LinkArrow />
              </span>
            </a>
          )}
          <div className={styles.archive}>
            <a className={styles.archiveLink} href={appHref(base, "/student/moji-zadaci/arhiva")} aria-describedby="archive-hint">
              {archiveText.title}<LinkArrow />
            </a>
            <span className={styles.archiveHint} id="archive-hint">Radovi iz završenih kolegija i izvoz za portfelj</span>
          </div>
          <div className={styles.archive}>
            <a className={styles.archiveLink} href={appHref(base, "/student/moji-radovi/brisanje")} aria-describedby="deletion-hint">
              {deletionText.title}<LinkArrow />
            </a>
            <span className={styles.archiveHint} id="deletion-hint">{deletionText.linkHint}</span>
          </div>
          {items.length === 0 ? (
            <PageState kind="empty" text={`${w.emptyHeading} ${w.emptyBody}`} action={<EnrollLink base={base} />} />
          ) : (
            <>
              <WorkFilters key={JSON.stringify([filter.q, filter.year, stateFilter])} here={here} filter={filter} years={years}
                stateFilter={stateFilter} reset={filtered && (!noResults || missingStates)}
                open={filtersOpen} onToggle={() => setFiltersOpen(open => !open)} />
              {missingStates ? (
                <LoadAlert body={t.worksStateUnavailable} retry={{ label: t.retry, onRetry: retry }} />
              ) : noResults ? (
                <div className={styles.noMatch}>
                  <p role="status">{w.noMatch}</p>
                  <div className={styles.recovery}>
                    {recovery && <a className={styles.reset} href={recovery.href}>{recovery.label}</a>}
                    <a className={styles.reset} href={here}>{w.reset} ({hrCount(items.length, t.workForms)})</a>
                  </div>
                </div>
              ) : <WorkGroups filtersOpen={filtersOpen} current={current} late={late} kindOf={kindOf} card={card} onlySubmitted={stateFilter === "predano"} />}
            </>
          )}
        </div>
      )}
      {ready && !filtered ? (
        // Daniel 18. 12.: the sample is one row like a work row, title, two short lines and its own button, with room.
        <section aria-labelledby="sample-work-heading" className={own.sample}>
          <h2 id="sample-work-heading" className={own.groupTitle}>Ogledni diplomski rad</h2>
          <div className={own.sampleRow}>
            <div className={own.sampleText}>
              <h3>Politička participacija mladih u digitalnom dobu</h3>
              <p>Isprobaj pisanje, komentare mentora i predaju na gotovom primjeru.</p>
              <p className={own.sampleNote}>Otvara se u novoj kartici. Izmjene ostaju samo u njoj i ne šalju se nastavniku.</p>
            </div>
            <a className={own.sampleOpen} href={appHref(base, "/ogledni-rad")} target="_blank" rel="noopener noreferrer">
              Otvori primjer
            </a>
          </div>
        </section>
      ) : null}
      {/* KONZ-STUDENT-WEB: who opened the works and sessions and who changed a grade (student.action-log.get). */}
      {ready && items.length > 0 ? <ActionLog here="/student/moji-radovi" /> : null}
    </Frame>
  );
}

// Keep one native GET form at all widths. Folding it never drops the selected values.
function WorkFilters({ here, filter, years, stateFilter, reset, open, onToggle }: {
  here: string; filter: WorksFilter; years: readonly string[]; stateFilter: StateFilter;
  reset: boolean; open: boolean; onToggle: () => void;
}) {
  // Keep the draft only for this history entry and signed-in shell. The URL still decides which rows are shown.
  const [query, setQuery] = useReturnState("works:query", filter.q);
  const [year, setYear] = useReturnState("works:year", filter.year);
  const [state, setState] = useReturnState("works:state", stateFilter);
  const selected = [yearLabel(year), state === "sve" ? "" : t.filterStates[state]].filter(Boolean);
  return (
    <form className={styles.filters} method="get" action={here} role="search" data-open={open}>
      <SearchField label={w.search} name="q" value={query} onChange={setQuery} maxLength={200} />
      <button className={styles.toggle} type="button" aria-expanded={open} aria-controls="work-filters" onClick={onToggle}>
        <span>Filtri i prikaz{selected.length > 0 && <small>{selected.join(" · ")}</small>}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div id="work-filters" className={styles.criteria}>
        <Select label={w.year} name="godina" value={year} onChange={event => setYear(event.currentTarget.value)}
          autoComplete="off" placeholder={w.allYears} options={years.map((y) => ({ value: y, label: yearLabel(y) }))} />
        <Select label={t.filterState} name="stanje" value={state} onChange={event => setState(stateFilterOf(event.currentTarget.value))}
          autoComplete="off" options={STATE_FILTERS.map((f) => ({ value: f, label: t.filterStates[f] }))} />
      </div>
      <Button type="submit" tone="secondary">{w.apply}</Button>
      {reset && <a className={styles.reset} href={here}>{w.reset}</a>}
    </form>
  );
}

type Item = ReturnType<typeof worksOf>[number];

function recoverWorks(here: string, filter: WorksFilter, state: StateFilter, inYear: number,
  items: Item[], kindOf: (item: Item) => RowKind, pastDue: (item: Item) => boolean) {
  const params = new URLSearchParams();
  if (filter.q.trim()) params.set("q", filter.q);
  if (state !== "sve" && inYear > 0) {
    if (filter.year) params.set("godina", filter.year);
    if (params.size) return { href: `${here}?${params}`, label: `Sva stanja (${hrCount(inYear, t.workForms)})` };
  }
  if (!filter.year || (!params.size && state === "sve")) return null;
  const acrossYears = filterWorks(items, { ...filter, year: "" })
    .filter(item => matchesState(kindOf(item), state, pastDue(item)));
  if (!acrossYears.length) return null;
  if (state !== "sve") params.set("stanje", state);
  return { href: `${here}?${params}`, label: `Sve akademske godine (${hrCount(acrossYears.length, t.workForms)})` };
}

const dueTime = (item: Item) => {
  const time = Date.parse(effectiveDue(item.dueAt, item.extendedDueAt));
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
};

const WORK_SORTS: readonly ListSort[] = ["rok", "naziv"];

/** DIZ-POPISI-KONTROLE: the works in the chosen order (the extended deadline counts), without submitted ones when hidden. */
export function arrangeWorks(list: readonly Item[], order: ListSort, completed: boolean, kindOf: (item: Item) => RowKind): Item[] {
  const kept = completed ? [...list] : list.filter((item) => kindOf(item) !== "submitted");
  return order === "naziv"
    ? kept.sort((a, b) => a.title.localeCompare(b.title, "hr"))
    : kept.sort((a, b) => dueTime(a) - dueTime(b));
}

/**
 * DIZ-POPIS-RADOVI (Daniel 12. 12.): one card per work. The work's figures and its stages sit under its card, so the
 * title is said once; they are read once for the page. A row with no work yet (a notice, not started) has no foot.
 */
function WorkGroups({ filtersOpen, current: all, late: allLate, kindOf, card, onlySubmitted }: {
  filtersOpen: boolean; current: readonly Item[]; late: readonly Item[]; kindOf: (item: Item) => RowKind; card: (item: Item, foot?: ReactNode) => ReactNode;
  /** The state filter asks for submitted works only, so they cannot be hidden. */
  onlySubmitted: boolean;
}) {
  const [mode, setMode] = useReturnState("works:mode", "state");
  // DIZ-POPISI-KONTROLE: the order and whether submitted works show; the words are those of the view settings.
  // POST-WEB-ZADANI-PRIKAZI-POPISI-LOGIKA: both start from the person's default views (a sort this list lacks shows the due date).
  const views = useViewDefaults(null);
  const [order, setOrder] = useDefaultedState<ListSort>("works:sort", offeredOr(views.worksSort.effective, WORK_SORTS, "rok"));
  const [completed, setCompleted] = useDefaultedState("works:completed", views.showCompleted.value);
  const arrange = (list: readonly Item[]) => arrangeWorks(list, order, completed || onlySubmitted, kindOf);
  const current = arrange(all);
  const late = arrange(allLate);
  const found = all.length + allLate.length;
  const hidden = found - current.length - late.length;
  const [picked, pick] = useReturnState("works:focus", "");
  const index = Math.max(0, current.findIndex(item => item.assignmentId === picked));
  const [lateOpen, setLateOpen] = useReturnState("works:late", true);
  const [closed, setClosed] = useReturnState<Set<string>>("works:closed", () => new Set());
  const numbers = useMyNumbers("/student/moji-radovi");
  const stages = useCourseStages({ here: "/student/moji-radovi" });
  const figuresOf = new Map(numbers.view?.kind === "ready" ? numbers.view.items.map((n) => [n.work.assignmentId, n] as const) : []);
  const stagesOf = new Map(stages.view?.kind === "ready" ? stages.view.works.map((s) => [s.assignmentId, s] as const) : []);
  const withFoot = (item: Item) => {
    const n = figuresOf.get(item.assignmentId);
    const s = stagesOf.get(item.assignmentId);
    const foot = n === undefined && s === undefined ? undefined : (
      <>
        {n === undefined ? null : <NumbersStrip n={n} />}
        {s === undefined || s.milestones.length === 0 ? null : <WorkStages work={s} stages={stages} />}
      </>
    );
    return card(item, foot);
  };
  return (
    <>
      <NumbersStatus read={numbers} />
      <StagesStatus stages={stages} />
      <ListControls className={filtersOpen ? undefined : styles.folded} label={t.listControls}
        sort={{ label: t.sortLabel, value: order, onChange: setOrder,
          options: [{ value: "rok", label: t.sortByDue }, { value: "naziv", label: t.sortByTitle }] }}
        completed={{ label: t.showCompleted, checked: completed || onlySubmitted, onChange: setCompleted,
          disabled: onlySubmitted, hint: onlySubmitted ? t.completedFixed : undefined }}>
        <InlineChoice<string> label="Grupiranje" value={mode} onChange={setMode}
          options={[{ value: "state", label: "Po statusu" }, { value: "course", label: "Po kolegiju" }, { value: "flat", label: "Bez grupiranja" }]} />
      </ListControls>
      <div className={styles.results}>
        <span role="status">{hidden === found ? "Svi pronađeni radovi su predani." : `Pronađeno ${hrCount(found, t.workForms)}.`}
          {hidden > 0 && hidden < found && ` Skriveno ${hrCount(hidden, t.workForms)}.`}</span>
        {hidden > 0 && <Button tone="secondary" onClick={() => setCompleted(true)}>Uključi predane radove</Button>}
      </div>
      <FocusList items={current} pager={[index, next => pick(current[next]!.assignmentId)]}>
      {(visible) => mode === "flat" ? <TaskCardList label={w.title}>{visible.map(withFoot)}</TaskCardList>
        : mode === "course" ? Array.from(new Set(visible.map(item => item.courseName))).map(name => {
          const list = visible.filter(item => item.courseName === name);
          return <CalmGroup key={name} heading={name} headingLevel={2} count={list.length}
            open={!closed.has(name)} onOpenChange={open => setClosed(previous => {
              if (previous.has(name) === !open) return previous;
              const next = new Set(previous);
              if (open) next.delete(name);
              else next.add(name);
              return next;
            })}>
            <TaskCardList label={name}>{list.map(withFoot)}</TaskCardList>
          </CalmGroup>;
        }) : GROUPS.map((g) => {
        const rows = visible.filter((item) => g.has(kindOf(item)));
        return rows.length === 0 ? null : (
          <section key={g.key} aria-labelledby={`radovi-${g.key}`}>
            <h2 id={`radovi-${g.key}`} className={`${own.groupTitle} ${styles.groupTitle}`}>{`${t.filterStates[g.key]}: ${hrCount(rows.length, t.workForms)}`}</h2>
            <TaskCardList label={t.filterStates[g.key]}>{rows.map(withFoot)}</TaskCardList>
          </section>
        );
      })}
      </FocusList>
      {late.length === 0 ? null : (
        <Details open={lateOpen} onToggle={event => setLateOpen(event.currentTarget.open)} className={own.lateGroup} summary={`${t.filterStates.prosao}: ${hrCount(late.length, t.workForms)}`}>
          <TaskCardList label={t.filterStates.prosao}>{late.map(withFoot)}</TaskCardList>
        </Details>
      )}
    </>
  );
}
