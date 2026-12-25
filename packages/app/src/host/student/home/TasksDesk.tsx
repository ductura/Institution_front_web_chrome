"use client";

import { Button, LinkArrow, PracticeBadge, SearchField, SegmentedControl, hrCount } from "@ductura/ui";
import { Suspense, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import { PinButton } from "../../shell/pins/PinButton";
import { InlineChoice } from "../../shared/InlineChoice";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { LoadAlert } from "../../states/States";
import { counts, courseSlot, courseStats, groupByCourse, inWeek, isLate, matchesFilter, taskMatcher, urgency, type DeskFilter } from "./desk";
import RequestPanel from "../courses/extension-request/RequestPanel";
import { useDetails } from "./details";
import { heroDay, leafDate, protoDateTime, relativeDateTime, rowClock, shortDate, shortDateTime } from "./format";
import { useAppearance } from "../../settings/display/Appearance";
import { Guide } from "./Guide";
import { HeroPlan, PlanSection, usePlan, type PlanState } from "./PlanParts";
import { homeText as t } from "./messages.hr";
import { deadlineTag, extensionLine, nearTag, ORDERS, rowAction, rowRoute, sections, submittedText, type NextStep, type Order, type TaskRow } from "./model";
import { useStoredChoice } from "./stored";
import styles from "./TasksDesk.module.css";

const FILTERS = ["all", "week", "late", "submitted"] as const satisfies readonly DeskFilter[];

const dueText = protoDateTime;

/** The count in a capsule rolls through a registered integer property; the real number stays for assistive technology. */
export function Num({ n }: { n: number }) {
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

/** Move the selection immediately, then swap the list while it is transparent.
 * Only one set of live task controls exists, even during rapid reversals. */
function useTaskFilter() {
  const [selected, select] = useStoredChoice<DeskFilter>("filter", "all", FILTERS);
  const [leaving, setLeaving] = useState<DeskFilter | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const animation = useRef<Animation | null>(null);
  const filter = leaving ?? selected;

  useEffect(() => () => animation.current?.cancel(), []);
  useLayoutEffect(() => {
    const node = results.current;
    const previous = animation.current;
    if (!node || leaving !== null || !previous) return;
    previous.cancel();
    animation.current = node.animate(
      [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }],
      { duration: 230, easing: "cubic-bezier(.2,.8,.2,1)" },
    );
  }, [leaving]);

  function change(next: DeskFilter) {
    if (next === selected) return;
    const node = results.current;
    const reduced = document.documentElement.matches('[data-animation="less"], [data-animation="off"], [data-display-motion="reduce"]')
      || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    select(next);
    if (!node?.animate || reduced) {
      animation.current?.cancel();
      animation.current = null;
      setLeaving(null);
      return;
    }
    // A second click during exit only changes the destination.
    if (leaving !== null) return;
    const opacity = getComputedStyle(node).opacity;
    animation.current?.cancel();
    setLeaving(filter);
    const exit = node.animate([{ opacity }, { opacity: 0 }], { duration: 145, easing: "ease-in", fill: "forwards" });
    animation.current = exit;
    exit.onfinish = () => { if (animation.current === exit) setLeaving(null); };
  }
  return { selected, filter, change, results };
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

/**
 * DIZ-ZADACI-SREDINA (DAN-1623): the time left under the big clock of the next deadline, as plain text (Daniel 13. 12.: no icon),
 * counting hours and minutes in the last day. The row says the deadline for assistive technology, so this is for the eye only.
 */
function TimeLeft({ dueAt, now }: { dueAt: string; now: number }) {
  const left = Date.parse(dueAt) - now;
  if (Number.isNaN(left) || left <= 0) return null;
  const minutes = Math.floor(left / 60000);
  const text = left < DAY
    ? t.timeLeftHours.replace("{h}", String(Math.floor(minutes / 60))).replace("{m}", String(minutes % 60))
    : t.timeLeft.replace("{n}", hrCount(Math.ceil(left / DAY), t.dayForms));
  return (
    <span className={styles.time} aria-hidden="true">
      {text}
    </span>
  );
}

/** The flag in the tag of the next deadline. */
function Flag() {
  return <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 21V4M6 4h11l-2.5 4L17 12H6" /></svg>;
}

/** Daniel 6. 12.: the deadline as a calendar leaf, the day over the short month; the row says the full deadline for assistive technology. */
export function Leaf({ dueAt, tone }: { dueAt: string; tone: "late" | "near" | undefined }) {
  const date = leafDate(dueAt);
  if (date === null) return null;
  return <span className={styles.cal} data-tone={tone}><b>{date.day}</b><small>{t.monthsShort[date.month - 1]}</small></span>;
}

/** Daniel 4. 12. (9): the instructions under the card, in the reading serif, with the word range. */
function DetailsPanel({ id, toggleId, row, now, plan, focusPlan = 0, onClose }: {
  id: string; toggleId: string; row: TaskRow; now: number; plan: PlanState | null; focusPlan?: number; onClose: () => void;
}) {
  const assignmentId = row.id;
  const [attempt, setAttempt] = useState(0);
  const details = useDetails(assignmentId, true, attempt);
  const instructions = useRef<HTMLDivElement>(null);
  const revisionDue = row.revision?.dueAt ? dueText(row.revision.dueAt) : "";
  return (
    <div className={styles.details} data-focus-plan={focusPlan > 0 || undefined} id={id} role="region" aria-labelledby={toggleId} onKeyDown={event => {
      // A date picker or an in-progress draft owns Escape. Never discard typed input by accident.
      if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing ||
        !(event.target instanceof HTMLElement) || event.target.closest("input, textarea, select, [contenteditable], [role=dialog]")) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }}>
      {revisionDue && <p className={styles.revisionDue}>{t.revisionDue.replace("{due}", revisionDue)}</p>}
      <div className={styles.instructionBlock} ref={instructions} tabIndex={-1} aria-live="polite" aria-busy={details.kind === "loading"}>
        {details.kind === "loading" ? <p className={styles.dnote}>{t.detailsLoading}</p>
          : details.kind === "unavailable" ? (
            <div className={styles.retryLine}>
              <p className={styles.dnote}>{t.detailsUnavailable}</p>
              <button type="button" className={styles.planLink} onClick={() => {
                instructions.current?.focus({ preventScroll: true });
                setAttempt(value => value + 1);
              }}>{t.retry}</button>
            </div>
          ) : <>
            <p className={styles.instructions}>{details.instructions ?? t.detailsNone}</p>
            {details.words === null ? null : <p className={styles.dnote}>{details.words}</p>}
          </>}
      </div>
      {/* FUN-MOJ-PLAN: the student's own steps, for a task still open. */}
      {plan === null ? null : <PlanSection plan={plan} taskId={assignmentId} focusKey={focusPlan} />}
      {/* NF-S-PRODULJ-WEB: "Zatraži produljenje" with the state of the request, for a task still open; after the
          deadline it asks for a late submission (ARH-E1). By the deadline alone: the work's state may be unknown. */}
      {row.kind === "predano" || row.revision ? null : <RequestPanel assignmentId={assignmentId} kind={Date.parse(row.dueAt) < now ? "late_exception" : "extension"} dueAt={row.dueAt} />}
    </div>
  );
}

/** The row's one link; the hero's is the filled one (DAN-1623), every other row's is outlined. */
function OpenLink({ row, base, label, whenId, lead = false }: { row: TaskRow; base: Base; label: string; whenId: string; lead?: boolean }) {
  return (
    <a className={styles.open} data-tone={lead ? "primary" : "secondary"} aria-label={t.openFor.replace("{action}", label).replace("{title}", row.title)}
      aria-describedby={whenId} href={appHref(base, rowRoute(row))}>{label}<LinkArrow /></a>
  );
}

/**
 * One primary button per row (STU-R07, P-13, PAR2-A4): "Započni rad" is not drawn here; it stays on the
 * course's own task cards (E-3), and the row's one link leads to the task. Where it leads is `rowRoute`:
 * an open notice first, a submitted work its receipt (G-7), else the work.
 */
export function Row({ row, now, base, lead = false, suggested, mobile = false }: { mobile?: boolean; suggested?: NextStep | undefined; row: TaskRow; now: number; base: Base; lead?: boolean }) {
  // DIZ-ZADACI-SREDINA: the label says the state; an unknown state promises neither "Nastavi" nor "Potvrda".
  const { label } = rowAction(row.kind, row.unknown === true, row.revision);
  // A submitted row must never present the deadline as the time of submission.
  const displayAt = row.kind === "predano" ? row.submitted?.submittedAt ?? "" : row.dueAt;
  const clock = rowClock(displayAt, now);
  const near = row.kind === "predano" ? null : nearTag(row.dueAt, now);
  const deadline = deadlineTag(row, now);
  // The deadline is said once: a near one as its phrase with the short date and time, a passed one as its own phrase with the day.
  const nearText = near === null ? null : t.deadlineBadge.replace("{when}", near).replace("{date}", shortDateTime(row.dueAt));
  const lateText = deadline?.kind === "late" ? t.deadlinePassedShort.replace("{date}", shortDate(row.dueAt)) : null;
  const extension = extensionLine(row, dueText);
  // DIZ-ZADACI-STATUS: an unknown state is said as such, and its passed deadline is stated without the late tone.
  const state = row.unknown === true ? t.stateUnknown : row.revision ? t.revisionState : row.kind === "rad" ? t.continueMeta : row.kind === "zadatak" ? t.notStarted : null;
  const lateTone = deadline?.kind === "late" && row.unknown !== true ? "late" : undefined;
  // E-2h: the row's link names the task and is described by the line with the deadline and its tags.
  const whenId = lead ? `po-rok-n-${row.id}` : `po-rok-${row.id}`;
  // The work to continue stands above the list as its own region named by the task; the list does not repeat it.
  const Item = lead ? "section" : "li";
  // A notice is read on its own page first, so only the other rows open in place.
  const [open, setOpen] = useReturnState("tasks:instructions:" + row.id, false);
  // Opening the panel from the card's plan line puts the focus in the field for a new step.
  const [focusPlan, setFocusPlan] = useState(0);
  const toggleId = useId();
  const panelId = `po-upute-${row.id}`;
  const toggle = useRef<HTMLButtonElement>(null);
  const closeDetails = () => {
    setOpen(false);
    toggle.current?.focus();
  };
  const plan = usePlan(row.id);
  const hasPlan = row.kind === "zadatak" || row.kind === "rad";
  const preview = (lead || plan.steps.length > 0) && hasPlan ? (
    <HeroPlan plan={plan} title={row.title} panelId={panelId} open={open} compact={mobile} unknown={row.unknown === true}
      onOpen={() => { setOpen(true); setFocusPlan((n) => n + 1); }} />
  ) : null;
  const tone = lateTone ?? (urgency(row, now) === "near" ? "near" : undefined);
  const leadState = row.unknown === true ? t.leadState.unknown : row.revision ? t.revisionState : row.kind === "predano" ? null : t.leadState[row.kind];
  return (
    <Item className={styles.item} data-next-step={suggested?.reason} aria-labelledby={lead ? "po-n" : undefined} data-slot={courseSlot(row.course)} data-kind={row.kind} data-return-row={row.id} data-u={urgency(row, now) ?? undefined} data-lead={lead || undefined}>
      {lead ? null : <span className={styles.disc} aria-hidden="true"><Leaf dueAt={displayAt} tone={tone} /></span>}
      {/* Daniel 4. 12. (C): two lines, the title in the reading serif, then the course, the state and the deadline, said once and unboxed. */}
      <span className={styles.body}>
        {suggested && <span className={styles.suggested}>{t.next.heading}<span className={styles.sr}> {t.next.reasons[suggested.reason]}</span></span>}
        {lead ? (
          <span className={styles.lead}>
            <Flag />{t.nextHeading}
            {leadState === null ? null : <><span className={styles.sep} aria-hidden="true" /><span>{leadState}</span></>}
          </span>
        ) : null}
        {row.kind === "obavijest" ? (
          <span className={styles.title} id={lead ? "po-n" : undefined}>{row.title}</span>
        ) : (
          <label className={styles.title} id={lead ? "po-n" : undefined} htmlFor={toggleId}>{row.title}</label>
        )}
        {!mobile && preview}
        {hasPlan && plan.temporary && !open ? <span className={styles.dnote} role="alert">{t.plan.temporary}</span> : null}
        <span className={styles.when} id={whenId}>
          <span className={styles.eyebrow}>{row.course}</span>
          {state === null || lead ? null : <span>{state}</span>}
          {row.words === undefined ? null : <span>{hrCount(row.words, t.wordForms).replace(String(row.words), row.words.toLocaleString("hr-HR"))}</span>}
          {row.kind === "predano" ? <span>{submittedText(row, dueText)}</span>
            : deadline?.kind === "late" ? <span data-tone={lateTone}><span aria-hidden="true">{lateText}</span><span className={styles.sr}>{deadline.text}</span></span>
            : dueText(row.dueAt) === "" ? null
            : <span className={styles.due} data-tone={urgency(row, now) === "near" ? "near" : undefined}>
                {/* Daniel 6. 12.: the leaf shows the day, so the line says the deadline for assistive technology only. */}
                <span className={styles.sr}>{(row.revision ? t.revisionDue : row.extended ? t.extendedDue : t.due).replace("{due}", dueText(row.dueAt))}</span>
                {/* The near tag reads the same as on Moji kolegiji (PAR2-A3), apart from its comma. */}
                {nearText === null ? null : <><span className={styles.sr}>, </span><span className={styles.sr}>{near}</span></>}
              </span>}
          {deadline === null || deadline.kind === "late" ? null : <span>{deadline.text}</span>}
          {extension === null ? null : <span className={styles.meta}>{extension}</span>}
          {row.kind === "obavijest" ? <span data-tone="first">{t.noticeFirst}</span> : null}
          <PracticeBadge practice={row.practice} />
        </span>
        {row.revision && row.submitted ? (
          <a className={styles.previousReceipt} href={appHref(base, rowRoute({ id: row.id, kind: "predano" }))}
            aria-label={t.openFor.replace("{action}", t.previousReceipt).replace("{title}", row.title)}>{t.previousReceipt}</a>
        ) : null}
      </span>
      {/* DIZ-ZADACI-SREDINA: the deadline's time in bold with its day under it; the hero shows it large. For the eye only. */}
      {clock === null ? <span className={styles.clock} aria-hidden="true" /> : lead ? (
        <span className={styles.clock} aria-hidden="true">
          <span className={styles.cday}>{heroDay(row.dueAt, now)}</span>
          <b className={styles.ctime}>{clock.time}</b>
          <TimeLeft dueAt={row.dueAt} now={now} />
        </span>
      ) : (
        <span className={styles.clock} aria-hidden="true" data-tone={row.kind === "predano" ? undefined : tone}>
          <b className={styles.ctime}>{clock.time}</b>
          <span className={styles.cday}>{row.kind === "predano" ? t.sections.predano : clock.day}</span>
        </span>
      )}
      {mobile && preview}
      {/* DAN-1623: the hero leads with its action, then the instructions and the pin; a row says the instructions first. */}
      <span className={styles.actions}>
        {lead ? <OpenLink row={row} base={base} label={label} whenId={whenId} lead /> : null}
        {row.kind === "obavijest" ? null : (
          <button type="button" id={toggleId} ref={toggle} className={styles.more} aria-expanded={open} aria-controls={panelId}
            onKeyDown={event => {
              if (open && event.key === "Escape" && !event.defaultPrevented) {
                event.preventDefault();
                event.stopPropagation();
                closeDetails();
              }
            }}
            aria-label={t.detailsFor.replace("{title}", row.title)} onClick={() => {
              setFocusPlan(0);
              setOpen((was) => !was);
            }}>
            <span aria-hidden="true">{t.details}</span>
            <svg className={styles.chev} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9 6 6 6-6 6" /></svg>
          </button>
        )}
        {row.kind === "obavijest" ? null : <PinButton href={`/student/radni-prostor/${encodeURIComponent(row.id)}`} label={row.title} />}
        {lead ? null : <OpenLink row={row} base={base} label={label} whenId={whenId} />}
      </span>
      {open ? <DetailsPanel id={panelId} toggleId={toggleId} row={row} now={now} onClose={closeDetails} plan={hasPlan ? plan : null} focusPlan={focusPlan} /> : null}
    </Item>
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

export { ListSkeleton as TasksSkeleton } from "../../states/ListSkeleton";

const shareText =(stat: { submitted: number; total: number } | undefined) =>
  stat === undefined ? null : t.submittedOf.replace("{n}", String(stat.submitted)).replace("{total}", String(stat.total));

type Group = { readonly key: string; readonly heading: string; readonly slot: number | null; readonly share: string | null; readonly progress: { readonly submitted: number; readonly total: number } | null; readonly rows: readonly TaskRow[] };

const mobileQuery = "(max-width: 640px)";
function listenMobile(notify: () => void) {
  const media = window.matchMedia?.(mobileQuery);
  media?.addEventListener?.("change", notify);
  return () => media?.removeEventListener?.("change", notify);
}

/**
 * E-2 "Moji zadaci" in glass, one column of the current tasks: one bar (search, the three views, the order),
 * a collapsible list for each group; by course each course says what is submitted.
 * The deadlines export lives in the rail's "Ostalo" (Daniel 4. 12.).
 */
export function TasksDesk({ rows, now, base, order, onOrder, onRetryStates, checkingReturns = false, suggestion }: {
  suggestion?: { step: NextStep; content: ReactNode } | null;
  checkingReturns?: boolean;
  rows: readonly TaskRow[];
  now: number;
  base: Base;
  order: Order;
  onOrder: (order: Order) => void;
  /** DIZ-ZADACI-STATUS: given while the work states are not known; the notice above the list reads them again. */
  onRetryStates?: () => void;
}) {
  useReturnScroll();
  const [query, setQuery] = useReturnState("tasks:query", "");
  const searching = query.trim() !== "";
  const normalFolds = useReturnState<readonly string[]>("tasks:folded", []);
  const searchFolds = useReturnState<readonly string[]>("tasks:search-folded", []);
  const [folded, setFolded] = searching ? searchFolds : normalFolds;
  // A group closed for a previous search must not hide a new match.
  function search(next: string) {
    if (searching && folded.length && next.trim() !== query.trim()) setFolded([]);
    setQuery(next);
  }
  const { selected, filter, change, results } = useTaskFilter();
  const allDone = !checkingReturns && rows.length > 0 && rows.every((row) => row.kind === "predano");
  const statesKnown = onRetryStates === undefined;
  const stats = useMemo(() => new Map(courseStats(statesKnown ? rows : []).map((stat) => [stat.course, stat])), [rows, statesKnown]);
  const searched = useMemo(() => rows.filter(taskMatcher(query)), [rows, query]);
  const count = useMemo(() => counts(searched, now), [searched, now]);
  // The "Rok prošao" view stays put while the student types: it is offered by all rows, not by the search.
  const anyLate = useMemo(() => rows.some((row) => isLate(row, now)), [rows, now]);
  const shown = useMemo(() => searched.filter((row) => matchesFilter(row, filter, now)), [searched, filter, now]);
  // Every assignment, including the nearest one, belongs to exactly one group.
  const groups = useMemo<Group[]>(() => order === "rok"
    ? sections(shown, now, "rok").map((section) => ({ key: section.key, heading: t.sections[section.key], slot: null, share: null, progress: null, rows: section.rows }))
    : groupByCourse(shown).map((group) => ({ key: group.course, heading: group.course, slot: group.slot, share: shareText(stats.get(group.course)), progress: stats.get(group.course) ?? null, rows: group.rows })), [shown, order, now, stats]);
  const focusMode = useAppearance().look === "Focus";
  const [picked, pick] = useReturnState("tasks:focus", "");
  const sequence = useMemo(() => focusMode ? groups.flatMap(group => group.rows) : [], [focusMode, groups]);
  const index = Math.max(0, sequence.findIndex(row => row.id === picked));
  const active = sequence[index];
  const visible = focusMode && active ? groups.filter(group => group.rows.includes(active)).map(group => ({...group,rows:[active]})) : groups;
  const mobile = useSyncExternalStore(listenMobile, () => window.matchMedia?.(mobileQuery).matches ?? false, () => false);
  const groupKey = (group: Group) => JSON.stringify([order, group.key, focusMode ? active?.id : null]);
  // Promote an equivalent first action. A closed group, a different sort or a filter must never hide the recommendation.
  const firstGroup = visible[0];
  const first = firstGroup?.rows[0];
  const inline = mobile && firstGroup && first && !folded.includes(groupKey(firstGroup))
    && suggestion?.step.row?.id === first.id && suggestion.step.route === rowRoute(first)
    ? suggestion.step : undefined;
  const advance = (by: number) => pick(sequence[(index + sequence.length + by) % sequence.length]!.id);
  const tabs: { value: DeskFilter; label: string; n: number; disabled?: boolean }[] = [
    { value: "all", label: t.desk.filterAll, n: count.all },
    { value: "week", label: t.desk.filterWeek, n: count.week },
    // DIZ-ROK-PROSAO: the open work whose deadline has passed, offered only when there is some.
    ...(anyLate || filter === "late" ? [{ value: "late" as const, label: t.desk.filterLate, n: count.late }] : []),
    { value: "submitted", label: t.desk.filterSubmitted, n: count.submitted, disabled: rows.every((row) => row.kind !== "predano") },
  ];
  const searchField = useRef<HTMLInputElement>(null);
  const filterBar = useRef<HTMLDivElement>(null);
  const matchesElsewhere = searching && shown.length === 0 && searched.length > 0;
  const clearQueryOnly = searching && searched.length === 0 && rows.some(row => matchesFilter(row, filter, now));
  const recover = () => {
    if (!matchesElsewhere) search("");
    if (!clearQueryOnly) change("all");
    if (clearQueryOnly) searchField.current?.focus();
    else filterBar.current?.querySelector<HTMLButtonElement>("button[aria-pressed]")?.focus();
  };
  return (
    <>
    {!mobile && suggestion?.content}
    <section className={styles.desk} data-dense={rows.length >= 5 || undefined} aria-labelledby="po-h"
      onKeyDown={event => {
        // The Search key dismisses the phone keyboard without following a link or changing a filter.
        if (event.target !== searchField.current || event.key !== "Enter" || event.defaultPrevented ||
          event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || !searching || selected !== filter) return;
        const target = results.current?.querySelector<HTMLElement>("details > summary, [data-recover] button");
        if (!target) return;
        event.preventDefault();
        target.focus({ preventScroll: true });
        target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }}>
      {/* The page's h1 already says "Moji zadaci", so the list's own name is for assistive technology. */}
      <h2 id="po-h" className={styles.sr}>{t.tasksHeading}</h2>
      {/* DAN-1623: the search stands at the top right, level with the title. */}
      <SearchField
        className={styles.search}
        inputRef={searchField}
        label={t.desk.search}
        placeholder={t.desk.search}
        value={query}
        onChange={search}
        clearLabel={t.desk.searchClear}
        resultCount={shown.length}
        countText={(n) => hrCount(n, t.desk.taskForms)}
      />
      {onRetryStates === undefined ? null : <LoadAlert body={t.desk.unknownNotice} retry={{ label: t.retry, onRetry: onRetryStates }} />}
      {/* The guide reads the address (useSearchParams), so only it waits for the client. */}
      <Suspense fallback={null}><Guide /></Suspense>
      <div ref={filterBar}>
        <InlineChoice<Order> id="po-poredak" label={t.orderLabel} value={order} onChange={onOrder}
          options={ORDERS.map(value => ({ value, label: t.orders[value] }))}
          before={
            <SegmentedControl
              slide
              className={styles.filters}
              label={t.desk.filterLabel}
              value={selected}
              onChange={(value) => change(value as DeskFilter)}
              options={tabs.map((tab) => ({ value: tab.value, label: <>{tab.label}<Num n={tab.n} /></>, disabled: tab.disabled }))}
            />
          }
        />
      </div>
      {/* The search field and filters stay in place as results change on a phone. */}
      {allDone && shown.length > 0 && !searching && <div className={styles.done}><p>{t.desk.allDone}</p></div>}
      {mobile && !inline && !searching && suggestion?.content}
      <div className={styles.results} ref={results} data-order={order}>
        {shown.length === 0 ? (
          <div className={styles.empty} data-recover="">
            <p role="status">{matchesElsewhere ? t.desk.outsideView
              : searching ? t.desk.noMatches
              : filter === "week" ? t.desk.noWeek
              : filter === "late" && !onRetryStates ? t.desk.noLate
              : filter === "submitted" && !onRetryStates ? t.desk.noSubmitted : t.desk.empty}</p>
            {searching || filter !== "all" ? (
              <Button tone="secondary" onClick={recover}>
                {matchesElsewhere ? t.desk.showMatches.replace("{count}", String(searched.length)) : clearQueryOnly ? t.desk.clearQuery : t.desk.showAll}
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            {focusMode && sequence.length>1 && <div className={styles.focusBar}><button type="button" aria-label="Prethodni zadatak" onClick={()=>advance(-1)}>←</button><span aria-live="polite">{index+1} od {sequence.length}</span><button type="button" aria-label="Sljedeći zadatak" onClick={()=>advance(1)}>→</button></div>}
            {visible.map((group) => {
              const foldKey = groupKey(group);
              const head = (
                <>
                  <svg className={styles.gchev} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6" /></svg>
                  <h3 className={styles.ghead}>
                    <span>{group.heading}</span>
                    {/* The count is quiet to the eye and read as "3 zadatka" after the name. */}
                    <span className={styles.gcount} aria-hidden="true">{group.rows.length}</span>
                    <span className={styles.sr}>{`, ${hrCount(group.rows.length, t.desk.taskForms)}`}</span>
                  </h3>
                  {group.progress === null ? null : <Ring submitted={group.progress.submitted} total={group.progress.total} />}
                  {group.share === null ? null : <span className={styles.gshare}>{group.share}</span>}
                  <span className={styles.grule} aria-hidden="true" />
                </>
              );
              const list = (
                <ul className={styles.list}>
                  {group.rows.map((row) => <Row key={row.id} row={row} mobile={mobile} now={now} base={base} suggested={row === first ? inline : undefined} />)}
                </ul>
              );
              // DAN-1623: every group folds under its head, open at first (a late task can still be handed in).
              return (
                <details className={`${styles.group} ${styles.fold}`} key={`${order}:${group.key}:${focusMode ? index : "all"}`} data-slot={group.slot ?? undefined} data-return-group={`${order}:${group.key}`}
                  open={!folded.includes(foldKey)}
                  onToggle={event => {
                    const closed = !event.currentTarget.open;
                    setFolded(old => closed === old.includes(foldKey) ? old
                      : closed ? [...old, foldKey] : old.filter(key => key !== foldKey));
                  }}>
                  <summary className={styles.gtop}>{head}</summary>
                  {list}
                </details>
              );
            })}
          </>
        )}
      </div>
      {/* During a search, show the matches and recovery before a separate recommendation. */}
      {mobile && !inline && searching && suggestion?.content}
    </section>
    </>
  );
}
