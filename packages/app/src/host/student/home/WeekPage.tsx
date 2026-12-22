"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";

import { messagesHr } from "../../../../../../locales/hr.ts";
import { appHref } from "../../../../../../src/components/index.ts";
import { createApi, signInHref } from "../../../../../../src/client/api.ts";
import { withMentoredAssignments } from "../../../../../../src/components/student/mentored-assignments.ts";
import { LoadAlert } from "../../states/States";
import { StudentDenied } from "../read/denied";
import { readMyWorks, type WorksRead } from "../read/works.ts";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { useHost } from "../../context";
import type { Base } from "../../../bases";
import { useHomeClock } from "./clock";
import { useDetails } from "./details";
import { protoDateTime, rowClock } from "./format";
import { flatRows, rowRoute, withRevisions, type TaskRow } from "./model";
import { readReturns } from "./next-read";
import { readSubmitted, type CoursesCall } from "../courses/read";
import { homeText as t } from "./messages.hr";
import { setDone, type Step } from "./plan";
import { changePlan, planSnapshot, refreshPlan, subscribePlan, type PlanSnapshot } from "./plan-store";
import { TasksSkeleton } from "./TasksDesk";
import { addDays, adjacentActivity, adjacentMonth, longDay, shortDay, weekdayName, weekDays, weekStart, weekTitle, zagrebDayOf } from "./week";
import { ListControls, SegmentedControl } from "@ductura/ui";
import { useDefaultedState } from "../../settings/views/use-default-state";
import { useViewDefaults } from "../../settings/views/use-view-defaults";
import monthStyle from "./month.module.css";
import styles from "./WeekPage.module.css";

const w = t.week;
const instructionsLabel = messagesHr.workspace.tabInstructions;

export type DayDeadline = { readonly row: TaskRow };
export type DayStep = { readonly row: TaskRow; readonly step: Step };
export type DayItems = { readonly day: string; readonly deadlines: readonly DayDeadline[]; readonly steps: readonly DayStep[] };

/** The deadlines due on each day and the steps planned for it, in the order of the day (deadlines by time). */
export function itemsByDay(days: readonly string[], rows: readonly TaskRow[], plans: ReadonlyMap<string, readonly Step[]>): DayItems[] {
  const buckets = new Map(days.map(day => [day, { day, deadlines: [] as DayDeadline[], steps: [] as DayStep[] }]));
  for (const row of rows) {
    const due = zagrebDayOf(row.dueAt);
    if (due) buckets.get(due)?.deadlines.push({ row });
    for (const step of plans.get(row.id) ?? []) {
      if (step.day) buckets.get(step.day)?.steps.push({ row, step });
    }
  }
  for (const { deadlines } of buckets.values()) {
    deadlines.sort((a, b) => Date.parse(a.row.dueAt) - Date.parse(b.row.dueAt));
  }
  return [...buckets.values()];
}

/** DIZ-POPISI-KONTROLE: without submitted works and finished steps, unless what is done is shown. */
export function withoutDone(rows: readonly TaskRow[], plans: ReadonlyMap<string, readonly Step[]>, completed: boolean) {
  if (completed) return { rows, plans };
  return {
    rows: rows.filter((row) => row.kind !== "predano"),
    plans: new Map([...plans].map(([id, steps]) => [id, steps.filter((step) => !step.done)] as const)),
  };
}

/**
 * STU-PLAN-WEB: the steps of each task with a plan (a task or a work), as the server keeps them (plan-store), shared
 * with the cards of the same page. Read after mount, so the server's markup and the first render agree.
 */
function usePlans(rows: readonly TaskRow[]) {
  const ids = useMemo(() => rows.filter((row) => row.kind === "zadatak" || row.kind === "rad").map((row) => row.id), [rows]);
  const collect = useCallback(() => new Map(ids.map((id) => [id, planSnapshot(id)] as const)), [ids]);
  const [snaps, setSnaps] = useState<ReadonlyMap<string, PlanSnapshot>>(new Map());
  useEffect(() => {
    const update = () => setSnaps(collect());
    const stops = ids.map((id) => subscribePlan(id, update));
    update();
    // Another tab or device may have changed a plan while this window was away.
    const onFocus = () => { for (const id of ids) void refreshPlan(id); };
    window.addEventListener("focus", onFocus);
    return () => { for (const stop of stops) stop(); window.removeEventListener("focus", onFocus); };
  }, [ids, collect]);
  const plans = useMemo(() => new Map([...snaps].map(([id, snap]) => [id, snap.steps] as const)), [snaps]);
  const unsaved = useMemo(() => new Set([...snaps].filter(([, snap]) => snap.status === "unsaved").map(([id]) => id)), [snaps]);
  // Each change is made to the plan as the server keeps it, never to this page's older copy.
  const toggle = (taskId: string, stepId: string, done: boolean) => { void changePlan(taskId, (saved) => setDone(saved, stepId, done)); };
  return { plans, unsaved, toggle };
}

