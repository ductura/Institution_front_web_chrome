"use client";

import { Button, PracticeBadge, SearchField, SegmentedControl, hrCount } from "@ductura/ui";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import { PinButton } from "../../shell/pins/PinButton";
import { LoadAlert } from "../../states/States";
import { counts, courseSlot, courseStats, groupByCourse, inWeek, isLate, matchesFilter, matchesQuery, urgency, type DeskFilter } from "./desk";
import RequestPanel from "../courses/extension-request/RequestPanel";
import { useDetails } from "./details";
import { leafDate, protoDateTime, relativeDateTime, shortDate, shortDateTime } from "./format";
import { Guide } from "./Guide";
import { homeText as t } from "./messages.hr";
import { continueRow, deadlineTag, extensionLine, nearTag, ORDERS, rowAction, rowRoute, sections, submittedText, type Order, type TaskRow } from "./model";
import { useStoredChoice } from "./stored";
import styles from "./TasksDesk.module.css";

const FILTERS = ["all", "week", "late", "submitted"] as const satisfies readonly DeskFilter[];

const dueText = protoDateTime;

/** The count in a capsule rolls through a registered integer property; the real number stays for assistive technology. */
function Num({ n }: { n: number }) {
  // Set through the CSSOM, not a style attribute: the page policy is `style-src 'self'`, which drops inline styles.
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => { ref.current?.style.setProperty("--n", String(n)); }, [n]);
  return (
    <>
      <span ref={ref} className={styles.num} aria-hidden="true" />
      <span className={styles.sr}>{n}</span>
    </>
  );
}

/** Submitted of all, as a small ring in the course hue; the text beside it says the same, so it is hidden from assistive technology. */
function Ring({ submitted, total }: { submitted: number; total: number }) {
  return (
    <svg className={styles.ring} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle className={styles.rtrack} cx="10" cy="10" r="8" pathLength="100" />
      <circle className={styles.rfill} cx="10" cy="10" r="8" pathLength="100" strokeDasharray={`${total === 0 ? 0 : Math.round((submitted / total) * 100)} 100`} />
    </svg>
  );
}

const DAY = 24 * 60 * 60 * 1000;
/** The span the bar measures: a full bar is two weeks or more left, an empty one the deadline itself. */
const SPAN = 14 * DAY;

/**
 * Daniel 4. 12. (7): the time left to the deadline as a bar in the course hue (warm when near), the time
 * itself centred under it, counting hours and minutes in the last day. The badge says the deadline for
 * assistive technology, so this is for the eye only.
 */
