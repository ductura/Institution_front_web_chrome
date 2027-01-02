"use client";

import { PersonalPlan } from "./PersonalPlan";
import { retryPlan } from "./plan-store";
import { Reading } from "./Reading";
import { Button, Dialog, PracticeBadge } from "@ductura/ui";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import { useRegion } from "../../settings/region/use-region";
import { PinButton } from "../../shell/pins/PinButton";
import RequestPanel from "../courses/extension-request/RequestPanel";
import type { PaperReader } from "../read/paper";
import { skicaHref } from "../skica/links";
import { skicaText } from "../skica/messages.hr";
import { describe, lastWritten } from "../skica/describe";
import { RenameSkica } from "../skica/RenameSkica";
import { homeText } from "./messages.hr";
import type { Skica } from "../skica/use-skice";
import { useDetails, wordsLine } from "./details";
import { protoDateTime } from "./format";
import { daysTo } from "./groups";
import { panelHr, usePanelWords, type PanelWords } from "./panel-words";
import { deadlineTag, extensionLine, rowRoute, type TaskRow } from "./model";
import { PlanSection, usePlan } from "./PlanParts";
import { useUnsentSource } from "../../shared/unsent/unsent-source";
import { DraftSheet, TaskSheet } from "./Sheet";
import { Fact, ICONS } from "../look/Look";
import styles from "../look/look.module.css";

/** What the one main button of the task does; an unknown state promises neither a start nor a continuation. */
export function actionOf(row: Pick<TaskRow, "kind" | "revision" | "unknown">, w: PanelWords = panelHr): string {
  if (row.unknown) return w.actions.unknown;
  if (row.kind === "obavijest") return w.actions.notice;
  if (row.kind === "predano") return w.actions.sent;
  if (row.kind === "zadatak") return w.actions.start;
  return row.revision ? w.revise : w.actions.write;
}

const actionName = (w: PanelWords, action: string, title: string) => w.actionFor.replace("{action}", action).replace("{title}", title);

function When({ row, now }: { row: TaskRow; now: number }) {
  const w = usePanelWords();
  if (row.kind === "predano") {
    return <p className={styles.when} data-appearance-element="task-deadline"><b>{w.stamp}</b>{row.submitted ? <>{w.short(row.submitted.submittedAt)}{row.submitted.afterDeadline ? <span> {w.afterDeadline}</span> : null}</> : null}</p>;
  }
  const days = daysTo(row.dueAt, now);
  if (days === null) return <p className={styles.when} data-appearance-element="task-deadline"><b>{w.noDue}</b>{row.revision ? w.revisionNote : null}</p>;
  const left = Date.parse(row.dueAt) - now;
  const minutes = Math.floor(left / 60_000);
  const lead = left < 0 ? w.passed : left < 86_400_000
    ? w.timeLeftHours.replace("{h}", String(Math.floor(minutes / 60))).replace("{m}", String(minutes % 60))
    : w.left.replace("{n}", w.days(days));
  const label = row.revision ? w.due.revision : row.extended ? w.due.extended : null;
  return <p className={styles.when} data-appearance-element="task-deadline"><b>{lead}</b>{label ? <span>{label}, </span> : null}{w.weekday(row.dueAt)}, {w.short(row.dueAt)}</p>;
}

function Words({ row, now, min, max }: { row: TaskRow; now: number; min: number | null; max: number | null }) {
  const w = usePanelWords();
  const bar = useRef<HTMLElement>(null);
  const goal = min ?? max;
  const share = row.words === undefined || goal === null ? 0 : Math.min(100, (row.words / goal) * 100);
  useEffect(() => { bar.current?.style.setProperty("width", `${share}%`); }, [share]);
  const last = row.revision ? w.returned.replace("{when}", w.past(row.revision.createdAt, now))
    : row.editedAt === undefined ? null : w.lastWriting.replace("{when}", w.past(row.editedAt, now));
  if (row.unknown) return <p>{w.stateUnknown}</p>;
  if (row.kind === "predano") return <><p><b>{w.received}</b></p><small>{w.receipt}</small></>;
  if (row.kind === "obavijest") return <><p><b>{w.noticeTitle}</b></p><small>{w.noticeNote}</small></>;
  if (row.kind === "zadatak") return <p><b>{w.notStarted}</b></p>;
  if (row.words === undefined) return <p>{last ?? w.continueMeta}</p>;
  const [before, after] = (goal === null ? w.wordsOnly : min === null ? w.wordsMax : w.wordsMin).replace("{goal}", w.number(goal ?? 0)).split("{n}");
  return (
    <>
      <p>{before}<b>{w.number(row.words)}</b>{after}</p>
      {goal === null ? null : <div className={styles.bar} aria-hidden="true"><i ref={bar} /></div>}
      {last === null ? null : <small>{last}</small>}
    </>
  );
}

