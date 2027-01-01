"use client";

import { PersonalPlan } from "./PersonalPlan";
import { retryPlan } from "./plan-store";
import { Reading } from "./Reading";
import { completionColor, hrCount, Button, Dialog, PracticeBadge } from "@ductura/ui";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import { useRegion } from "../../settings/region/use-region";
import { PinButton } from "../../shell/pins/PinButton";
import RequestPanel from "../courses/extension-request/RequestPanel";
import type { PaperReader } from "../read/paper";
import { skicaHref } from "../skica/links";
import { skicaText } from "../skica/messages.hr";
import type { Skica } from "../skica/use-skice";
import { useDetails, wordsLine } from "./details";
import { pastDateTime, protoDateTime, shortDate, shortDateTime, weekdayOf, wholeNumber } from "./format";
import { daysTo } from "./groups";
import { homeText as t } from "./messages.hr";
import { deadlineTag, extensionLine, rowRoute, type TaskRow } from "./model";
import { PlanSection, usePlan } from "./PlanParts";
import { useUnsentSource } from "../../shared/unsent/unsent-source";
import { DraftSheet, TaskSheet } from "./Sheet";
import { Fact, ICONS } from "../look/Look";
import styles from "../look/look.module.css";

const m = t.mz;
/** What the one main button of the task does; an unknown state promises neither a start nor a continuation. */
export function actionOf(row: Pick<TaskRow, "kind" | "revision" | "unknown">): string {
  if (row.unknown) return m.actions.unknown;
  if (row.kind === "obavijest") return m.actions.notice;
  if (row.kind === "predano") return m.actions.sent;
  if (row.kind === "zadatak") return m.actions.start;
  return row.revision ? t.revise : m.actions.write;
}

const actionName = (action: string, title: string) => m.actionFor.replace("{action}", action).replace("{title}", title);

function When({ row, now }: { row: TaskRow; now: number }) {
  if (row.kind === "predano") {
    return <p className={styles.when} data-appearance-element="task-deadline"><b>{m.stamp}</b>{row.submitted ? <>{shortDateTime(row.submitted.submittedAt)}{row.submitted.afterDeadline ? <span> {m.afterDeadline}</span> : null}</> : null}</p>;
  }
  const days = daysTo(row.dueAt, now);
  if (days === null) return <p className={styles.when} data-appearance-element="task-deadline"><b>{m.noDue}</b>{row.revision ? t.revisionState.toLowerCase() : null}</p>;
  const left = Date.parse(row.dueAt) - now;
  const minutes = Math.floor(left / 60_000);
  const lead = left < 0 ? m.passed : left < 86_400_000
    ? t.timeLeftHours.replace("{h}", String(Math.floor(minutes / 60))).replace("{m}", String(minutes % 60))
    : m.left.replace("{n}", hrCount(days, t.dayForms));
  const label = row.revision ? m.due.revision : row.extended ? m.due.extended : null;
  return <p className={styles.when} data-appearance-element="task-deadline"><b>{lead}</b>{label ? <span>{label}, </span> : null}{weekdayOf(row.dueAt)?.full}, {shortDateTime(row.dueAt)}</p>;
}

function Words({ row, now, min, max }: { row: TaskRow; now: number; min: number | null; max: number | null }) {
  const bar = useRef<HTMLElement>(null);
  const goal = min ?? max;
  const share = row.words === undefined || goal === null ? 0 : Math.min(100, (row.words / goal) * 100);
  useEffect(() => { bar.current?.style.setProperty("width", `${share}%`); }, [share]);
  const last = row.revision ? m.returned.replace("{when}", pastDateTime(row.revision.createdAt, now))
    : row.editedAt === undefined ? null : m.lastWriting.replace("{when}", pastDateTime(row.editedAt, now));
  if (row.unknown) return <p>{t.stateUnknown}</p>;
  if (row.kind === "predano") return <><p><b>{m.received}</b></p><small>{m.receipt}</small></>;
  if (row.kind === "obavijest") return <><p><b>{m.noticeTitle}</b></p><small>{m.noticeNote}</small></>;
  if (row.kind === "zadatak") return <p><b>{m.notStarted}</b></p>;
  if (row.words === undefined) return <p>{last ?? t.continueMeta}</p>;
  const [before, after] = (goal === null ? m.wordsOnly : min === null ? m.wordsMax : m.wordsMin).replace("{goal}", wholeNumber(goal ?? 0)).split("{n}");
  return (
    <>
      <p>{before}<b>{wholeNumber(row.words)}</b>{after}</p>
      {goal === null ? null : <div className={styles.bar} aria-hidden="true"><i ref={bar} /></div>}
      {last === null ? null : <small>{last}</small>}
    </>
  );
}