function TimeLeft({ dueAt, now }: { dueAt: string; now: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const left = Date.parse(dueAt) - now;
  const share = Number.isNaN(left) ? 0 : Math.min(1, Math.max(0, left / SPAN));
  // Set through the CSSOM, not a style attribute (style-src 'self').
  useEffect(() => { ref.current?.style.setProperty("--left", String(share)); }, [share]);
  if (Number.isNaN(left) || left <= 0) return null;
  const minutes = Math.floor(left / 60000);
  const text = left < DAY
    ? t.timeLeftHours.replace("{h}", String(Math.floor(minutes / 60))).replace("{m}", String(minutes % 60))
    : t.timeLeft.replace("{n}", hrCount(Math.ceil(left / DAY), t.dayForms));
  return (
    <span className={styles.time} data-near={left < 2 * DAY || undefined} aria-hidden="true">
      <span className={styles.track}><span ref={ref} className={styles.fill} /></span>
      <span className={styles.left}>{text}</span>
    </span>
  );
}

/** Daniel 6. 12.: the deadline as a calendar leaf, the day over the short month; the row says the full deadline for assistive technology. */
function Leaf({ dueAt, tone }: { dueAt: string; tone: "late" | "near" | undefined }) {
  const date = leafDate(dueAt);
  if (date === null) return null;
  return <span className={styles.cal} data-tone={tone}><b>{date.day}</b><small>{t.monthsShort[date.month - 1]}</small></span>;
}

/** Daniel 4. 12. (9): the instructions under the card, in the reading serif, with the word range. */
function DetailsPanel({ id, assignmentId, dueAt }: { id: string; assignmentId: string; dueAt: string | null }) {
  const details = useDetails(assignmentId, true);
  return (
    <div className={styles.details} id={id} role="region" aria-live="polite" aria-busy={details.kind === "loading"}>
      {details.kind === "loading" ? <p className={styles.dnote}>{t.detailsLoading}</p>
        : details.kind === "unavailable" ? <p className={styles.dnote}>{t.detailsUnavailable}</p>
        : <>
          <p className={styles.instructions}>{details.instructions ?? t.detailsNone}</p>
          {details.words === null ? null : <p className={styles.dnote}>{details.words}</p>}
        </>}
      {/* NF-S-PRODULJ-WEB: "Zatraži produljenje" with the state of the request, for a task still open. */}
      {dueAt === null ? null : <RequestPanel assignmentId={assignmentId} kind="extension" dueAt={dueAt} />}
    </div>
  );
}

/**
 * One primary button per row (STU-R07, P-13, PAR2-A4): "Započni rad" is not drawn here; it stays on the
 * course's own task cards (E-3), and the row's one link leads to the task. Where it leads is `rowRoute`:
 * an open notice first, a submitted work its receipt (G-7), else the work.
 */
export function Row({ row, now, base, lead = false }: { row: TaskRow; now: number; base: Base; lead?: boolean }) {
  const { label, primary } = rowAction(row.kind);
  const near = row.kind === "predano" ? null : nearTag(row.dueAt, now);
  const deadline = deadlineTag(row, now);
  // The deadline is said once: a near one as its phrase with the short date and time, a passed one as its own phrase with the day.
  const nearText = near === null ? null : t.deadlineBadge.replace("{when}", near).replace("{date}", shortDateTime(row.dueAt));
  const lateText = deadline?.kind === "late" ? t.deadlinePassedShort.replace("{date}", shortDate(row.dueAt)) : null;
  const extension = extensionLine(row, dueText);
  // DIZ-ZADACI-STATUS: an unknown state is said as such, and its passed deadline is stated without the late tone.
  const state = row.unknown === true ? t.stateUnknown : row.kind === "rad" ? t.continueMeta : row.kind === "zadatak" ? t.notStarted : null;
  const lateTone = deadline?.kind === "late" && row.unknown !== true ? "late" : undefined;
  // E-2h: the row's link names the task and is described by the line with the deadline and its tags.
  const whenId = lead ? `po-rok-n-${row.id}` : `po-rok-${row.id}`;
  // The work to continue stands above the list as its own region named by the task; the list does not repeat it.
  const Item = lead ? "section" : "li";
  // A notice is read on its own page first, so only the other rows open in place.
  const [open, setOpen] = useState(false);
  const panelId = `po-upute-${row.id}`;
  return (
    <Item className={styles.item} aria-labelledby={lead ? "po-n" : undefined} data-slot={courseSlot(row.course)} data-kind={row.kind} data-u={urgency(row, now) ?? undefined} data-lead={lead || undefined}>
      <span className={styles.disc} aria-hidden="true"><Leaf dueAt={row.dueAt} tone={lateTone ?? (urgency(row, now) === "near" ? "near" : undefined)} /></span>
      {/* Daniel 4. 12. (C): two lines, the title in the reading serif, then the course, the state and the deadline, said once and unboxed. */}
      <span className={styles.body}>
        <span className={styles.title} id={lead ? "po-n" : undefined}>{row.title}</span>
        <span className={styles.when} id={whenId}>
          {lead ? <b className={styles.lead}>{t.continueHeading}</b> : null}
          <span className={styles.eyebrow}>{row.course}</span>
          {state === null ? null : <span>{state}</span>}
          {row.kind === "predano" ? <span>{submittedText(row, dueText)}</span>
            : deadline?.kind === "late" ? <span data-tone={lateTone}><span aria-hidden="true">{lateText}</span><span className={styles.sr}>{deadline.text}</span></span>
            : dueText(row.dueAt) === "" ? null
            : <span className={styles.due} data-tone={urgency(row, now) === "near" ? "near" : undefined}>
                {/* Daniel 6. 12.: the leaf shows the day, so the line says the deadline for assistive technology only. */}
                <span className={styles.sr}>{(row.extended ? t.extendedDue : t.due).replace("{due}", dueText(row.dueAt))}</span>
                {/* The near tag reads the same as on Moji kolegiji (PAR2-A3), apart from its comma. */}
                {nearText === null ? null : <><span className={styles.sr}>, </span><span className={styles.sr}>{near}</span></>}
              </span>}
          {deadline === null || deadline.kind === "late" ? null : <span>{deadline.text}</span>}
          {extension === null ? null : <span className={styles.meta}>{extension}</span>}
          {row.kind === "obavijest" ? <span data-tone="first">{t.noticeFirst}</span> : null}
          <PracticeBadge practice={row.practice} />
        </span>
      </span>
      <span className={styles.tools}>
        {row.kind === "obavijest" ? null : (
          <button type="button" className={styles.more} aria-expanded={open} aria-controls={panelId}
            aria-label={t.detailsFor.replace("{title}", row.title)} title={t.details} onClick={() => setOpen((was) => !was)}>
            <svg className={styles.chev} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6" /></svg>
          </button>
        )}
        {row.kind === "obavijest" ? null : <PinButton href={`/student/radni-prostor/${encodeURIComponent(row.id)}`} label={row.title} />}
      </span>
      {/* The one link with the time left under it, centred (Daniel 4. 12.). */}
      <span className={styles.actions}>
        <a className={styles.open} data-tone={lead && primary ? "primary" : "secondary"} aria-label={t.openFor.replace("{action}", label).replace("{title}", row.title)}
          aria-describedby={whenId} href={appHref(base, rowRoute(row))}>{label}</a>
        {row.kind === "predano" ? null : <TimeLeft dueAt={row.dueAt} now={now} />}
      </span>
      {open ? <DetailsPanel id={panelId} assignmentId={row.id} dueAt={row.kind === "predano" ? null : row.dueAt} /> : null}
    </Item>
  );
}

/** The empty view's drawing in the rail's teal and the accent: a clipboard of lines, its tick drawn in once. */
function EmptyArt() {
  return (
    <svg className={styles.emptyArt} viewBox="0 0 120 96" aria-hidden="true" focusable="false">
      <rect x="22" y="14" width="76" height="70" rx="10" fill="#3fb39a" fillOpacity=".25" />
      <rect x="30" y="8" width="60" height="70" rx="8" fill="#3fb39a" />
      <path d="M42 26h36M42 36h36M42 46h22" stroke="#1d7466" strokeWidth="3" strokeLinecap="round" />
      <circle cx="84" cy="70" r="16" fill="#e0a043" />
      <path className={styles.emptyTick} d="m76 70 6 6 11-12" fill="none" stroke="#5a3410" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Daniel 4. 12. (1): one sentence above the cards on what the week holds: how many deadlines and the
 * nearest, else the next one; passed deadlines said apart. Nothing when nothing is open.
 */
export function weekSummary(rows: readonly Pick<TaskRow, "kind" | "dueAt" | "unknown">[], now: number): string | null {
  const open = rows.filter((row) => row.kind !== "predano" && !Number.isNaN(Date.parse(row.dueAt)));
  const late = open.filter((row) => isLate(row, now)).length;
  const ahead = open.filter((row) => Date.parse(row.dueAt) >= now).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  const week = ahead.filter((row) => inWeek(row, now)).length;
  const next = ahead[0];
  const parts: string[] = [];
  if (week > 0 && next !== undefined) {
    parts.push(t.desk.summaryWeek.replace("{n}", hrCount(week, t.desk.deadlineForms)).replace("{when}", relativeDateTime(next.dueAt, now)));
  } else if (next !== undefined) {
    parts.push(t.desk.summaryNone, t.desk.summaryNext.replace("{when}", relativeDateTime(next.dueAt, now)));
  }
  if (late > 0) parts.push(t.desk.summaryLate.replace("{n}", hrCount(late, t.desk.taskForms)));
  return parts.length === 0 ? null : parts.join(" ");
}

/** Daniel 4. 12. (3): the list while it loads, three cards' shapes; the status names it for assistive technology. */
export function TasksSkeleton({ label }: { label: string }) {
  return (
    <div className={`${styles.desk} ${styles.skel}`} aria-busy="true" role="status">
      <span className={styles.sr}>{label}</span>
      {[0, 1, 2].map((key) => (
        <div className={styles.skelItem} key={key} aria-hidden="true">
          <span className={`${styles.skelBar} ${styles.skelDot}`} />
          <span className={styles.skelLines}><span className={styles.skelBar} /><span className={styles.skelBar} /></span>
          <span className={`${styles.skelBar} ${styles.skelAct}`} />
        </div>
      ))}
    </div>
  );
}

const shareText =(stat: { submitted: number; total: number } | undefined) =>
  stat === undefined ? null : t.submittedOf.replace("{n}", String(stat.submitted)).replace("{total}", String(stat.total));

type Group = { readonly key: string; readonly heading: string; readonly slot: number | null; readonly share: string | null; readonly progress: { readonly submitted: number; readonly total: number } | null; readonly rows: readonly TaskRow[] };

/**
 * E-2 "Moji zadaci" in glass, one column of the current tasks: one bar (search, the three views, the order),
 * the work to continue leading once, then the other rows; by course each course says what is submitted.
 * The deadlines export lives in the rail's "Ostalo" (Daniel 4. 12.).
 */
export function TasksDesk({ rows, now, base, order, onOrder, onRetryStates }: {
  rows: readonly TaskRow[];
  now: number;
  base: Base;
  order: Order;
  onOrder: (order: Order) => void;
  /** DIZ-ZADACI-STATUS: given while the work states are not known; the notice above the list reads them again. */
  onRetryStates?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useStoredChoice<DeskFilter>("filter", "all", FILTERS);
  const summary = useMemo(() => weekSummary(rows, now), [rows, now]);
  // Daniel 4. 12. (5): everything handed in is said once, with the tick drawn in.
  const allDone = rows.length > 0 && rows.every((row) => row.kind === "predano");
  const stats = useMemo(() => new Map(courseStats(rows).map((stat) => [stat.course, stat])), [rows]);
  const searched = useMemo(() => rows.filter((row) => matchesQuery(row, query)), [rows, query]);
  const count = useMemo(() => counts(searched, now), [searched, now]);
  // The "Rok prošao" view stays put while the student types: it is offered by all rows, not by the search.
  const anyLate = useMemo(() => rows.some((row) => isLate(row, now)), [rows, now]);
  const shown = useMemo(() => searched.filter((row) => matchesFilter(row, filter, now)), [searched, filter, now]);
  const current = continueRow(shown);
  // The work to continue leads the list once; the groups below hold the rest.
  const listed = current === null ? shown : shown.filter((row) => row !== current);
  const groups: Group[] = order === "rok"
    ? sections(listed, now, "rok").map((section) => ({ key: section.key, heading: t.sections[section.key], slot: null, share: null, progress: null, rows: section.rows }))
    : groupByCourse(listed).map((group) => ({ key: group.course, heading: group.course, slot: group.slot, share: shareText(stats.get(group.course)), progress: stats.get(group.course) ?? null, rows: group.rows }));
  const narrowed = query.trim() !== "" || filter !== "all";
  const showAll = () => { setQuery(""); setFilter("all"); };
  return (
    <section className={styles.desk} data-dense={rows.length >= 5 || undefined} aria-labelledby="po-h">
      <h2 id="po-h">{t.tasksHeading}</h2>
      {allDone ? (
        <div className={styles.done}>
          <EmptyArt />
          <p>{t.desk.allDone}</p>
        </div>
      ) : summary === null ? null : <p className={styles.summary}>{summary}</p>}
      {onRetryStates === undefined ? null : <LoadAlert body={t.desk.unknownNotice} retry={{ label: t.retry, onRetry: onRetryStates }} />}
      {/* The guide reads the address (useSearchParams), so only it waits for the client. */}
      <Suspense fallback={null}><Guide /></Suspense>
      <div className={styles.bar}>
        <SegmentedControl
          slide
          className={styles.filters}
          label={t.desk.filterLabel}
          value={filter}
          onChange={(value) => setFilter(value as DeskFilter)}
          options={[
            { value: "all", label: <>{t.desk.filterAll}<Num n={count.all} /></> },
            { value: "week", label: <>{t.desk.filterWeek}<Num n={count.week} /></> },
            // DIZ-ROK-PROSAO: the open work whose deadline has passed, offered only when there is some.
            ...(anyLate || filter === "late" ? [{ value: "late", label: <>{t.desk.filterLate}<Num n={count.late} /></> }] : []),
            { value: "submitted", label: <>{t.desk.filterSubmitted}<Num n={count.submitted} /></>, disabled: rows.every((row) => row.kind !== "predano") },
          ]}
        />
        {/* Daniel 4. 12.: the search stays, as the magnifier at the end of the bar that opens in place. */}
        <SearchField
          className={styles.search}
          label={t.desk.search}
          size="compact"
          value={query}
          onChange={setQuery}
          clearLabel={t.desk.searchClear}
          resultCount={shown.length}
          countText={(n) => hrCount(n, t.desk.taskForms)}
        />
        <SegmentedControl slide label={t.orderLabel} value={order} onChange={(value) => onOrder(value as Order)}
          options={ORDERS.map((value) => ({ value, label: t.orders[value] }))} />
      </div>
      {shown.length === 0 ? (
        <div className={styles.empty}>
          <EmptyArt />
          <p>{t.desk.empty}</p>
          {narrowed ? <Button tone="secondary" onClick={showAll}>{t.desk.showAll}</Button> : null}
        </div>
      ) : (
        <>
          {current === null ? null : (
            <Row key={current.id} row={current} now={now} base={base} lead />
          )}
          {groups.map((group) => {
            const head = (
              <>
                <h3 className={styles.ghead}>
                  {group.slot === null ? null : <span className={styles.dot} aria-hidden="true" />}
                  {group.heading}
                  {/* The count is quiet to the eye and read as "3 zadatka" after the name. */}
                  <span className={styles.gcount} aria-hidden="true">{group.rows.length}</span>
                  <span className={styles.sr}>{`, ${hrCount(group.rows.length, t.desk.taskForms)}`}</span>
                </h3>
                {group.progress === null ? null : <Ring submitted={group.progress.submitted} total={group.progress.total} />}
                {group.share === null ? null : <span className={styles.gshare}>{group.share}</span>}
              </>
            );
            const list = (
              <ul className={styles.list}>
                {group.rows.map((row) => <Row key={row.id} row={row} now={now} base={base} />)}
              </ul>
            );
            // DIZ-ROK-PROSAO: the passed deadlines are a group that folds, closed at first; the filter shows them open.
            // (current is the lead row above the groups.)
            // Opens by default: a late task can still be handed in. It folds only when something else is shown.
            return group.key === "prosao" && filter !== "late" && (current !== null || groups.length > 1) ? (
              <details className={`${styles.group} ${styles.fold}`} key={group.key} open>
                <summary className={styles.gtop}>{head}</summary>
                {list}
              </details>
            ) : (
              <div className={styles.group} key={group.key} data-slot={group.slot ?? undefined}>
                <div className={styles.gtop}>{head}</div>
                {list}
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}
