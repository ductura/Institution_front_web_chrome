"use client";

import { Select, TextField, hrCount } from "@ductura/ui";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";

import { messagesHr } from "../../../../../../locales/hr.ts";
import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import { useReturnState } from "../../shared/return-state";
import { ICONS } from "../look/Look";
import look from "../look/look.module.css";
import { useDetails, wordsLine } from "./details";
import { rowClock, shortDate, shortDateTime } from "./format";
import { goalOn, type ProposedDay } from "./WeekProposal";
import { homeText as t } from "./messages.hr";
import { rowRoute, type TaskRow } from "./model";
import { MAX_STEP_LENGTH, type Step } from "./plan";
import { longDay, shortDay, weekdayName } from "./week";
import { StepMove, type Moves } from "./WeekMove";
import { dayFraction, type DayItems } from "./week-items";
import styles from "./WeekPage.module.css";
import { addWritingSession, opensSession, sessionTargets } from "./writing-session";

const w = t.week;
const instructionsLabel = messagesHr.workspace.tabInstructions;

/** What every day of the page shares. */
export type WeekDesk = {
  readonly rows: readonly TaskRow[];
  readonly plans: ReadonlyMap<string, readonly Step[]>;
  readonly unsaved: ReadonlySet<string>;
  readonly slots: ReadonlyMap<string, number>;
  readonly today: string;
  readonly now: number;
  readonly base: Base;
  /** The days proposed for writing, not in the plan yet. */
  readonly proposed?: ReadonlyMap<string, ProposedDay>;
  readonly toggle: (taskId: string, stepId: string, done: boolean) => void;
  readonly moves: Moves;
};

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
  const words = wordsLine(details.min, details.max);
  return <>
    <p ref={text}>{details.instructions ?? t.detailsNone}</p>
    {words === null ? null : <p>{words}</p>}
  </>;
}

/** A deadline as a small sheet with the ribbon of its course, or, under a step, one line with the task the step belongs to. */
function TaskContext({ row, desk, day, stepId }: { row: TaskRow; desk: WeekDesk; day: string; stepId?: string }) {
  const id = useId();
  const key = JSON.stringify([day, row.id, stepId]);
  const [open, setOpen] = useReturnState("week:instructions:" + key, false);
  // A restored disclosure should never move the calendar during focus or pointer preview.
  const [reveal, setReveal] = useState(false);
  const clock = rowClock(row.dueAt, desk.now);
  const passed = clock?.day === "Prošao" && row.kind !== "predano" && !row.unknown;
  const dueText = row.revision ? t.revisionDue : row.extended ? t.extendedDue : t.due;
  const step = stepId !== undefined;
  const state = row.kind === "predano" ? w.submitted : row.unknown ? w.stateUnknown : passed ? w.passed : null;
  return (
    <div className={step ? styles.of : styles.entry} data-return-row={key} data-slot={desk.slots.get(row.course)}>
      <div className={step ? undefined : styles.sheet}>
        <a className={step ? styles.task : styles.title} title={step ? row.title : undefined} aria-describedby={`${id}-course ${id}-when`} href={appHref(desk.base, rowRoute(row))}>{row.title}</a>
        {row.revision ? <span className={styles.mark}>{t.mz.onRevision}</span> : null}
        <span className={step ? look.sr : look.course} id={id + "-course"}>{row.course}</span>
        <span id={id + "-when"} className={styles.when}>
          {clock && <time dateTime={row.dueAt}>{step || row.extended
            ? dueText.replace("{due}", step ? shortDate(row.dueAt) : shortDateTime(row.dueAt))
            : w.deadlineAt.replace("{time}", clock.time)}</time>}
          {state === null ? null : <span data-state={row.kind === "predano" ? "sent" : passed ? "passed" : undefined}>{state}</span>}
        </span>
      </div>
      <div className={styles.under}>
        {row.kind !== "obavijest" && (
          <button type="button" className={look.link} aria-expanded={open} aria-controls={id}
            aria-label={`${instructionsLabel}: ${row.title}`} onClick={() => { setReveal(!open); setOpen(value => !value); }}>{instructionsLabel}</button>
        )}
        {row.revision && row.submitted && (
          <span data-return-row={"receipt:" + key}><a className={look.link} href={appHref(desk.base, rowRoute({ id: row.id, kind: "predano" }))} aria-label={`${t.previousReceipt}: ${row.title}`}>
            {t.previousReceipt}
          </a></span>
        )}
      </div>
      <div id={id} className={styles.instructions} aria-live="polite" hidden={!open}>
        {open && row.kind !== "obavijest" && <Instructions row={row} reveal={reveal} />}
      </div>
    </div>
  );
}