/** The student's own steps: ticked in place; adding, removing, days and the suggested plan open under "Uredi korake". */
function Steps({ row }: { row: TaskRow }) {
  const plan = usePlan(row.id);
  // The new step stays when the steps are closed; every task's field has the same label.
  useUnsentSource((text) => (text === plan.draft ? { fill: false, about: row.title } : null));
  const fill = completionColor(plan.steps.filter(step => step.done).length, plan.steps.length);
  const [editing, setEditing] = useState(false);
  const retry = plan.temporary ? <button type="button" className={styles.go} onClick={() => void retryPlan(row.id)}>Ponovno spremi korake</button> : null;
  if (editing) {
    return (
      <div className={styles.wide}>
        <PlanSection plan={plan} taskId={row.id} focusKey={1} />
        {retry}
        <button type="button" className={styles.link} onClick={() => setEditing(false)}>{m.doneEditing}</button>
      </div>
    );
  }
  return (
    <div>
      <h3>{m.steps}</h3>
      {plan.temporary ? <p className={styles.told} role="alert">{t.plan.temporary}</p> : null}
      {retry}
      {plan.steps.length === 0 ? <p className={styles.quiet}>{m.noSteps}</p> : plan.steps.map((step) => (
        <button key={step.id} type="button" role="checkbox" aria-checked={step.done} className={styles.step} onClick={() => plan.toggle(step.id, !step.done)}>
          <span style={step.done ? { backgroundColor: fill } : undefined}>{ICONS.tick}</span>{step.text}
        </button>
      ))}
      <button type="button" className={styles.go} onClick={() => setEditing(true)}>{plan.steps.length === 0 ? m.addSteps : m.editSteps}{ICONS.arrow}</button>
    </div>
  );
}

/** What happened to the deadline: a passed original one and a granted extension. */
function historyOf(row: TaskRow, now: number) {
  const tag = deadlineTag(row, now);
  return [tag?.kind === "extension" ? tag.text : null, extensionLine(row, protoDateTime)].filter((line) => line !== null);
}

function Instructions({ row, details, history, now, alone, onRetry }: { row: TaskRow; history: string[]; /** There are no steps beside it. */ alone: boolean; details: ReturnType<typeof useDetails>; now: number; onRetry: () => void }) {
  // STE-ZAD-1: the panel shows the first lines; the whole of the instructions opens in a window.
  const [open, setOpen] = useState(false);
  const text = details.kind === "ready" ? details.instructions : null;
  const sent = row.kind === "predano";
  const facts: [string, string][] = [];
  if (sent && row.words !== undefined) facts.push([m.facts.range, `${wholeNumber(row.words)} ${hrCount(row.words, t.wordForms).replace(/^\S+\s/u, "")}`]);
  if (details.kind === "ready") {
    const range = wordsLine(details.min, details.max);
    if (range !== null && !sent) facts.push([m.facts.range, range]);
    const ai = m.ai[details.ai];
    if (!sent && ai !== undefined) facts.push([m.facts.ai, ai]);
    if (details.mentor !== null) facts.push([m.facts.mentor, details.mentor]);
  }
  if (sent) facts.push([m.facts.due, protoDateTime(row.dueAt)]);
  if (row.feedback !== undefined && row.kind !== "zadatak" && row.kind !== "obavijest") facts.push([m.facts.comments, m.comments[row.feedback]]);
  return (
    <div className={alone ? styles.wide : undefined} aria-busy={details.kind === "loading"}>
      <h3>{sent ? m.aboutSubmission : m.instructions}</h3>
      {facts.length === 0 ? null : <dl className={styles.facts}>{facts.map(([name, value]) => <Fact key={name} name={name}>{value}</Fact>)}</dl>}
      {history.map((line) => <p key={line} className={styles.told}>{line}</p>)}
      {details.kind === "loading" ? <p className={styles.quiet} role="status">{t.detailsLoading}</p> : details.kind === "unavailable" ? (
        <><p className={styles.quiet} role="alert">{t.detailsUnavailable}</p><button type="button" className={styles.link} onClick={onRetry}>{t.retry}</button></>
      ) : text === null ? (sent ? null : <p className={styles.told}>{t.detailsNone}</p>) : (
        <>
          <p className={styles.text} data-short="" data-appearance-element="task-instructions">{text}</p>
          <button type="button" className={styles.go} aria-haspopup="dialog" onClick={() => setOpen(true)}>{t.desk.openInstructions}{ICONS.arrow}</button>
          <Dialog open={open} sheet title={t.desk.instructionsFor.replace("{title}", row.title)} onClose={() => setOpen(false)}>
            {facts.length === 0 ? null : <dl className={styles.facts}>{facts.map(([name, value]) => <Fact key={name} name={name}>{value}</Fact>)}</dl>}
            <p className={styles.text}>{text}</p>
          </Dialog>
        </>
      )}
    </div>
  );
}

