"use client";

import { Consultations } from "../overview/Consultations";
import { Checkbox } from "@ductura/ui";
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import { createApi, signInHref } from "../../../../../../src/client/api.ts";
import { withMentoredAssignments } from "../../../../../../src/components/student/mentored-assignments.ts";
import { useHost } from "../../context";
import type { Base } from "../../../bases";
import { useDefaultedState } from "../../settings/views/use-default-state";
import { useViewDefaults } from "../../settings/views/use-view-defaults";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { readSubmitted } from "../courses/read";
import { ICONS, LookPage } from "../look/Look";
import look from "../look/look.module.css";
import { StudentDenied } from "../read/denied";
import { readMyWorks, type WorksRead } from "../read/works.ts";
import { useHomeClock } from "./clock";
import { courseSlots } from "./desk";
import { daysTo } from "./groups";
import { flatRows, withRevisions, type TaskRow } from "./model";
import { readReturns } from "./next-read";
import { readWorksProgress, type WorksProgress } from "../read/progress";
import { setDone, type Step } from "./plan";
import { changePlan, planSnapshot, refreshPlan, subscribePlan, type PlanSnapshot } from "./plan-store";
import { addDays, adjacentActivity, weekDays, weekStart, zagrebDayOf } from "./week";
import { LeftoverStrip, leftSteps } from "./WeekLeftover";
import { ProposalStrip, useProposal } from "./WeekProposal";
import { DayCard, NearDays, type WeekDesk as Desk } from "./WeekDay";
import { deadlinesAfter, itemsByDay, withoutDone } from "./week-items";
import { useMonth } from "./WeekMonth";
import { useMoves } from "./WeekMove";
import { useWeekWords, WeekWordsContext } from "./week-words";
import { WeekPrint } from "./WeekPrint";
import styles from "./WeekPage.module.css";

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
  const settled = useMemo(() => new Set([...snaps].filter(([, snap]) => snap.status === "ready").map(([id]) => id)), [snaps]);
  return { plans, unsaved, settled, toggle };
}