/** STE-TJE-1: one more step of a task's plan with this day set, written in the day itself. */
function SessionForm({ day, desk, onClose }: { day: string; desk: WeekDesk; onClose: () => void }) {
  const s = w.session;
  const targets = sessionTargets(desk.rows, desk.plans, day);
  const [task, setTask] = useState(() => targets.find((target) => !target.full)?.row.id ?? "");
  const [text, setText] = useState<string>(s.defaultText);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { form.current?.querySelector<HTMLElement>("select, button")?.focus(); }, []);
  const chosen = targets.find((target) => target.row.id === task);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (chosen === undefined || chosen.full || text.trim() === "") return;
    void addWritingSession(task, day, text);
    onClose();
  };
  return (
    <form ref={form} className={styles.form} aria-label={s.forDay.replace("{day}", longDay(day))} onSubmit={submit}
      onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onClose(); } }}>
      {targets.length === 0 ? <p>{s.none}</p> : (
        <>
          <Select label={s.task} value={task} error={chosen?.full ? s.full : undefined} onChange={(event) => setTask(event.currentTarget.value)}
            options={targets.map(({ row }) => ({ value: row.id, label: row.title }))} />
          <TextField label={s.text} value={text} maxLength={MAX_STEP_LENGTH} autoComplete="off" onChange={(event) => setText(event.currentTarget.value)} />
        </>
      )}
      <div className={styles.formEnd}>
        {targets.length === 0 ? null : <button type="submit" className={`${look.btn} ${look.main}`} disabled={chosen === undefined || chosen.full || text.trim() === ""}>{s.add}</button>}
        <button type="button" className={look.btn} onClick={onClose}>{targets.length === 0 ? s.close : s.cancel}</button>
      </div>
      {targets.length === 0 ? null : <p className={styles.quiet}>{s.note}</p>}
    </form>
  );
}

export function DayCard({ items, desk }: { items: DayItems; desk: WeekDesk }) {
  const { day, deadlines, steps } = items;
  const today = day === desk.today;
  const headingId = `mt-${day}`;
  const proposed = desk.proposed?.get(day);
  const empty = deadlines.length === 0 && steps.length === 0 && proposed === undefined;
  const [adding, setAdding] = useState(false);
  const add = useRef<HTMLButtonElement>(null);
  const close = () => { setAdding(false); requestAnimationFrame(() => add.current?.focus()); };
  return (
    <li className={styles.day} data-empty={(empty && !adding) || undefined} data-when={today ? "today" : day < desk.today ? "past" : undefined} aria-labelledby={headingId} data-day={day} {...(today ? { "aria-current": "date" as const } : {})}>
      <h2 id={headingId} tabIndex={-1} className={styles.head}>
        <span className={styles.name}>{weekdayName(day)}</span>{" "}
        <b>{Number(day.slice(8))}.</b><span className={look.sr}>{shortDay(day).slice(shortDay(day).indexOf(" "))}</span>
        {today ? <> <span className={styles.today}>{w.today}</span></> : null}
      </h2>
      {/* The line the days stand on: gold up to this moment, as on the semester of Moji zadaci. */}
      <span className={styles.line} aria-hidden="true">{today ? <i style={{ width: `${dayFraction(desk.now) * 100}%` }} /> : null}</span>
      <div className={styles.content}>
        {empty && <p className={styles.none}>
          <span className={styles.fullEmpty}>{w.empty}</span>
          <span className={styles.shortEmpty}>{w.emptyShort}</span>
        </p>}
        {deadlines.length === 0 ? null : (
          <ul aria-label={`${w.deadlines}, ${longDay(day)}`}>
            {deadlines.map(({ row }) => <li key={row.id}><TaskContext row={row} day={day} desk={desk} /></li>)}
          </ul>
        )}
        {steps.some(({ row }) => desk.unsaved.has(row.id)) ? <p role="alert" className={styles.quiet}>{t.plan.temporary}</p> : null}
        {steps.length === 0 ? null : (
          <ul aria-label={`${w.steps}, ${longDay(day)}`}>
            {steps.map(({ row, step }) => (
              <li key={`${row.id}:${step.id}`}>
                <button type="button" role="checkbox" className={look.step} aria-checked={step.done} aria-label={w.toggleStep.replace("{text}", step.text)}
                  onClick={() => desk.toggle(row.id, step.id, !step.done)}><span>{ICONS.tick}</span>{step.text}</button>
                <TaskContext row={row} day={day} desk={desk} stepId={step.id} />
                <StepMove row={row} step={step} today={desk.today} moves={desk.moves} />
              </li>
            ))}
          </ul>
        )}
        {proposed === undefined ? null : (
          <p className={styles.proposed} data-slot={desk.slots.get(proposed.row.course)}><small>{w.propose.onDay}</small>{goalOn(proposed.words)}<span>{proposed.row.title}</span></p>
        )}
        {adding ? <SessionForm day={day} desk={desk} onClose={close} /> : null}
      </div>
      {!adding && opensSession(items, desk.today) ? (
        <button ref={add} type="button" className={styles.add} aria-label={w.session.addFor.replace("{day}", longDay(day))} onClick={() => setAdding(true)}>
          {ICONS.plus}<span>{w.session.short}</span>
        </button>
      ) : null}
    </li>
  );
}

/** Shortcuts describe the filtered agenda, including plan steps beyond the current week or month. */
export function NearDays({ entries, go }: { entries: readonly DayItems[]; go: (day: string, tapped: boolean) => void }) {
  const id = useId();
  return <span className={styles.near} role="group" aria-label={w.near}>
    {entries.map(({ day, deadlines, steps }, i) => {
      const label = i === 0 ? w.today : w.tomorrow;
      const count = deadlines.length + steps.length;
      return <button key={day} type="button" aria-label={label} aria-describedby={id + day}
        onClick={event => go(day, event.detail > 0)}>
        {label} <b aria-hidden="true">{count > 99 ? "99+" : count}</b>
        <span hidden id={id + day}>{longDay(day)} {count ? `${w.deadlines}: ${deadlines.length}. ${w.steps}: ${steps.length}.` : w.empty}</span>
      </button>;
    })}
  </span>;
}

/** "za 14 dana" beside a deadline after the shown week. */
export const inDays = (n: number) => t.mz.endDays.replace("{n}", hrCount(n, t.dayForms));