/** The student's own steps: ticked in place; adding, removing, days and the suggested plan open under "Uredi korake". */
function Steps({ row }: { row: TaskRow }) {
  const w = usePanelWords();
  const plan = usePlan(row.id);
  // The new step stays when the steps are closed; every task's field has the same label.
  useUnsentSource((text) => (text === plan.draft ? { fill: false, about: row.title } : null));
  const [editing, setEditing] = useState(false);
  const retry = plan.temporary ? <button type="button" className={styles.go} onClick={() => void retryPlan(row.id)}>{w.saveSteps}</button> : null;
  if (editing) {
    return (
      <div className={styles.wide}>
        <PlanSection plan={plan} taskId={row.id} focusKey={1} />
        {retry}
        <button type="button" className={styles.link} onClick={() => setEditing(false)}>{w.doneEditing}</button>
      </div>
    );
  }
  return (
    <div>
      <h3>{w.steps}</h3>
      {plan.temporary ? <p className={styles.told} role="alert">{w.planTemporary}</p> : null}
      {retry}
      {plan.steps.length === 0 ? <p className={styles.quiet}>{w.noSteps}</p> : plan.steps.map((step) => (
        <button key={step.id} type="button" role="checkbox" aria-checked={step.done} className={styles.step} onClick={() => plan.toggle(step.id, !step.done)}>
          <span>{ICONS.tick}</span>{step.text}
        </button>
      ))}
      <button type="button" className={styles.go} onClick={() => setEditing(true)}>{plan.steps.length === 0 ? w.addSteps : w.editSteps}{ICONS.arrow}</button>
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
  const w = usePanelWords();
  const text = details.kind === "ready" ? details.instructions : null;
  const sent = row.kind === "predano";
  const facts: [string, string][] = [];
  if (sent && row.words !== undefined) facts.push([w.facts.range, `${w.number(row.words)} ${w.wordNoun(row.words)}`]);
  if (details.kind === "ready") {
    const range = wordsLine(details.min, details.max, w.range, w.number);
    if (range !== null && !sent) facts.push([w.facts.range, range]);
    const ai = w.ai[details.ai as keyof PanelWords["ai"]];
    if (!sent && ai !== undefined) facts.push([w.facts.ai, ai]);
    if (details.mentor !== null) facts.push([w.facts.mentor, details.mentor]);
  }
  if (sent) facts.push([w.facts.due, w.moment(row.dueAt)]);
  if (row.feedback !== undefined && row.kind !== "zadatak" && row.kind !== "obavijest") facts.push([w.facts.comments, w.comments[row.feedback]]);
  return (
    <div className={alone ? styles.wide : undefined} aria-busy={details.kind === "loading"}>
      <h3>{sent ? w.aboutSubmission : w.instructions}</h3>
      {facts.length === 0 ? null : <dl className={styles.facts}>{facts.map(([name, value]) => <Fact key={name} name={name}>{value}</Fact>)}</dl>}
      {history.map((line) => <p key={line} className={styles.told}>{line}</p>)}
      {details.kind === "loading" ? <p className={styles.quiet} role="status">{w.detailsLoading}</p> : details.kind === "unavailable" ? (
        <><p className={styles.quiet} role="alert">{w.detailsUnavailable}</p><button type="button" className={styles.link} onClick={onRetry}>{w.retry}</button></>
      ) : text === null ? (sent ? null : <p className={styles.told}>{w.detailsNone}</p>) : (
        <>
          <p className={styles.text} data-short="" data-appearance-element="task-instructions">{text}</p>
          <button type="button" className={styles.go} aria-haspopup="dialog" onClick={() => setOpen(true)}>{w.openInstructions}{ICONS.arrow}</button>
          <Dialog open={open} sheet title={w.instructionsFor.replace("{title}", row.title)} onClose={() => setOpen(false)}>
            <p className={styles.course}>{row.course}</p>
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
  const w = usePanelWords();
  const [open, setOpen] = useState(false);
  const toggle = compact ? (
    <button type="button" className={styles.go} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? w.lessAbout : w.moreAbout}{ICONS.arrow}</button>
  ) : null;
  return { shown: !compact || open, toggle };
}

/** The chosen task: its sheet, one main action, the student's steps and the teacher's instructions. */
export function TaskPanel({ row, slot, now, base, reader, reason, compact = false }: { row: TaskRow; slot: number | undefined; now: number; base: Base; reader: PaperReader; reason?: string | undefined; compact?: boolean }) {
  const rest = useRest(compact);
  const w = usePanelWords();
  const [attempt, setAttempt] = useState(0);
  const details = useDetails(row.id, true, attempt);
  const href = appHref(base, rowRoute(row));
  const action = actionOf(row, w);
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
        <a className={`${styles.btn} ${styles.main}`} href={href} aria-label={actionName(w, action, row.title)}>{action}{ICONS.arrow}</a>
      </div>
      <PersonalPlan key={"plan-" + row.id} row={row} now={now} />
      {row.revision && row.submitted ? (
        <div className={styles.under}>
          <a className={styles.link} href={appHref(base, rowRoute({ id: row.id, kind: "predano" }))} aria-label={actionName(w, w.previousReceipt, row.title)}>{w.previousReceipt}, {w.shortDay(row.submitted.submittedAt)}</a>
        </div>
      ) : null}
      {(row.feedback === "new" || row.feedback === "read") && <Reading base={base} row={row} reader={reader} comments />}
      {(row.kind === "rad" || row.kind === "predano") && <Reading base={base} row={row} reader={reader} />}
      {planned && !row.revision && Date.parse(row.dueAt) < now ? <p className={styles.told}>{homeText.mz.lateNote}</p> : null}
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
        <summary>{row.kind === "rad" ? w.lastParagraphs : w.coverPage}</summary>
        <TaskSheet key={row.id} row={row} reader={reader} href={href} />
      </details>}
    </div>
  );
}

export const draftTitle = (draft: Parameters<typeof describe>[0], untitled: string = panelHr.skica.untitled) => {
  const title = describe(draft).title;
  return !draft.title.trim() && title === skicaText.untitled ? untitled : title;
};

/** A skica: it stays on this device, so it is opened and deleted here and nowhere else. */
export function DraftPanel({ draft, base, onRemove, onRename, now, compact = false }: {
  draft: Skica; base: Base; onRemove: (id: string) => Promise<boolean>; onRename?: ((draft: Skica, title: string) => Promise<string | null>) | undefined; now: number; compact?: boolean;
}) {
  const rest = useRest(compact);
  const w = usePanelWords();
  const stamp = useRegion("hr");
  const [asked, setAsked] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const href = skicaHref(base, draft.id);
  const title = draftTitle(draft, w.skica.untitled);
  const action = draft.words > 0 ? w.actions.write : w.actions.begin;
  return (
    <div data-slot="draft">
      <div className={styles.top}>
        <div><h2>{title}</h2><p className={styles.course}>{[draft.blank ? skicaText.blank : w.draftCourse, lastWritten(draft.updatedAt, now)].filter(Boolean).join(", ")}</p>
          {onRename && <RenameSkica key={draft.id} title={draft.title.trim()} suggested={draft.title || (draft.blocks.length > 0 ? title : "")} save={(next) => onRename(draft, next)} />}
        </div>
        <p className={styles.when} data-appearance-element="task-deadline"><b>{w.noDue}</b>{w.draftNoDue}</p>
      </div>
      {compact ? null : <DraftSheet draft={draft} href={href} />}
      <div className={styles.act}>
        <div><p><b>{w.number(draft.words)}</b> {w.wordNoun(draft.words)}</p><small>{w.deviceOnly}</small></div>
        <a className={`${styles.btn} ${styles.main}`} href={href} aria-label={actionName(w, action, title)}>{action}{ICONS.arrow}</a>
      </div>
      {rest.toggle}
      {compact && rest.shown ? <DraftSheet draft={draft} href={href} /> : null}
      {rest.shown ? <div data-unfold={compact?"":undefined} className={styles.under}>
        <span className={styles.told}>{w.skica.edited(w.moment(draft.updatedAt, stamp))}</span>
        <button type="button" className={styles.link} aria-label={w.skica.removeName(title)} onClick={() => setAsked(true)}>{w.skica.remove}</button>
      </div> : null}
      <Dialog open={asked} title={w.skica.confirmTitle} onClose={() => setAsked(false)} initialFocus={cancel} actions={(
        <>
          <Button ref={cancel} tone="secondary" onClick={() => setAsked(false)}>{w.skica.cancel}</Button>
          <Button tone="danger" onClick={() => { setAsked(false); void onRemove(draft.id); }}>{w.skica.confirmYes}</Button>
        </>
      )}>
        <p>{w.skica.confirmBody}</p>
      </Dialog>
    </div>
  );
}