/** On a phone the open task stands between the rows of the list, so only the summary and the action show at once. */
const tablet = "(min-width: 600px) and (max-width: 899.98px)";
function watchTablet(change: () => void) {
  const media = window.matchMedia?.(tablet);
  media?.addEventListener?.("change", change);
  return () => media?.removeEventListener?.("change", change);
}
function useRest(small: boolean) {
  const wide = useSyncExternalStore(watchTablet, () => window.matchMedia?.(tablet).matches ?? false, () => false);
  const compact = small && !wide;
  const [open, setOpen] = useState(false);
  const toggle = compact ? (
    <button type="button" className={styles.go} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t.desk.lessAbout : t.desk.moreAbout}{ICONS.arrow}</button>
  ) : null;
  return { shown: !compact || open, toggle };
}

/** The chosen task: its sheet, one main action, the student's steps and the teacher's instructions. */
export function TaskPanel({ row, slot, now, base, reader, reason, compact = false }: { row: TaskRow; slot: number | undefined; now: number; base: Base; reader: PaperReader; reason?: string | undefined; compact?: boolean }) {
  const rest = useRest(compact);
  const [attempt, setAttempt] = useState(0);
  const details = useDetails(row.id, true, attempt);
  const href = appHref(base, rowRoute(row));
  const action = actionOf(row);
  const ready = details.kind === "ready" ? details : null;
  const planned = row.kind === "zadatak" || row.kind === "rad";
  const history = historyOf(row, now);
  return (
    <div data-slot={slot} data-kind={row.kind} data-next-step={reason}>
      <div className={styles.top}>
        <div>
          <h2>{row.title}</h2>
          <p className={styles.course}>{row.course} <PracticeBadge practice={row.practice} /></p>
        </div>
        <When row={row} now={now} />
        {row.kind === "obavijest" ? null : <div className={styles.pin}><PinButton href={`/student/radni-prostor/${encodeURIComponent(row.id)}`} label={row.title} /></div>}
      </div>
      {rest.shown && !compact && (!planned || row.revision) ? <TaskSheet key={row.id} row={row} reader={reader} href={href} /> : null}
      <div className={styles.act}>
        <div data-appearance-element="task-progress"><Words row={row} now={now} min={ready?.min ?? null} max={ready?.max ?? null} /></div>
        <a className={`${styles.btn} ${styles.main}`} href={href} aria-label={actionName(action, row.title)}>{action}{ICONS.arrow}</a>
      </div>
      <PersonalPlan key={"plan-" + row.id} row={row} now={now} />
      {row.revision && row.submitted ? (
        <div className={styles.under}>
          <a className={styles.link} href={appHref(base, rowRoute({ id: row.id, kind: "predano" }))} aria-label={actionName(t.previousReceipt, row.title)}>{t.previousReceipt}, {shortDate(row.submitted.submittedAt)}</a>
        </div>
      ) : null}
      {(row.feedback === "new" || row.feedback === "read") && <Reading base={base} row={row} reader={reader} comments />}
      {(row.kind === "rad" || row.kind === "predano") && <Reading base={base} row={row} reader={reader} />}
      {compact ? history.map((line) => <p key={line} className={styles.told}>{line}</p>) : null}
      {rest.toggle}
      {compact && rest.shown ? <TaskSheet key={row.id} row={row} reader={reader} href={href} /> : null}
      {rest.shown ? <div data-unfold={compact?"":undefined} className={styles.more} data-task-sections="">
        {planned ? <Steps key={row.id} row={row} /> : null}
        <Instructions row={row} alone={!planned} details={details} history={compact ? [] : history} now={now} onRetry={() => setAttempt((n) => n + 1)} />
        {/* NF-S-PRODULJ-WEB, ARH-E1: longer deadline before it passes, a late submission after it; by the deadline alone. */}
        {row.kind === "predano" || row.revision ? null : (
          <div className={styles.wide}><RequestPanel assignmentId={row.id} taskTitle={row.title} kind={Date.parse(row.dueAt) < now ? "late_exception" : "extension"} dueAt={row.dueAt} /></div>
        )}
      </div> : null}
      {!compact && planned && !row.revision && <details>
        <summary>{row.kind === "rad" ? "Zadnji odlomci rada" : "Naslovnica"}</summary>
        <TaskSheet key={row.id} row={row} reader={reader} href={href} />
      </details>}
    </div>
  );
}