/** Mount the shared read only on demand. A required notice is always opened through its own page. */
function Instructions({ row, reveal }: { row: TaskRow; reveal: boolean }) {
  const details = useDetails(row.id, true);
  const text = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (!reveal || details.kind !== "ready" || !text.current || window.innerWidth > 640) return;
    const rect = text.current.getBoundingClientRect();
    // Reveal a newly opened, short preview only while its toggle is still in view.
    if (rect.top > 56 && rect.top < window.innerHeight + 10 && rect.height < window.innerHeight / 2) {
      text.current.parentElement?.scrollIntoView?.({ block: "nearest" });
    }
  }, [details.kind, reveal]);
  if (details.kind !== "ready") return <p role="status">{details.kind === "loading" ? t.detailsLoading : t.detailsUnavailable}</p>;
  return <>
    <p ref={text}>{details.instructions ?? t.detailsNone}</p>
    {details.words && <p>{details.words}</p>}
  </>;
}

function TaskContext({ row, base, day, stepId, now }: { row: TaskRow; base: Base; day: string; stepId?: string; now: number }) {
  const id = useId();
  const key = JSON.stringify([day, row.id, stepId]);
  const [open, setOpen] = useReturnState("week:instructions:" + key, false);
  // A restored disclosure should never move the calendar during focus or pointer preview.
  const [reveal, setReveal] = useState(false);
  const clock = rowClock(row.dueAt, now);
  const passed = clock?.day === "Prošao" && row.kind !== "predano" && !row.unknown;
  const dueText = row.revision ? t.revisionDue : row.extended ? t.extendedDue : t.due;
  return (
    <div className={styles.context} data-return-row={key}>
      <span className={styles.course} id={id + "-course"}>{row.course}</span>
      <a className={styles.taskLink} aria-describedby={id + "-course " + id + "-when"} href={appHref(base, rowRoute(row))}>
        {row.title}{row.revision ? ` · ${t.next.revise}` : null}
      </a>
      <div className={styles.meta}>
        <span id={id + "-when"} className={styles.when}>
          {clock && <time dateTime={row.dueAt}>{stepId || row.extended
            ? dueText.replace("{due}", protoDateTime(row.dueAt))
            : w.deadlineAt.replace("{time}", clock.time)}</time>}
          {passed && <span>{w.passed}</span>}
          {row.kind === "predano" && <span>{w.submitted}</span>}
          {row.unknown && <span>{w.stateUnknown}</span>}
        </span>
        {row.revision && row.submitted && (
          <span data-return-row={"receipt:" + key}><a href={appHref(base, rowRoute({ id: row.id, kind: "predano" }))} aria-label={`${t.previousReceipt} · ${row.title}`}>
            {t.previousReceipt}
          </a></span>
        )}
        {row.kind !== "obavijest" && (
          <button type="button" className={styles.instructionsToggle} aria-expanded={open} aria-controls={id}
            aria-label={`${instructionsLabel} · ${row.title}`} onClick={() => { setReveal(!open); setOpen(value => !value); }}>{instructionsLabel}</button>
        )}
      </div>
      <div id={id} className={styles.instructions} aria-live="polite" hidden={!open}>
        {open && row.kind !== "obavijest" && <Instructions row={row} reveal={reveal} />}
      </div>
    </div>
  );
}