/** The nearest deadlines after the shown week, so an almost empty week still says what is coming. */
function After({ day, rows, desk, go }: { day: string; rows: readonly TaskRow[]; desk: Desk; go: (day: string) => void }) {
  const t = useContext(WeekWordsContext);
  const w = t.week;
  const list = useMemo(() => deadlinesAfter(day < desk.today ? desk.today : day, rows, 3), [day, desk.today, rows]);
  if (list.length === 0) return null;
  return (
    <section className={`${look.items} ${styles.after}`} aria-label={w.after}>
      <h3>{w.after}</h3>
      <ul>
        {list.map(({ row, day: due }) => {
          const days = daysTo(row.dueAt, desk.now);
          return (
            <li key={row.id}>
              <button type="button" className={look.row} aria-label={w.afterDay.replace("{title}", row.title).replace("{day}", t.longDay(due))} onClick={() => go(due)}>
                <span className={look.day}><b>{t.dayNumber(due)}</b><small>{t.weekdayShort(row.dueAt)}</small></span>
                <span><strong>{row.title}</strong><span className={look.course} data-slot={desk.slots.get(row.course)}>{row.course}</span></span>
                <span className={look.end}>{days === null ? null : t.inDays(days)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const STEPPER = { previous: ICONS.back, next: ICONS.arrow };
/** The arrows beside the title, with the way back to the present between them. */
function Stepper({ label, previous, next, now, here }: { label: string; previous: [string, () => void]; next: [string, () => void]; now: [string, () => void]; here: boolean }) {
  const arrow = (kind: "previous" | "next", [name, go]: [string, () => void]) => (
    <button type="button" className={look.btn} aria-label={name} title={name} onClick={go}>{STEPPER[kind]}</button>
  );
  return (
    <span className={styles.nav} role="group" aria-label={label}>
      {arrow("previous", previous)}
      <button type="button" className={look.btn} disabled={here} onClick={now[1]}>{now[0]}</button>
      {arrow("next", next)}
    </span>
  );
}

/**
 * FUN-MOJ-TJEDAN: the week by day, Monday to Sunday: the deadlines due on each day and the steps of Moj plan the
 * student set for it. The plan never moves a deadline; finished steps say nothing of the submission.
 */
export function WeekDesk({ rows: allRows, now, base }: { rows: readonly TaskRow[]; now: number; base: Base }) {
  const t = useContext(WeekWordsContext);
  const w = t.week;
  const todayDay = zagrebDayOf(now) ?? "1970-01-01";
  const [start, setStart] = useReturnState("week:start", () => weekStart(todayDay));
  // POST-WEB-ZADANI-PRIKAZI-POPISI-LOGIKA: the month view and the hidden-done switch start from the person's default views.
  const views = useViewDefaults(null);
  const [monthly, setMonthly] = useDefaultedState("week:monthly", views.calendar.effective === "mjesec");
  const [selected, select] = useReturnState("week:selected", todayDay);
  useReturnScroll();
  const thisWeek = weekStart(todayDay);
  const days = useMemo(() => weekDays(start), [start]);
  const { plans: allPlans, unsaved, settled, toggle } = usePlans(allRows);
  const left = useMemo(() => leftSteps(allRows, allPlans, todayDay), [allRows, allPlans, todayDay]);
  const proposal = useProposal(allRows, allPlans, settled, todayDay);
  // DIZ-POPISI-KONTROLE: hiding what is done leaves out submitted works and finished steps, in both views.
  const [completed, setCompleted] = useDefaultedState("week:completed", views.showCompleted.value);
  const { rows, plans } = useMemo(() => withoutDone(allRows, allPlans, completed), [allRows, allPlans, completed]);
  const slots = useMemo(() => courseSlots(allRows.map((row) => row.course)), [allRows]);
  const moves = useMoves(todayDay);
  const desk: Desk = { moves, rows: allRows, plans: allPlans, unsaved, slots, today: todayDay, now, base, toggle, proposed: proposal.byDay };
  // Bucket the visible week and both shortcuts together so every deadline is converted only once.
  const { items, near } = useMemo(() => {
    const visible = monthly ? [] : days;
    const quick = [todayDay, addDays(todayDay, 1)];
    const buckets = itemsByDay([...visible, ...quick], rows, plans);
    // Tomorrow may appear before today in the buckets when viewing the next week on Sunday.
    const near = buckets.filter(item => quick.includes(item.day)).sort((a, b) => a.day.localeCompare(b.day));
    return { items: buckets.slice(0, visible.length), near };
  }, [monthly, days, todayDay, rows, plans]);
  const month = useMonth({ rows, plans, selected, select, desk, shown: monthly });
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
  const show = (toMonth: boolean) => {
    if (toMonth === monthly) return;
    if (toMonth) select(weekStart(selected) === start ? selected : start);
    else { setStart(weekStart(selected)); month.reset(); }
    setMonthly(toMonth);
  };
  return (
    <LookPage plain title={w.heading} sub={<span aria-live="polite">{monthly ? month.title : w.weekOf.replace("{title}", t.weekTitle(start))}</span>}
      actions={monthly
        ? <Stepper label={w.monthNav} previous={[w.previousMonth, month.previous]} next={[w.nextMonth, month.next]} now={[w.thisMonth, () => month.go(todayDay, false)]} here={month.current} />
        : <Stepper label={w.nav} previous={[w.previous, () => setStart(addDays(start, -7))]} next={[w.next, () => setStart(addDays(start, 7))]} now={[w.thisWeek, () => setStart(thisWeek)]} here={start === thisWeek} />}>
      <div className={styles.bar}>
        <div className={look.tabs} role="group" aria-label={w.view}>
          <button type="button" aria-pressed={!monthly} onClick={() => show(false)}>{w.viewWeek}</button>
          <button type="button" aria-pressed={monthly} onClick={() => show(true)}>{w.viewMonth}</button>
        </div>
        <div className={styles.tools}>
          <NearDays entries={near} go={(day, tapped) => { if (monthly) month.go(day, tapped); else showDay(day); }} />
          {monthly ? null : <WeekPrint title={w.weekOf.replace("{title}", t.weekTitle(start))} days={items} now={now} />}
          <Checkbox label={w.showCompleted} checked={completed} onChange={(event) => setCompleted(event.currentTarget.checked)} />
        </div>
      </div>
      <p role="status" className={look.sr}>{moves.said}</p>
      <LeftoverStrip left={left} today={todayDay} toggle={toggle} />
      <ProposalStrip proposal={proposal} slots={slots} />
      {monthly ? month.body : (
        <div className={styles.week}>
          <ol ref={week} className={styles.days} aria-label={w.daysLabel}>
            {items.map((entry) => <DayCard key={entry.day} items={entry} desk={desk} />)}
          </ol>
          {nextDay && (
            <p className={styles.jump}><button type="button" className={look.btn} onClick={() => showDay(nextDay)}>{w.skipTo.replace("{day}", t.longDay(nextDay))}{ICONS.arrow}</button></p>
          )}
          <After day={addDays(start, 6)} rows={rows} desk={desk} go={showDay} />
        </div>
      )}
      <Consultations base={base}/>
      <p className={styles.jump}><a className={look.btn} href={appHref(base, "/student/nastavi-pisati")}>{t.continueWriting}{ICONS.arrow}</a></p>
    </LookPage>
  );
}

/** Read submission times only if a return must be compared with a recorded submission. */
export async function revisionWeekRows(read: Extract<WorksRead, { kind: "ready" }>, rows: TaskRow[]) {
  if (!read.states || !rows.length) return rows;
  const returns = await readReturns();
  if (!returns?.size) return rows;
  if (!rows.some(row => row.kind === "predano" && returns.has(row.id.toLowerCase()))) return withRevisions(rows, returns);
  const submitted = await readSubmitted(createApi(), read.states);
  return withRevisions(flatRows(read.courses, read.states, { submitted, extensions: new Map() }), returns);
}

/** Student: "Moj tjedan". Show the regular schedule even if the optional revision read fails. */
export function WeekPage() {
  const { base } = useHost();
  // Refreshed while the page stays open, so a passed deadline, "Danas" and "Ovaj tjedan" follow the clock.
  const now = useHomeClock();
  const [read, setRead] = useState<WorksRead | null>(null);
  const [rows, setRows] = useState<TaskRow[]>([]);
  const [progress, setProgress] = useState<WorksProgress | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void readWorksProgress().then((result) => { if (live) setProgress(result); });
    void readMyWorks(withMentoredAssignments(createApi())).then((result) => {
      if (!live) return;
      setRead(result);
      if (result.kind !== "ready") return;
      const initial = flatRows(result.courses, result.states);
      setRows(initial);
      void revisionWeekRows(result, initial).then(updated => { if (live) setRows(updated); }).catch(() => undefined);
    });
    return () => { live = false; };
  }, [attempt]);

  // The counts of words come on their own read; without them the week is the same, only without a proposal that counts them.
  const counted = useMemo(() => rows.map((row) => {
    const words = row.kind === "rad" ? progress?.get(row.id)?.words : undefined;
    return words === undefined ? row : { ...row, words };
  }), [rows, progress]);

  const t = useWeekWords();
  if (t === null) return null;

  let body: ReactNode;
  if (read === null || now === null) body = <ListSkeleton label={t.loading} />;
  else if (read.kind === "signedOut") {
    body = (
      <>
        <p role="status">{t.signedOut}</p>
        <p className={styles.signIn}><a className={`${look.btn} ${look.main}`} href={signInHref(appHref(base, "/student/moj-tjedan"))}>{t.signIn}</a></p>
      </>
    );
  } else if (read.kind === "denied") return <StudentDenied base={base} />;
  else if (read.kind === "unavailable") body = <LoadAlert title={t.errorHeading} body={t.errorBody} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />;
  else return <WeekWordsContext.Provider value={t}><WeekDesk rows={counted} now={now} base={base} /></WeekWordsContext.Provider>;
  return <LookPage plain title={t.week.heading}><div className={look.state}>{body}</div></LookPage>;
}