export const draftTitle = (draft: Pick<Skica, "title">) => (draft.title.trim() === "" ? skicaText.untitled : draft.title);

/** A skica: it stays on this device, so it is opened and deleted here and nowhere else. */
function RenameDraft({ draft, save }: { draft: Skica; save: (item: Skica, title: string) => Promise<string> }) {
  const [editing, edit] = useState<Skica | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => { edit(null); report(""); requestAnimationFrame(() => trigger.current?.focus()); };
  if (!editing) return <button type="button" ref={trigger} className={styles.link} onClick={() => edit(draft)}>Preimenuj</button>;
  return <form data-rename-draft="" onKeyDown={event => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (!busy) close(); }
  }} onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    const title = String(new FormData(event.currentTarget).get("title") ?? "").trim();
    if (!title) return report("Upiši naziv skice.");
    if (title === editing.title) return close();
    setBusy(true);
    try {
      const message = await save(editing, title);
      if (!message) close();
      else report(message);
    } finally { setBusy(false); }
  }}>
    <input name="title" ref={focusName} aria-label="Naziv skice" defaultValue={editing.title} readOnly={busy} />
    <button className={styles.link} disabled={busy} type="submit">{busy ? "Spremam…" : "Spremi"}</button>
    <button className={styles.link} disabled={busy} type="button" onClick={close}>Odustani</button>
    {error && <span role="alert">{error}</span>}
  </form>;
}
function focusName(field: HTMLInputElement | null) { field?.focus(); field?.select(); }

export function DraftPanel({ draft, base, onRemove, rename, compact = false }: { draft: Skica; rename?: ((item: Skica, title: string) => Promise<string>) | undefined; base: Base; onRemove: (id: string) => Promise<boolean>; compact?: boolean }) {
  const rest = useRest(compact);
  const stamp = useRegion("hr");
  const [asked, setAsked] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const href = skicaHref(base, draft.id);
  const title = draftTitle(draft);
  const action = draft.words > 0 ? m.actions.write : m.actions.begin;
  return (
    <div data-slot="draft">
      <div className={styles.top}>
        <div><h2>{title}</h2><p className={styles.course}>{m.draftCourse}</p>{rename && <RenameDraft key={draft.id} draft={draft} save={rename} />}</div>
        <p className={styles.when} data-appearance-element="task-deadline"><b>{m.noDue}</b>{m.draftNoDue}</p>
      </div>
      {compact ? null : <DraftSheet draft={draft} href={href} />}
      <div className={styles.act}>
        <div><p><b>{wholeNumber(draft.words)}</b> {hrCount(draft.words, t.wordForms).replace(/^\S+\s/u, "")}</p><small>{m.deviceOnly}</small></div>
        <a className={`${styles.btn} ${styles.main}`} href={href} aria-label={actionName(action, title)}>{action}{ICONS.arrow}</a>
      </div>
      {rest.toggle}
      {compact && rest.shown ? <DraftSheet draft={draft} href={href} /> : null}
      {rest.shown ? <div data-unfold={compact?"":undefined} className={styles.under}>
        <span className={styles.told}>{skicaText.edited(stamp.dateTime(draft.updatedAt))}</span>
        <button type="button" className={styles.link} aria-label={skicaText.removeName(title)} onClick={() => setAsked(true)}>{skicaText.remove}</button>
      </div> : null}
      <Dialog open={asked} title={skicaText.confirmTitle} onClose={() => setAsked(false)} initialFocus={cancel} actions={(
        <>
          <Button ref={cancel} tone="secondary" onClick={() => setAsked(false)}>{skicaText.cancel}</Button>
          <Button tone="danger" onClick={() => { setAsked(false); void onRemove(draft.id); }}>{skicaText.confirmYes}</Button>
        </>
      )}>
        <p>{skicaText.confirmBody}</p>
      </Dialog>
    </div>
  );
}