function DayCard({ items, today, now, base, toggle, unsaved }: { items: DayItems; today: boolean; now: number; base: Base; toggle: (taskId: string, stepId: string, done: boolean) => void; unsaved: ReadonlySet<string> }) {
  const { day, deadlines, steps } = items;
  const headingId = `mt-${day}`;
  const empty = deadlines.length === 0 && steps.length === 0;
  return (
    <li className={styles.day} data-empty={empty || undefined} data-today={today || undefined} aria-labelledby={headingId} {...(today ? { "aria-current": "date" as const } : {})}>
      <h2 id={headingId} tabIndex={-1} className={styles.dayHead}>
        <span className={styles.dayName}>{weekdayName(day)}</span>
        <span className={styles.dayDate}>{shortDay(day)}</span>
        {today ? <span className={styles.todayWord}>{w.today}</span> : null}
      </h2>
      <div className={styles.content}>
      {empty && <p className={styles.none}>
        <span className={styles.fullEmpty}>{w.empty}</span>
        <span className={styles.shortEmpty}>Nema stavki</span>
      </p>}
      {deadlines.length === 0 ? null : (
        <ul className={styles.items} aria-label={`${w.deadlines}, ${longDay(day)}`}>
          {deadlines.map(({ row }) => (
            <li key={row.id} className={styles.item}>
              <TaskContext row={row} day={day} now={now} base={base} />
            </li>
          ))}
        </ul>
      )}
      {steps.some(({ row }) => unsaved.has(row.id)) ? <p role="alert" className={styles.meta}>{t.plan.temporary}</p> : null}
      {steps.length === 0 ? null : (
        <ul className={styles.items} aria-label={`${w.steps}, ${longDay(day)}`}>
          {steps.map(({ row, step }) => (
            <li key={`${row.id}:${step.id}`} className={styles.item}>
              <label className={styles.stepLabel} data-done={step.done || undefined}>
                <input type="checkbox" checked={step.done} aria-label={w.toggleStep.replace("{text}", step.text)}
                  onChange={(event) => toggle(row.id, step.id, event.target.checked)} />
                <span>{step.text}</span>
              </label>
              <TaskContext row={row} day={day} now={now} base={base} stepId={step.id} />
            </li>
          ))}
        </ul>
      )}
      </div>
    </li>
  );
}

/** Shortcuts describe the filtered agenda, including plan steps beyond the current week or month. */
function NearDays({ entries, go }: { entries: DayItems[]; go: (day: string, tapped: boolean) => void }) {
  const id = useId();
  return <div className={styles.near} role="group" aria-label="Brzi odabir dana">
    {entries.map(({ day, deadlines, steps }, i) => {
      const label = i === 0 ? w.today : "Sutra";
      const count = deadlines.length + steps.length;
      return <button key={day} type="button" className={styles.navBtn} aria-label={label} aria-describedby={id + day}
        onClick={event => go(day, event.detail > 0)}>
        {label}<span aria-hidden="true">{count > 99 ? "99+" : count}</span>
        <span hidden id={id + day}>{longDay(day)} {count ? `${w.deadlines}: ${deadlines.length}. ${w.steps}: ${steps.length}.` : w.empty}</span>
      </button>;
    })}
  </div>;
}

/**
 * FUN-MOJ-TJEDAN: the week by day, Monday to Sunday: the deadlines due on each day and the steps of Moj plan the
 * student set for it. The plan never moves a deadline; finished steps say nothing of the submission.
 */
export function WeekDesk({ rows: allRows, now, base }: { rows: readonly TaskRow[]; now: number; base: Base }) {
  const todayDay = zagrebDayOf(now) ?? "1970-01-01";
  const [start, setStart] = useReturnState("week:start", () => weekStart(todayDay));
  // POST-WEB-ZADANI-PRIKAZI-POPISI-LOGIKA: the month view and the hidden-done switch start from the person's default views.
  const views = useViewDefaults(null);
  const [monthly, setMonthly] = useDefaultedState("week:monthly", views.calendar.effective === "mjesec");
  const [selected, select] = useReturnState("week:selected", todayDay);
  useReturnScroll();
  const thisWeek = weekStart(todayDay);
  const days = useMemo(() => weekDays(start), [start]);
  const { plans: allPlans, unsaved, toggle } = usePlans(allRows);
  // DIZ-POPISI-KONTROLE: hiding what is done leaves out submitted works and finished steps, in both views.
  const [completed, setCompleted] = useDefaultedState("week:completed", views.showCompleted.value);
  const { rows, plans } = useMemo(() => withoutDone(allRows, allPlans, completed), [allRows, allPlans, completed]);
  // Bucket the visible week and both shortcuts together so every deadline is converted only once.
  const { items, near } = useMemo(() => {
    const visible = monthly ? [] : days;
    const quick = [todayDay, addDays(todayDay, 1)];
    const buckets = itemsByDay([...visible, ...quick], rows, plans);
    // Tomorrow may appear before today in the buckets when viewing the next week on Sunday.
    const near = buckets.filter(item => quick.includes(item.day)).sort((a, b) => a.day.localeCompare(b.day));
    return { items: buckets.slice(0, visible.length), near };
  }, [monthly, days, todayDay, rows, plans]);
  const week = useRef<HTMLOListElement>(null);
  const [jumpTo, setJumpTo] = useState<string | null>(null);
  const showDay = (day: string) => {
    setStart(weekStart(day));
    select(day);
    setJumpTo(day);
  };
  useLayoutEffect(() => {
    if (!jumpTo) return;
    const target = week.current?.querySelector<HTMLHeadingElement>(`#mt-${jumpTo}`);
    target?.focus({ preventScroll: true });
    target?.parentElement?.scrollIntoView?.({ block: "nearest" });
    setJumpTo(null);
  }, [jumpTo]);
  const nextDay = useMemo(() => {
    if (monthly || items.some(item => item.deadlines.length || item.steps.length)) return null;
    return adjacentActivity(addDays(start, 6), rows, plans).next;
  }, [monthly, items, start, rows, plans]);
  const title = w.weekOf.replace("{title}", weekTitle(start));
  return (
    <section className={styles.desk} aria-label={w.heading}>
      <ListControls label={w.listControls} className={styles.controls}
        completed={{ label: w.showCompleted, checked: completed, onChange: setCompleted }}>
        <SegmentedControl slide label="Prikaz rokova" value={monthly ? "month" : "week"}
          options={[{ value: "week", label: "Tjedan" }, { value: "month", label: "Kalendar" }]}
          onChange={(mode) => {
            if (mode === "month") select(weekStart(selected) === start ? selected : start);
            else setStart(weekStart(selected));
            setMonthly(mode === "month");
          }} />
      </ListControls>
      {monthly ? (
        <Month near={near} rows={rows} plans={plans} selected={selected} select={select} today={todayDay}
          now={now} base={base} toggle={toggle} unsaved={unsaved} />
      ) : <>
      <div className={styles.bar}>
        <h2 className={styles.weekTitle} aria-live="polite">{title}</h2>
        <NearDays entries={near} go={showDay} />
        <div className={styles.nav} role="group" aria-label={w.nav}>
          <button type="button" className={styles.navBtn} aria-label={w.previous} onClick={() => setStart(addDays(start, -7))}>{w.previousShort}</button>
          <button type="button" className={styles.navBtn} disabled={start === thisWeek} onClick={() => setStart(thisWeek)}>{w.thisWeek}</button>
          <button type="button" className={styles.navBtn} aria-label={w.next} onClick={() => setStart(addDays(start, 7))}>{w.nextShort}</button>
        </div>
      </div>
      {nextDay && (
        <button type="button" className={`${styles.navBtn} ${styles.jump}`} onClick={() => showDay(nextDay)}>Preskoči na {longDay(nextDay)}</button>
      )}
      <ol ref={week} className={styles.days} aria-label={w.daysLabel}>
        {items.map((entry) => <DayCard key={entry.day} items={entry} today={entry.day === todayDay} now={now} base={base} toggle={toggle} unsaved={unsaved} />)}
      </ol>
      </>}
    </section>
  );
}

const arrowStep = new Map([["ArrowLeft", -1], ["ArrowRight", 1], ["ArrowUp", -7], ["ArrowDown", 7]]);

function Month({ near, rows, plans, selected, select, today, now, base, toggle, unsaved }: {
  near: DayItems[]; rows: readonly TaskRow[]; plans: ReadonlyMap<string, readonly Step[]>; selected: string;
  select: (day: string) => void; today: string; now: number; base: Base;
  toggle: (taskId: string, stepId: string, done: boolean) => void; unsaved: ReadonlySet<string>;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  // Navigation keys may preview another month without changing the saved selection.
  const [cursor, setCursor] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const agenda = useRef<HTMLOListElement>(null);
  const cursorDay = cursor ?? selected;
  useLayoutEffect(() => {
    if (cursor) grid.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
  }, [cursor]);
  const first = cursorDay.slice(0, 7) + "-01";
  const next = addDays(first, 31).slice(0, 7) + "-01";
  // Hover should not convert every task to a Zagreb date again.
  const entries = useMemo(() => {
    const days = Array.from({ length: Number(addDays(next, -1).slice(-2)) }, (_, i) => addDays(first, i));
    return itemsByDay(days, rows, plans);
  }, [first, next, rows, plans]);
  const active = entries.find(item => item.day === preview) ?? entries.find(item => item.day === cursorDay);
  const previousMonth = addDays(first, -1).slice(0, 7) + "-01";
  const choose = (day: string, reveal = false, shortcut = false) => {
    setPreview(null);
    setCursor(null);
    select(day);
    // Keep the selected date and the first task together. Do not scroll during
    // previews, keyboard navigation, swipes or history restoration.
    if (shortcut || (reveal && window.innerWidth <= 640)) {
      requestAnimationFrame(() => {
        const list = agenda.current;
        if (!list?.querySelector(`#mt-${day}`)) return;
        if (shortcut && !reveal) list.querySelector<HTMLElement>(`#mt-${day}`)?.focus({ preventScroll: true });
        const row = list.querySelector("li li") ?? list;
        const height = window.visualViewport?.height ?? window.innerHeight;
        if (row.getBoundingClientRect().bottom > height - 12) {
          list.scrollIntoView?.({ block: "start", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }
      });
    }
  };
  // Hover and keyboard previews must not change the destinations under a person's pointer.
  const { previous, next: upcoming } = useMemo(() => adjacentActivity(selected, rows, plans), [selected, rows, plans]);
  const jump = (day: string | null, label: string) => (
    <button type="button" className={styles.navBtn} aria-disabled={!day}
      aria-label={day ? `${label} · ${longDay(day)}` : label}
      onClick={event => { if (day) choose(day, event.detail > 0); }}>
      {label}{day && <span>{shortDay(day)}</span>}
    </button>
  );
  const offset = weekDays(weekStart(first)).indexOf(first);
  const label = new Intl.DateTimeFormat("hr", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(first));
  return (
    <>
      <div className={styles.bar}>
        <h2 className={styles.weekTitle} aria-live="polite">{label}</h2>
        <div className={`${styles.nav} ${styles.monthNav}`}>
          <button type="button" className={styles.navBtn} aria-label="Prethodni mjesec" onClick={() => choose(previousMonth)}>←</button>
          <NearDays entries={near} go={(day, tapped) => choose(day, tapped, true)} />
          <button type="button" className={styles.navBtn} aria-label="Sljedeći mjesec" onClick={() => choose(next)}>→</button>
        </div>
      </div>
      <div ref={grid} className={monthStyle.month} data-appearance-card="" onPointerLeave={() => setPreview(null)}
        onPointerDown={event => {
          swiped.current = false;
          // Leave screen-edge navigation, mouse clicks and multi-touch zoom alone.
          touch.current = event.pointerType === "touch" && event.isPrimary && event.clientX > 24 && event.clientX < window.innerWidth - 24
            ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
        }}
        onPointerCancel={() => { touch.current = null; }}
        onPointerUp={event => {
          const start = touch.current;
          touch.current = null;
          if (!start || start.id !== event.pointerId) return;
          const dx = event.clientX - start.x;
          if (Math.abs(dx) < 52 || Math.abs(dx) < 1.6 * Math.abs(event.clientY - start.y)) return;
          swiped.current = true;
          choose(dx < 0 ? next : previousMonth);
        }}
        onClickCapture={event => {
          // A compatibility click following a swipe must not select the cell under the finger.
          if (swiped.current && event.detail > 0) {
            event.preventDefault();
            event.stopPropagation();
          }
          swiped.current = false;
        }}>
        {["Pon", "Uto", "Sri", "Čet", "Pet", "Sub", "Ned"].map(d => <span key={d}>{d}</span>)}
        {entries.slice(0, offset).map(({ day }) => <span key={"pad" + day} />)}
        {entries.map(({ day, deadlines, steps }) => {
          const summary = deadlines[0]?.row.title ?? steps[0]?.step.text;
          const count = deadlines.length + steps.length;
          return (
            <button key={day} type="button" aria-pressed={day === selected} aria-current={day === today ? "date" : undefined}
              aria-label={`${weekdayName(day)}, ${longDay(day)} ${w.deadlines}: ${deadlines.length}. ${w.steps}: ${steps.length}.`}
              aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home End PageUp PageDown Escape"
              aria-controls="month-agenda" tabIndex={day === cursorDay ? 0 : -1}
              onPointerEnter={event => { if (event.pointerType === "mouse" && window.innerWidth > 640) setPreview(day); }}
              onFocus={() => setCursor(day)}
              onBlur={event => {
                if (!grid.current?.contains(event.relatedTarget)) {
                  setCursor(current => current === day ? null : current);
                }
              }}
              onKeyDown={event => {
                if (event.altKey || event.metaKey || event.ctrlKey || (event.shiftKey && !arrowStep.has(event.key))) return;
                let target: string;
                switch (event.key) {
                  case "Escape": target = selected; break;
                  case "Home": target = weekStart(day); break;
                  case "End": target = addDays(weekStart(day), 6); break;
                  case "PageUp": target = adjacentMonth(day, -1); break;
                  case "PageDown": target = adjacentMonth(day, 1); break;
                  default: {
                    const step = arrowStep.get(event.key);
                    if (step === undefined) return;
                    target = addDays(day, step);
                  }
                }
                event.preventDefault();
                setPreview(null);
                setCursor(target);
              }}
              onClick={event => choose(day, event.detail > 0)}>
              <span className={monthStyle.date}>
                {Number(day.slice(-2))}
                {count > 0 && <span aria-hidden="true" className={monthStyle.marks}>
                  {count > 99 ? "99+" : count}
                </span>}
              </span>
              {summary && <small>{summary}</small>}
            </button>
          );
        })}
      </div>
      {(previous || upcoming) && (
        <div className={styles.activity} role="group" aria-label="Dani s obvezama" aria-controls="month-agenda">
          {jump(previous, "Prethodne obveze")}
          {jump(upcoming, "Sljedeće obveze")}
        </div>
      )}
      <ol ref={agenda} id="month-agenda" className={`${styles.days} ${styles.agenda}`} aria-live="polite">
        {active && <DayCard key={active.day} items={active} today={active.day === today} now={now} base={base} toggle={toggle} unsaved={unsaved} />}
      </ol>
    </>
  );
}

/** Read submission times only if a return must be compared with a recorded submission. */
export async function revisionWeekRows(read: Extract<WorksRead, { kind: "ready" }>, rows: TaskRow[]) {
  if (!read.states || !rows.length) return rows;
  const returns = await readReturns();
  if (!returns?.size) return rows;
  if (!rows.some(row => row.kind === "predano" && returns.has(row.id.toLowerCase()))) return withRevisions(rows, returns);
  const submitted = await readSubmitted(createApi() as unknown as CoursesCall, read.states);
  return withRevisions(flatRows(read.courses, read.states, { submitted, extensions: new Map() }), returns);
}

/** Student: "Moj tjedan". Show the regular schedule even if the optional revision read fails. */
export function WeekPage() {
  const { base } = useHost();
  // Refreshed while the page stays open, so a passed deadline, "Danas" and "Ovaj tjedan" follow the clock.
  const now = useHomeClock();
  const [read, setRead] = useState<WorksRead | null>(null);
  const [rows, setRows] = useState<TaskRow[]>([]);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void readMyWorks(withMentoredAssignments(createApi()) as unknown as Parameters<typeof readMyWorks>[0]).then((result) => {
      if (!live) return;
      setRead(result);
      if (result.kind !== "ready") return;
      const initial = flatRows(result.courses, result.states);
      setRows(initial);
      void revisionWeekRows(result, initial).then(updated => { if (live) setRows(updated); }).catch(() => undefined);
    });
    return () => { live = false; };
  }, [attempt]);

  let body;
  if (read === null || now === null) body = <TasksSkeleton label={t.loading} />;
  else if (read.kind === "signedOut") {
    body = (
      <div className={styles.state}>
        <p role="status">{t.signedOut}</p>
        <p><a className="btn" href={signInHref(appHref(base, "/student/moj-tjedan"))}>{t.signIn}</a></p>
      </div>
    );
  } else if (read.kind === "denied") body = <StudentDenied base={base} />;
  else if (read.kind === "unavailable") body = <LoadAlert title={t.errorHeading} body={t.errorBody} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />;
  else body = <WeekDesk rows={rows} now={now} base={base} />;
  return (
    <div className={styles.wrap}>
      <div className={styles.hero}>
        <h1>{w.heading}</h1>
        <p className={styles.lead}>{w.lead}</p>
      </div>
      {body}
    </div>
  );
}
