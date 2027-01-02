"use client";
import {useAdditionalTaskFields,useHiddenCardFields} from "../../settings/display/CardFields";

import { usePins } from "../../shell/pins/PinsContext";
import { compareTasks } from "./task-options";
import { useTaskLayout } from "./TaskLayout";
import { layoutOf } from "./display-preferences";
import { useTaskDisplay } from "./saved-filters";
import { Reading } from "./Reading";
import { useTaskDates } from "./task-dates";
import { TaskCalendar, Controls, initial, matches, type Options } from "./TaskViews";
import view from "./TaskViews.module.css";
import { ReviewIndex } from "../overview/ReviewIndex";
import { DeskCategories, deskMetrics, completionColor, hrCount, searchMatcher } from "@ductura/ui";
import { Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

import type { Base } from "../../../bases";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { LoadAlert } from "../../states/States";
import { paperReader } from "../read/paper";
import { NEW_SKICA, skicaHref } from "../skica/links";
import { describe, lastWritten } from "../skica/describe";
import { skicaText } from "../skica/messages.hr";
import type { Skica, Skice } from "../skica/use-skice";
import { planSnapshot, subscribePlan } from "./plan-store";
import { PersonalPlan, usePrivateDates } from "./PersonalPlan";
import { Arrange } from "./Arrange";
import { courseSlots, taskMatcher } from "./desk";
import { hiddenLine, hideBlank, hideDone, inOwnOrder, newIds, ofThisWeek, readOrder, readSeen, weekOnly, withoutDone, writeOrder, writeSeen } from "./desk-extras";
import { shortDateTime, leafDate, todayLine, weekdayOf, wholeNumber } from "./format";
import { daysTo, grouped, groupOf, ordered, tabOf, type Tab } from "./groups";
import { Guide } from "./Guide";
import { ListWordsContext, useListWords, listHr } from "./list-words";
import { PanelWordsContext, usePanelWords } from "./panel-words";
import { homeText as t } from "./messages.hr";
import { useHomeWords } from "./words";
import type { NextStep, TaskRow } from "./model";
import { usePlan } from "./PlanParts";
import { DraftPanel, draftTitle, TaskPanel } from "./TaskPanel";
import { DeskParts, useDesk } from "../../settings/display/DeskSettings";
import { ChosenMark } from "../../settings/display/IconSelection";
import { Timeline } from "./Timeline";
import { zagrebDayOf } from "./week";
import { TaskSearch } from "./TaskSearch";
import { usePhoneHead } from "./use-phone-head";
import { ICONS, LookPage } from "../look/Look";
import styles from "../look/look.module.css";

const TABS = ["open", "sent", "draft"] as const satisfies readonly Tab[];
const PANEL = "mz-zadatak";
const rowId = (id: string) => `mz-${id}`;

/** Under this width the chosen task opens in the list, below its own row. */
const NARROW = "(max-width: 899.98px)";
function listenNarrow(notify: () => void) {
  const media = window.matchMedia?.(NARROW);
  media?.addEventListener?.("change", notify);
  return () => media?.removeEventListener?.("change", notify);
}

type Item = { readonly id: string; readonly row: TaskRow } | { readonly id: string; readonly draft: Skica };

function Pips({ id }: { id: string }) {
  const m = useListWords();
  const { steps } = usePlan(id);
  if (steps.length === 0) return null;
  const done = steps.filter((step) => step.done).length;
  return (
    <span data-card-detail="progress" className={styles.pips} role="img" aria-label={m.pips.replace("{done}", String(done)).replace("{total}", String(steps.length))}>
      {steps.map((step) => <i key={step.id} className={step.done ? styles.on : undefined} style={step.done ? { backgroundColor: completionColor(done, steps.length) } : undefined} />)}
    </span>
  );
}

/** The step of the plan for today, so the list says what to do without opening the week. */
function PlanToday({ id, now }: { id: string; now: number }) {
  const m = useListWords();
  const { steps } = usePlan(id);
  const today = zagrebDayOf(now);
  const step = steps.find((one) => !one.done && one.day === today);
  return step === undefined ? null : <span data-card-detail="today" className={styles.planned}>{m.planToday.replace("{step}", step.text)}</span>;
}

/** How long ago a deadline passed; the group above already says that it did. */
const passedText = (days: number) => (days < 1 ? t.mz.endLateToday : days === 1 ? t.mz.endLateYesterday : t.mz.endPassed.replace("{n}", hrCount(days, t.dayForms)));

function End({ row, now, showProgress, showTime }: { row: TaskRow; now: number; showProgress: boolean; showTime:boolean }) {
  const m = useListWords();
  if (row.kind === "predano") return <span className={styles.end}>{m.stamp}</span>;
  const days = daysTo(row.dueAt, now);
  const late = Date.parse(row.dueAt) < now;
  const text = days === null ? "" : late ? (m === listHr ? passedText(-days) : m.endLate) : days === 0 ? m.endToday : days === 1 ? m.endTomorrow : m.endDays.replace("{n}", m.days(days));
  const state = row.unknown ? m.unknown : row.revision ? m.onRevision : row.kind === "obavijest" ? m.noticeFirst : null;
  return (
    <span data-task-status="" data-late={late || undefined} className={days !== null && days <= 3 && !(late && row.unknown) ? `${styles.end} ${styles.soon}` : styles.end}>
      {late?text:showTime&&text?<span data-card-detail="remaining">{text}</span>:null}{state === null ? (showProgress && <Pips id={row.id} />) : <em>{state}</em>}
    </span>
  );
}

function MoreFacts({row,now,omitWords}:{row:TaskRow;now:number;omitWords?:boolean}){
  const show=useAdditionalTaskFields();
  const m = useListWords();
  if(!show.length)return null;
  const left=daysTo(row.dueAt,now);
  const due=show.includes("deadline")&&shortDateTime(row.dueAt);
  const edited=show.includes("edited")&&row.editedAt&&shortDateTime(row.editedAt);
  const written=row.kind==="rad"||row.kind==="predano";
  return <span className="taskExtraFacts">
    {show.includes("instructor")&&row.instructors&&<span data-card-detail="instructor">{row.instructors}</span>}
    {due&&<span data-card-detail="deadline">{m.due.replace("{date}", due)}</span>}
    {show.includes("workState")&&<span data-card-detail="workState">{row.unknown?m.unknown:row.revision?m.onRevision:row.kind==="predano"?m.stamp:row.kind==="rad"?m.inProgress:row.kind==="obavijest"?m.noticeFirst:m.notStartedField}</span>}
    {edited&&<span data-card-detail="edited">{m.edited.replace("{date}", edited)}</span>}
    {show.includes("feedback")&&written&&row.feedback&&<span data-card-detail="feedback">{m.feedback.replace("{value}", m.comments[row.feedback])}</span>}
    {!omitWords&&show.includes("words")&&row.words!==undefined&&<span data-card-detail="words">{m.words(row.words)}</span>}
    {show.includes("urgency")&&!row.unknown&&row.kind!=="predano"&&left!==null&&<span data-card-detail="urgency">{Date.parse(row.dueAt)<now?m.expired:left<=1?m.high:left<=3?m.medium:m.regular}</span>}
  </span>;
}

function CardProgress({ id }: { id: string }) {
  const { steps } = usePlan(id);
  const m = useListWords();
  if (!steps.length) return null;
  const done = steps.filter(step => step.done).length;
  return <span className={view.progress}>{m.steps}
    <progress aria-label={m.stepsDone} value={done} max={steps.length} style={{accentColor:completionColor(done, steps.length)}} />{Math.round(100 * done / steps.length)} %
  </span>;
}

function CardContent({row, now, fields}: {row: TaskRow; now: number; fields: readonly string[]}) {
  const hidden = useHiddenCardFields();
  const remaining = daysTo(row.dueAt, now);
  const m = useListWords();
  return <span className={view.content}>
    {fields.includes("course") && !hidden.includes("course") && <span className={styles.course}>{row.course}</span>}
    <strong>{row.title}</strong>
    {fields.includes("status") && <span>{row.unknown ? m.unknown : row.revision ? m.onRevision : row.kind === "rad" ? m.started : row.kind === "predano" ? m.stamp : row.kind === "obavijest" ? m.notice : m.notStartedCard}</span>}
    {fields.includes("progress") && !hidden.includes("progress") && (row.kind === "rad" || row.kind === "zadatak") && <CardProgress id={row.id} />}
    {fields.includes("words") && row.words != null && <span data-card-detail="words">{m.words(row.words)}</span>}
    {fields.includes("due") && <span className={view.due}>{!row.dueAt ? m.noDue : <>
      <span>{Date.parse(row.dueAt) < now ? m.passed : remaining === 0 ? m.dueToday : remaining === null || hidden.includes("remaining") ? m.dueWord : m.dueLeft.replace("{n}", m.days(remaining))}</span>
      <time dateTime={row.dueAt}>{Number.isFinite(Date.parse(row.dueAt)) ? m.grid(row.dueAt) : m.noDue}</time>
    </>}</span>}
    <MoreFacts row={row} now={now} omitWords={fields.includes("words")}/>
  </span>;
}

const columns = [
  ["Zadatak", "Po nazivu"], ["Kolegij", "Po kolegiju"], ["Rok", "Po roku"], ["Status", "Po stanju"],
  ["Nastavnik", "Po nastavniku"], ["Napredak", "Napredak"], ["Riječi", "Broj riječi"], ["Zadnja izmjena", "Zadnja izmjena"],
] as const;

function TableCells({ order, values }: { order: readonly number[]; values: readonly ReactNode[] }) {
  const m = useListWords();
  return <>{order.map(index => index === 0 ? <strong key={index}>{values[index]}</strong> :
    <span key={index} data-column={index} title={m.columns[index]}>{values[index]}</span>)}</>;
}

function compareDrafts(a: Skica, b: Skica, options: Options) {
  function compare(by: string) {
    if (by === "Po nazivu") return draftTitle(a).localeCompare(draftTitle(b), "hr");
    if (by === "Broj riječi") return b.words - a.words;
    return b.updatedAt - a.updatedAt;
  }
  const first = compare(options.sort);
  if (!first && options.tie) return compare(options.tie);
  return options.reverse ? -first : first;
}

function DraftExcerpt({ draft }: { draft: Skica }) {
  const { excerpt } = describe(draft);
  return excerpt === "" ? null : <span className={view.excerpt}>{excerpt}</span>;
}

function DraftSummary({ draft, table, layout }: { draft: Skica; table: boolean; layout: ReturnType<typeof useTaskLayout> }) {
  const title = draftTitle(draft);
  const m = useListWords();
  const words = wholeNumber(draft.words);
  const edited = Number.isFinite(draft.updatedAt) ? m.grid(new Date(draft.updatedAt).toISOString()) : "—";
  if (table) return <TableCells order={layout.columns} values={[title, null, null, null, null, null, words, edited]} />;
  return <span className={view.content}>
    <strong>{title}</strong>
    <DraftExcerpt draft={draft} />
    {layout.fields.includes("words") && <span>{m.words(draft.words)}</span>}
    {layout.fields.includes("edited") && <span className={view.due}><span>{m.columns[7]}</span><time>{edited}</time></span>}
  </span>;
}

function TableProgress({ id }: { id: string }) {
  const { steps } = usePlan(id);
  return steps.length ? Math.round(100 * steps.filter(step => step.done).length / steps.length) + " %" : "—";
}

function TableRow({ row, order }: { row: TaskRow; order: readonly number[] }) {
  const m = useListWords();
  const state = row.unknown ? m.unknown : row.revision ? m.onRevision : row.kind === "rad" ? m.started :
    row.kind === "predano" ? m.stamp : row.kind === "obavijest" ? m.notice : m.notStartedCard;
  return <TableCells order={order} values={[
    row.title, row.course, Number.isFinite(Date.parse(row.dueAt)) ? m.grid(row.dueAt) : m.noDue,
    state, row.instructors || "—", row.kind === "predano" ? "100 %" : row.kind === "rad" || row.kind === "zadatak" ?
      <TableProgress key={row.id} id={row.id} /> : "—",
    row.words == null ? "—" : wholeNumber(row.words), row.editedAt && shortDateTime(row.editedAt) || "—",
  ]} />;
}

function SortHeader({ value, change, tab, order }: { tab: Tab; value: Options; order: readonly number[]; change: (value: Options) => void }) {
  const m = useListWords();
  return <div className={view.sortHeader} role="group" aria-label={m.sortColumn}>
    {order.map(index => {
      const column = columns[index];
      if (!column) return null;
      const label = tab === "draft" && index === 0 ? m.draftColumn : m.columns[index];
      const sort = column[1];
      if (tab === "sent" && sort === "Napredak") return <span key={sort}>{label}</span>;
      const current = value.sort === sort;
      const descending = ["Napredak", "Zadnja izmjena", "Broj riječi"].includes(sort) !== !!value.reverse;
      return <button type="button" key={sort} aria-pressed={current}
        aria-label={m.sortBy.replace("{label}", label ?? "") + (current ? descending ? m.descending : m.ascending : "")}
        onClick={() => change({ ...value, sort, reverse: current && !value.reverse, tie: value.tie === sort ? "" : value.tie ?? "" })}>
        {label}{current && (descending ? " ↓" : " ↑")}
      </button>;
    })}
  </div>;
}

function ListDivider({ left, value, change }: { left: boolean; value: number; change: (ratio: number) => void }) {
  const m = useListWords();
  const update = (next: number) => change(Math.min(70, Math.max(30, Math.round(next))));
  const direction = left ? -1 : 1;
  return <div className={view.divider} role="separator" aria-label={m.divider}
    aria-orientation="vertical" aria-valuemin={30} aria-valuemax={70} aria-valuenow={value}
    aria-valuetext={value + " %"} tabIndex={0}
    onKeyDown={event => {
      switch (event.key) {
        case "Home": update(30); break;
        case "End": update(70); break;
        case "ArrowLeft": update(value - 2 * direction); break;
        case "ArrowRight": update(value + 2 * direction); break;
        default: return;
      }
      event.preventDefault();
    }}
    onPointerDown={event => {
      if (event.button === 0 && event.isPrimary) event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      const target = event.currentTarget;
      if (!target.hasPointerCapture(event.pointerId)) return;
      const bounds = target.closest("[data-task-layout]")?.getBoundingClientRect();
      if (!bounds?.width) return;
      const px = left ? bounds.right - event.clientX : event.clientX - bounds.left;
      update(px * 100 / bounds.width);
    }} />;
}

function RowText({ item, now, fresh }: { item: Item; now: number; fresh: boolean }) {
  const hidden = useHiddenCardFields();
  const m = useListWords();
  const untitled = usePanelWords().skica.untitled;
  if ("draft" in item) {
    return (
      <>
        <span className={styles.day}><b><svg className={styles.pencil} viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg></b></span>
        <span><strong>{draftTitle(item.draft, untitled)}</strong><DraftExcerpt draft={item.draft} />
          <span className={styles.course}>{lastWritten(item.draft.updatedAt, now) || m.draftCourse}</span></span>
        <span className={styles.end}>{m.words(item.draft.words)}</span>
      </>
    );
  }
  const { row } = item;
  const date = leafDate(row.dueAt);
  return (
    <>
      <span className={styles.day}>{date === null ? null : <><b>{date.day}.</b>{!hidden.includes("weekday") && <small data-card-detail="weekday">{m.weekday(row.dueAt)}</small>}</>}</span>
      <span><strong>{row.title}{fresh ? <em className={styles.fresh}>{m.fresh}</em> : null}</strong>{!hidden.includes("course") && <span data-card-detail="course" className={styles.course}>{row.course}</span>}{!hidden.includes("today") && (row.kind === "rad" || row.kind === "zadatak") ? <PlanToday id={row.id} now={now} /> : null}<MoreFacts row={row} now={now}/></span>
      <End row={row} now={now} showProgress={!hidden.includes("progress")} showTime={!hidden.includes("remaining")} />
    </>
  );
}

export type DeskProps = {
  readonly rows: readonly TaskRow[];
  /** Null until the browser says the time. */
  readonly now: number | null;
  readonly base: Base;
  readonly skice: Skice;
  /** What stands in place of the tasks: loading, a failed read, no courses yet. */
  readonly instead?: ReactNode;
  /** The step to open the page on. */
  readonly step?: NextStep | null;
  /** The reads that decide on `step` are not settled, so nothing is chosen yet for the student. */
  readonly checking?: boolean;
  /** Given while the work states are not known; the notice reads them again (DIZ-ZADACI-STATUS). */
  readonly onRetryStates?: (() => void) | undefined;
  /** Without a session there is nothing to start. */
  readonly canStart?: boolean;
};

/** "Moji zadaci": the semester on a line, the list and the chosen task beside it. */
export function Desk({ rows, now, base, skice, instead, step = null, checking = false, onRetryStates, canStart = true }: DeskProps) {
  const {value:{side,width,height,grid,sizes,canvas},edit,available:canCustomize}=useDesk();
  useEffect(()=>()=>edit(false),[edit]);
  const words = useHomeWords();
  // Before the first English words nothing is drawn, so no Croatian flashes by.
  const m = words?.list ?? listHr;
  useReturnScroll(words !== null && now !== null && instead === undefined);
  const [tab, setTab] = useReturnState<Tab>("tasks:tab", "open");
  const [query, setQuery] = useReturnState("tasks:query", "");
  // Undefined: the page chooses; null: on a phone the student closed the open task.
  const [picked, setPicked] = useReturnState<string | null | undefined>("tasks:picked", undefined);
  const hasList = instead === undefined || skice.items.length > 0;
  const resultsBox = useRef<HTMLDivElement>(null);
  const [compactDesk, setCompactDesk] = useState(false);
  // A docked drawer reduces the space for tasks without resizing the viewport.
  // Reuse the inline layout below two readable columns and their 56px gap.
  useEffect(() => {
    const box = resultsBox.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setCompactDesk(entry.contentRect.width < 740);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [hasList, words === null]);
  const narrow = useSyncExternalStore(listenNarrow, () => window.matchMedia?.(NARROW).matches ?? false, () => false) || compactDesk;
  const [reader] = useState(() => paperReader());
  usePhoneHead();
  const focus = useRef<{ id: string; scroll: boolean } | null>(null);
  const slots = useMemo(() => courseSlots(rows.map((row) => row.course)), [rows]);
  const searching = query.trim() !== "";

  // What this browser had shown before this visit: read once, so "Novo" stays for the whole visit.
  const [seen] = useState(() => readSeen());
  const fresh = useMemo(() => newIds(rows, seen), [rows, seen]);
  const [onlyWeek, setOnlyWeek] = useState(() => weekOnly.read());
  const [noDone, setNoDone] = useState(() => hideDone.read());
  const [noBlank, setNoBlank] = useState(() => hideBlank.read());
  const [order, setOrder] = useState(() => readOrder());
  const [arranging, setArranging] = useState(false);
  useEffect(() => { if (instead === undefined && rows.length > 0) writeSeen(rows); }, [rows, instead]);

  const items = useMemo((): Record<Tab, Item[]> => {
    const match = searchMatcher(query);
    const mine = rows.filter(taskMatcher(query));
    const of = (one: Tab) => ordered(mine, one).map((row): Item => ({ id: row.id, row }));
    return { open: of("open"), sent: of("sent"), draft: skice.items.filter((draft) => !(noBlank && draft.blank) && match(draftTitle(draft))).map((draft) => ({ id: draft.id, draft })) };
  }, [rows, skice.items, query, noBlank]);
  const blanks = skice.items.filter((draft) => draft.blank).length;
  // The filter, the hidden works and the own order change what the list shows; a search looks through everything.
  const open = useMemo(() => inOwnOrder(items.open, order), [items.open, order]);
  const all = items[tab];
  // The layout belongs to the desk. A filter for assignments must never hide a draft or a receipt.
  const [display, setDisplay] = useTaskDisplay(initial);
  const [sentOptions, setSentOptions] = useReturnState("tasks:sent", initial);
  const [draftOptions, setDraftOptions] = useReturnState("tasks:drafts", initial);
  const options = useMemo((): Options => {
    if (tab === "open") return display;
    const layout = layoutOf(display);
    if (tab === "sent") return { ...sentOptions, ...layout };
    return { ...draftOptions, ...layout, mode: layout.mode === "Kalendar" ? "Popis" : layout.mode };
  }, [tab, display, sentOptions, draftOptions]);
  function setOptions(next: Options) {
    if (tab === "open") return setDisplay(next);
    if (tab === "draft") setDraftOptions(next);
    else setSentOptions(next);
    if (next.mode !== options.mode || next.size !== options.size || next.strip !== options.strip || next.tile !== options.tile || next.layout !== options.layout || next.ratio !== options.ratio ||
        next.quick !== options.quick || next.paper !== options.paper) {
      setDisplay({ ...display, ...layoutOf(next) });
    }
  }
  const pins = usePins();
  const pinned = (row: TaskRow) => pins?.isPinned(`/student/radni-prostor/${encodeURIComponent(row.id)}`) ?? false;
  const [folded, fold] = useState<string[]>([]);
  const [preview, setPreview] = useState<Options | null>(null);
  const [previewHeight, setPreviewHeight] = useState(0);
  const previewOptions = (next: Options | null) => {
    // Keep the visible part of the list in place when a preview has no matches.
    if (next && !preview) {
      const box = resultsBox.current?.getBoundingClientRect();
      setPreviewHeight(box ? Math.max(0, Math.min(box.height, window.innerHeight - box.top)) : 0);
    }
    setPreview(current => current && next && JSON.stringify(current) === JSON.stringify(next) ? current : next);
  };
  const active = arranging && !searching ? initial : preview ?? options;
  useEffect(() => {
    // Tests stub the style module, so a missing class is skipped.
    const marks = active.quick ? [view.quickSet, active.quick === "off" ? view.quickOff : active.quick === "left" ? view.quickLeft : undefined].filter((mark): mark is string => !!mark) : [];
    document.body.classList.add(...marks);
    return () => document.body.classList.remove(...marks);
  }, [active.quick]);
  // The appearance launcher is outside the zoomed shell. Use viewport coordinates
  // so its left position follows the content even while dragging the rail.
  useEffect(() => {
    const page = resultsBox.current?.closest<HTMLElement>("main[data-page]");
    if (active.quick !== "left" || !page) return;
    const style = document.documentElement.style;
    const align = () => style.setProperty("--task-page-left", Math.max(0, page.getBoundingClientRect().left) + "px");
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(align);
    observer?.observe(page);
    window.addEventListener("resize", align);
    align();
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", align);
      style.removeProperty("--task-page-left");
    };
  }, [active.quick, hasList]);
  const layout = useTaskLayout(active, tab === "draft");
  const inline = narrow || (active.mode !== "Podijeljeno" && active.mode !== "Popis" && active.mode !== "Kompaktno");
  const available = searching || now === null ? all
    : tab === "open" ? (onlyWeek ? open.filter((item) => "row" in item && ofThisWeek(item.row, now)) : open)
    : tab === "sent" && noDone ? [] : all;
  const fullCalendar = active.mode === "Kalendar";
  const strip = fullCalendar || options.strip === "Tjedan" || options.strip === "Mjesec" || (!options.strip && narrow);
  const selectedDay = active.range === "Odaberi datum" ? active.date ?? "" : "";
  const previousRange = useRef<{ range: string; week: boolean } | null>(null);
  const calendarRows = useMemo(() => {
    if (!strip || now === null || instead !== undefined || tab === "draft") return [];
    const scope = { ...active, range: "", date: "" };
    return all.flatMap(item => "row" in item && matches(item.row, scope, now, row =>
      pins?.isPinned(`/student/radni-prostor/${encodeURIComponent(row.id)}`) ?? false) ? [item.row] : []);
  }, [strip, now, instead, tab, active, all, pins]);
  const dates = useTaskDates(calendarRows, now ?? 0);
  // A date can contain an official deadline, a private reminder and several steps for the same task.
  const dayRows = strip && selectedDay ? new Set(dates.events.get(selectedDay)?.map(event => event.row.id)) : null;
  const shown = available.filter(item => now === null || !("row" in item) || (dayRows
    ? dayRows.has(item.id) : matches(item.row, active, now, pinned)));
  const priorities=usePrivateDates([active.sort,active.tie].includes("Dorade i prioriteti") ? rows.map(row=>row.id) : []);
  const trackSteps=tab==="open" && [options.sort,options.tie].includes("Napredak");
  const [,refreshSteps]=useState(0);
  useEffect(()=>{
    if(!trackSteps)return;
    const stops=rows.filter(row=>row.kind==="rad"||row.kind==="zadatak")
      .map(row=>subscribePlan(row.id,()=>refreshSteps(n=>n+1)));
    return ()=>stops.forEach(stop=>stop());
  },[trackSteps,rows]);
  const priority=(row:TaskRow)=>(priorities.get(row.id)?.priority??0)*4+Number(pinned(row))*2+Number(row.feedback==="new");
  const progress=(row:TaskRow)=>{
    if(row.kind==="predano")return 1;
    if(row.kind==="obavijest")return 0;
    const steps=planSnapshot(row.id).steps;
    return steps.length ? steps.filter(step=>step.done).length/steps.length : 0;
  };
  if (active.sort) shown.sort((left, right) => {
    if ("draft" in left && "draft" in right) return compareDrafts(left.draft, right.draft, active);
    if (!("row" in left && "row" in right)) return 0;
    return compareTasks(left.row, right.row, active, priority, progress);
  });
  else if (active.reverse) shown.reverse();
  const hidden = tab === "sent" && noDone && !searching ? m.hidden(all.length) : null;
  const own = tab === "open" && !searching && order.length > 0;
  const arrange = tab === "open" && arranging && !searching;
  const keep = (next: readonly string[]) => { setOrder(next); writeOrder(next); };
  const filterWeek = (on: boolean) => { setOnlyWeek(on); weekOnly.write(on); };
  const toggleDone = (on: boolean) => { setNoDone(on); hideDone.write(on); };
  const suggested = tab === "open" && !searching ? shown.find((item) => item.id === step?.row?.id) : undefined;
  const firstItem = suggested ?? shown[0];
  const openRevision = narrow && active.mode === "Popis" && picked === undefined && firstItem && !("draft" in firstItem) && firstItem.row.revision;
  const chosen = shown.find((item) => item.id === picked)
    ?? ((inline && !openRevision) || (tab === "open" && checking && !searching) ? undefined : firstItem);

  useEffect(() => {
    const target = focus.current;
    if (target === null) return;
    focus.current = null;
    const row = document.getElementById(rowId(target.id));
    row?.focus({ preventScroll: true });
    if (target.scroll) row?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  });

  const pick = (item: Item, from: "row" | "axis" | "keys") => {
    if (from === "axis" || active.mode === "Kalendar") fold([]);
    const next = "row" in item ? tabOf(item.row) : "draft";
    if (from === "axis" && !shown.some(one => one.id === item.id)) {
      if (next === "sent") setSentOptions(initial);
      if (next === "open") setDisplay({ ...initial, ...layoutOf(display) });
      setPreview(null);
    }
    if (next !== tab || !shown.some((one) => one.id === item.id)) {
      setTab(next); setQuery(""); setArranging(false);
      // A task picked on the semester line is shown even when the filter of this week would leave it out.
      if (next === "open" && onlyWeek && "row" in item && now !== null && !ofThisWeek(item.row, now)) filterWeek(false);
      if (next === "sent" && noDone) toggleDone(false);
    }
    const close = inline && from === "row" && chosen?.id === item.id;
    setPicked(close ? null : item.id);
    focus.current = { id: item.id, scroll: narrow && !close };
  };
  const choose = (next: Tab) => { previousRange.current = null; fold([]); setPreview(null); setTab(next); setArranging(false); setPicked(narrow ? null : undefined); };
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if(event.key==="Escape"&&navigateDetails&&chosen&&!event.defaultPrevented&&
       !(event.target as HTMLElement).closest("dialog,[role=dialog],input,textarea,select,[contenteditable]")){
      event.preventDefault();returnToTasks();return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const visible = groups.flatMap(group => folded.includes(group.heading) ? [] : group.items);
    const at = visible.findIndex((item) => rowId(item.id) === (event.target as HTMLElement).id);
    if (at < 0) return;
    event.preventDefault();
    const next = visible[at + (event.key === "ArrowDown" ? 1 : -1)];
    if (next === undefined) return;
    if (narrow) document.getElementById(rowId(next.id))?.focus();
    else pick(next, "keys");
  };

  const groups = now === null ? [] : active.group && active.group !== "Bez grupa" ? grouped(shown, item => {
    if ("draft" in item) return m.groups.drafts;
    const row = item.row;
    if (active.group === "Rok") return groupOf(row, now, m);
    if (active.group === "Kolegij") return row.course;
    if (active.group === "Vrsta rada") return row.typeLabel;
    if (row.kind === "predano") return m.stamp;
    return row.revision ? m.returned : row.kind === "rad" ? m.started : row.kind === "obavijest" ? m.notice : m.notStartedCard;
  }) : active.group === "Bez grupa" || active.sort || active.mode === "Mreža" || active.mode === "Tablica"
    ? (shown.length ? [{ heading: active.group === "Bez grupa" ? m.groups.all : active.sort || active.mode, items: shown }] : []) : own && shown.length > 0 ? [{ heading: m.groups.own, items: shown }]
    : grouped(shown, (item) => ("draft" in item ? m.groups.drafts : groupOf(item.row, now, m)));
  const [expanded,expand]=useState(false);
  const split=active.mode==="Podijeljeno"&&!inline;
  const ratio = active.ratio ?? 46;
  const divider = split && !expanded && chosen && side !== "below";
  const listTrack = `minmax(290px, clamp(290px, calc(${ratio}% - var(--gap) / 2), 100% - var(--gap) - 315px))`;
  const tracks = side === "left" ? "minmax(0,1fr) " + listTrack : listTrack + " minmax(0,1fr)";
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const tabSwipe = useRef<{ x: number; y: number } | null>(null);
  const gridView=active.mode==="Mreža";
  const navigateDetails=gridView || (narrow && active.mode==="Podijeljeno");
  const origin=useRef<{id:string;offsets:[HTMLElement,number,number][]}|null>(null);
  const visibleRows=navigateDetails?groups.flatMap(g=>folded.includes(g.heading)?[]:g.items):[];
  const at=visibleRows.findIndex(x=>x.id===chosen?.id);
  useEffect(()=>{
    if(!split)expand(false);
    if(!navigateDetails)origin.current=null;
  },[split,navigateDetails,tab]);
  function returnToTasks(){
    const saved=origin.current;
    origin.current=null;
    setPicked(null);
    requestAnimationFrame(()=>{
      const back=document.getElementById(rowId(saved?.id??chosen?.id??""));
      if(!back)return;
      back.focus({preventScroll:true});
      if(saved)for(const [el,x,y] of saved.offsets){if(el.isConnected){el.scrollLeft=x;el.scrollTop=y;}}
      else back.scrollIntoView?.({block:"nearest"});
    });
  }
  function visitCard(item:Item,button?:HTMLButtonElement){
    if(!navigateDetails){pick(item,"row");return;}
    if(item.id===chosen?.id){returnToTasks();return;}
    if(button){
      const offsets:[HTMLElement,number,number][]=[];
      for(let node:HTMLElement|null=button.parentElement;node;node=node.parentElement)
        if(node.scrollHeight>node.clientHeight||node.scrollWidth>node.clientWidth)offsets.push([node,node.scrollLeft,node.scrollTop]);
      origin.current={id:item.id,offsets};
    }
    setPicked(item.id);
    requestAnimationFrame(()=>{
      const target=document.getElementById(PANEL);
      target?.querySelector<HTMLButtonElement>("nav button")?.focus({preventScroll:true});
      target?.scrollIntoView?.({block:"start",behavior:"instant"});
    });
  }
  const panel = chosen === undefined || now === null ? null : (
    <section className={styles.panel}
      onTouchStart={event => {
        const point = event.touches[0];
        const control = (event.target as Element).closest("a,button,input,textarea,select,dialog,[role=dialog],[contenteditable]");
        swipe.current = navigateDetails && narrow && !control && point && event.touches.length === 1
          ? { x: point.clientX, y: point.clientY } : null;
      }}
      onTouchCancel={() => { swipe.current = null; }}
      onTouchEnd={event => {
        const from = swipe.current, to = event.changedTouches[0];
        swipe.current = null;
        if (!from || !to || at < 0 || !window.getSelection()?.isCollapsed) return;
        const delta = to.clientX - from.x;
        if (Math.abs(delta) < Math.max(65, Math.abs(to.clientY - from.y) * 2)) return;
        if (from.x < 28 && delta > 0) return returnToTasks();
        const next = visibleRows[at + (delta < 0 ? 1 : -1)];
        if (next) visitCard(next);
      }} id={PANEL} key={chosen.id} aria-label={m.chosen} data-return-row={inline ? undefined : chosen.id}>
      {navigateDetails&&at>=0&&<nav className={view.detailNav} aria-label={m.detailNav}>
        <button type="button" onClick={returnToTasks} aria-label={gridView ? m.toGridName : m.toListName}>{gridView ? m.toGrid : m.toList}</button>
        <span role="status">{at+1} / {visibleRows.length}</span>
        <button type="button" disabled={at===0} aria-label={m.previousName} onClick={()=>visitCard(visibleRows[at-1]!)}>{gridView ? m.previous : "‹"}</button>
        <button type="button" disabled={at+1===visibleRows.length} aria-label={m.nextName} onClick={()=>visitCard(visibleRows[at+1]!)}>{gridView ? m.next : "›"}</button>
      </nav>}
      {split&&<button type="button" className={styles.go} aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?m.showList:m.widen}</button>}
      {"draft" in chosen ? <DraftPanel draft={chosen.draft} base={base} onRemove={skice.remove} onRename={skice.rename} now={now} compact={narrow} />
        : <TaskPanel row={chosen.row} slot={slots.get(chosen.row.course)} now={now} base={base} reader={reader} reason={chosen.id === step?.row?.id ? step.reason : undefined} compact={narrow} />}
    </section>
  );
  const elsewhere = searching ? TABS.find((one) => one !== tab && items[one].length > 0) : undefined;
  const replaced = instead !== undefined && tab !== "draft";
  const manual = () => { setOptions(initial); setPreview(null); setArranging(true); };
  const foldable = groups.length > 1 && !searching && !replaced && !arrange && hidden === null;
  const filters=hasList?<div className={view.filterFrame + " " + deskMetrics}><div className={view.filters}>
            <DeskCategories<Tab> className={styles.tabs} label={m.tabsLabel} selected={tab} onSelect={choose}
              items={TABS.map(id => ({ id, label: m.tabs[id], count: items[id].length }))}
              after={foldable && <button type="button" className={view.foldAll} onClick={() => fold(folded.length ? [] : groups.map(group => group.heading))}>
                {folded.length ? "Proširi sve" : "Sažmi sve"}
              </button>} />
            {!replaced && !arrange && hidden === null && now !== null && (all.length > 0 || searching) &&
              <Controls key={tab} tab={tab} pinned={pinned} count={shown.length} total={all.length} now={now}
                onlyWeek={tab === "open" && onlyWeek} order={order} undo={(before,week,ids) => {
                  setOptions(before); setPreview(null); fold([]);
                  if (tab === "open") { filterWeek(week); keep(ids); }
                }}
                week={searching || tab !== "open" ? null : filterWeek}
                restore={own ? <button type="button" className={styles.link} onClick={() => keep([])}>{m.byDue}</button> : null}
                rows={tab === "draft" ? [] : ordered(rows, tab)} value={options}
                change={next => {
                  if (next.range !== options.range || next.date !== options.date) previousRange.current = null;
                  if (next.mode !== options.mode && next.mode === "Mreža") setPicked(null);
                  if (tab === "open" && next === initial && !searching) keep([]);
                  if (tab === "open" && (next === initial || next.range !== options.range)) filterWeek(false);
                  fold([]);
                  setOptions(next);
                  setPreview(null);
                }} preview={previewOptions} own={own} manual={tab === "open" && !searching && all.length > 1 ? manual : null} />}
            {tab === "draft" && blanks > 0 && !replaced && <label className={view.blank}>
              <input type="checkbox" checked={noBlank} onChange={(event) => { setNoBlank(event.target.checked); hideBlank.write(event.target.checked); }} />{skicaText.hideBlank(blanks)}
            </label>}
            {searching && !replaced && <div className={view.results}>
              <span>{m.found.replace("{n}", String(shown.length)).replace("{total}", String(all.length))}</span>
              <button type="button" onClick={() => {
                setQuery(""); setPreview(null); fold([]);
                if (tab !== "draft") {
                  setOptions({ ...options, course: "", instructor: "", type: "", deadline: "", range: "", date: "" });
                  if (tab === "open") filterWeek(false);
                }
              }}>{m.clearAll}</button>
              <button type="button" aria-label={m.removeQuery} onClick={() => { setQuery(""); fold([]); }}>„{query}“ ×</button>
            </div>}
            {replaced || now === null || searching || tab === "draft" || all.length === 0 ? null : tab === "sent" ? (
              noDone ? null : <div className={styles.tools}><button type="button" className={styles.link} onClick={() => toggleDone(true)}>{m.hideDone}</button></div>
            ) : (
              arrange ? <div className={styles.tools}>
                <p className={styles.quiet}>{m.arrangeHint}</p>
                <button type="button" className={styles.go} onClick={() => setArranging(false)}>{m.arranged}<ChosenMark slot="sort">{ICONS.arrow}</ChosenMark></button>
              </div> : null
            )}
  </div></div>:null;
  const calendar = strip && tab !== "draft" && now !== null && instead === undefined ? <TaskCalendar
    full={fullCalendar} dates={dates} now={now} selected={selectedDay}
    monthly={fullCalendar ? options.strip !== "Tjedan" : options.strip === "Mjesec"}
    onMonthChange={monthly => setOptions({ ...options, strip: monthly ? "Mjesec" : "Tjedan" })}
    select={date => {
      if (arrange) {
        const first = dates.events.get(date)?.[0];
        if (first) pick({ row: first.row, id: first.row.id }, "axis");
        return;
      }
      if (!date && !selectedDay) return;
      if (!selectedDay) previousRange.current = { range: options.range ?? "", week: onlyWeek };
      if (tab === "open") filterWeek(!date && !!previousRange.current?.week);
      setOptions({ ...options, range: date ? "Odaberi datum" : previousRange.current?.range ?? "", date });
      if (!date) previousRange.current = null;
      fold([]);
      setPicked(undefined);
    }} /> : null;
  // Keep the phone week strip available, and preserve cross-tab navigation from a matching search.
  const emptyAxis = !strip && searching && !items.open.length && !items.sent.length;
  const search=hasList?<TaskSearch shortcut value={query} onChange={next => { fold([]); setQuery(next); }} label={m.find} />:null;
  const deadlines=canvas&&now!==null&&instead===undefined?ordered(rows,"open").filter(row=>Date.parse(row.dueAt)>=now).slice(0,3):[];
  const sections=canvas?{search,filters,stats:instead!==undefined?null:<div className="deskStats">{TABS.map(one=>
    <button type="button" key={one} onClick={()=>choose(one)} aria-pressed={one===tab}><b>{items[one].length}</b>{m.tabs[one]}</button>)}</div>,
    deadlines:deadlines.length?<div className="deskDeadlines"><h2>{m.deadlines}</h2>{deadlines.map(row=>{
      const date=leafDate(row.dueAt);
      return <button type="button" key={row.id} onClick={()=>pick({id:row.id,row},"axis")}>
        <time dateTime={row.dueAt}>{date&&date.day+". "+date.month+"."}</time><span>{row.title}</span>
      </button>;
    })}</div>:null}:undefined;
  if (words === null) return null;
  return (
    <ListWordsContext.Provider value={words.list}>
    <PanelWordsContext.Provider value={words.panel}>
    <LookPage plain arrange={(header,tasks)=><DeskParts sections={sections} header={header} timeline={emptyAxis || tab === "draft" || options.strip === "Sakrij" && !fullCalendar || now === null || instead !== undefined ? null : strip ? calendar : <Timeline rows={withoutDone(rows, noDone).rows} now={now} picked={chosen?.id ?? null} centerOn={firstItem?.id} onPick={(row) => pick({ id: row.id, row }, "axis")} />} tasks={tasks}/>} title={<><span className={view.title} data-compact={compactDesk || undefined}>{m.heading}</span>
      <span className={view.phoneDate} aria-hidden="true" data-date={now === null ? m.schedule : m.today(now)} /></>}
      sub={now === null ? null : m.today(now)} actions={(
      <>
        {!canvas&&search}
        {canCustomize && !active.quick && <button className={view.appearance} type="button" aria-label={m.appearance} title={m.appearance}
          data-quick-launch="" onClick={event => {
            if (event.currentTarget.dispatchEvent(new CustomEvent("ductura:quick-appearance", { bubbles: true, cancelable: true })))
              window.dispatchEvent(new Event("ductura:appearance"));
          }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M3 7h5m5 0h8M3 17h9m5 0h4"/><circle cx="10.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/>
          </svg>
        </button>}
        {instead === undefined && rows.length > 0 && <div className={view.reviews}><ReviewIndex base={base} rows={rows}/></div>}
        {canStart ? <a className={styles.go} href={skicaHref(base, NEW_SKICA)}>{m.newWork}<ChosenMark slot="create">{ICONS.arrow}</ChosenMark></a> : null}
      </>
    )}>
      <Suspense fallback={null}><Guide /></Suspense>

      {onRetryStates === undefined ? null : <div className={styles.notice}><LoadAlert body={m.unknownNotice} retry={{ label: m.retry, onRetry: onRetryStates }} /></div>}
      {skice.problem === null ? null : <p className={styles.notice} role="alert">{skice.problem}</p>}

      {hasList ? (
        <>
        {!canvas&&filters}
        <div ref={resultsBox} data-quick-position={active.quick} data-paper-size={tab === "draft" ? undefined : active.paper} data-task-tab={tab} data-expanded={split&&expanded&&!!chosen||undefined} data-tile={active.tile} data-spacing={active.size} data-view={active.mode} data-inline={inline || undefined} data-task-layout={inline ? "phone" : side} data-block-width={canvas?undefined:sizes?.tasks} style={{"--task-table-columns": layout.tracks, gridTemplateColumns: divider ? tracks : undefined, minHeight: preview && previewHeight ? previewHeight : undefined, width: !canvas && sizes?.tasks ? "max(min(100%,800px),"+sizes.tasks+"%)" : undefined} as CSSProperties} data-list-width={width} data-list-height={height} data-list-grid={grid || undefined} className={replaced ? undefined : styles.desk + " " + view.desk + " " + deskMetrics}>
          <section className={styles.list} aria-labelledby="mz-popis"
            onTouchStart={event => {
              const point = event.touches[0];
              const inside = (event.target as Element).closest("input,textarea,select,dialog,[role=dialog],[role=separator],#mz-zadatak");
              tabSwipe.current = !arrange && !inside && event.touches.length === 1 && point &&
                point.clientX > 25 && point.clientX < window.innerWidth - 25 ? { x: point.clientX, y: point.clientY } : null;
            }}
            onTouchCancel={() => { tabSwipe.current = null; }}
            onTouchEnd={event => {
              const start = tabSwipe.current, point = event.changedTouches[0];
              tabSwipe.current = null;
              if (!start || !point || arrange) return;
              const delta = point.clientX - start.x;
              if (Math.abs(delta) <= Math.max(75, 2 * Math.abs(point.clientY - start.y))) return;
              const next = TABS[TABS.indexOf(tab) + (delta < 0 ? 1 : -1)];
              if (next) choose(next);
            }}>
            {divider && <ListDivider left={side === "left"} value={ratio} change={ratio => setOptions({ ...options, ratio })} />}
            {active.mode === "Tablica" && !replaced && shown.length > 0 &&
              <SortHeader order={layout.columns} tab={tab} value={active} change={next => { setOptions(next); fold([]); setPreview(null); }} />}
            <h2 id="mz-popis" className={styles.sr}>{m.list}</h2>

            {replaced ? null : arrange ? (
              <Arrange rows={open.flatMap((item) => ("row" in item ? [item.row] : []))} order={order} onOrder={keep} />
            ) : hidden !== null ? (
              <div className={styles.tools}><span className={styles.quiet}>{hidden}</span><button type="button" className={styles.go} onClick={() => toggleDone(false)}>{m.showDone}<ChosenMark slot="done">{ICONS.arrow}</ChosenMark></button></div>
            ) : (
              <div className={styles.items + " " + view.items} onKeyDown={keys}>
                {groups.map((group) => (
                  <Group key={group.heading} heading={group.heading} auto={groups.length === 1 && !active.group && (own || active.mode === "Mreža" || active.mode === "Tablica" || Boolean(active.sort))} count={group.items.length}
                    collapsed={folded.includes(group.heading)}
                    toggle={() => fold(old => old.includes(group.heading) ? old.filter(h => h !== group.heading) : [...old, group.heading])}>
                    {/* Beside the list the open task itself is the place to come back to, so only one element carries its key. */}
                    {group.items.map((item) => (
                      <li key={item.id} data-return-row={!inline && item.id === chosen?.id ? undefined : item.id} data-slot={"draft" in item ? "draft" : slots.get(item.row.course)} data-kind={"draft" in item ? "skica" : item.row.kind}>
                        <button type="button" className={styles.row} id={rowId(item.id)} aria-expanded={item.id === chosen?.id} aria-controls={item.id === chosen?.id ? PANEL : undefined} onClick={event => visitCard(item,event.currentTarget)}>
                          {active.mode === "Tablica" || active.mode === "Mreža" ? (
                            "draft" in item ? <DraftSummary layout={layout} draft={item.draft} table={active.mode === "Tablica"} /> :
                            active.mode === "Tablica" ? <TableRow order={layout.columns} row={item.row} /> : <CardContent fields={layout.fields} row={item.row} now={now!} />
                          ) : <RowText item={item} now={now!} fresh={fresh.has(item.id)} />}
                        </button>
                        {"row" in item && item.row.feedback === "new" && <Reading base={base} row={item.row} reader={reader} comments />}
                        {active.mode === "Mreža" && "row" in item && item.id !== chosen?.id &&
                          item.row.kind !== "predano" && <PersonalPlan row={item.row} now={now!} />}
                        {inline && item.id === chosen?.id ? panel : null}
                      </li>
                    ))}
                  </Group>
                ))}
                {shown.length > 0 || now === null ? null : tab !== "draft" && ((tab === "open" && onlyWeek) || active.course || active.instructor || active.type || active.range || active.deadline) && all.length > 0 ? (
                  <div className={styles.none}>
                    <p role="status">{active.deadline || active.range || active.type || active.course || active.instructor ? m.noneFiltered : m.noneThisWeek}</p>
                    <button type="button" className={styles.go} onClick={() => { if (tab === "open") filterWeek(false); setOptions({ ...options, course: "", instructor: "", type: "", deadline: "", range: "", date: "" }); }}>{m.showEvery}<ChosenMark slot="done">{ICONS.arrow}</ChosenMark></button>
                  </div>
                ) : (
                  <div className={styles.none}>
                    <p role="status">{tab === "draft" && noBlank && blanks > 0 && !searching ? skicaText.allHidden : searching ? (elsewhere === undefined ? m.noneFound : m.elsewhere.replace("{tab}", m.tabs[elsewhere])) : tab === "open" && rows.length > 0 && !checking ? m.allSent : m.none}</p>
                    {elsewhere === undefined ? null : <button type="button" className={styles.link} onClick={() => choose(elsewhere)}>{m.showMatches.replace("{count}", String(items[elsewhere].length))}</button>}
                  </div>
                )}
              </div>
            )}
          </section>
          {inline ? null : panel}
        </div></>
      ) : null}
      {instead !== undefined && (replaced || !hasList) ? <div className={styles.state}>{instead}</div> : null}
    </LookPage>
    </PanelWordsContext.Provider>
    </ListWordsContext.Provider>
  );
}

function Group({ heading, count, children, collapsed, toggle, auto }: { auto: boolean; heading: string; count: number; children: ReactNode; collapsed: boolean; toggle: () => void }) {
  const m = useListWords();
  return <><h3><button className={view.heading} data-auto={auto || undefined} data-count={count} type="button" aria-pressed={!collapsed}
    aria-label={m.showGroup.replace("{name}", heading).replace("{count}", String(count))} onClick={toggle}>{heading}</button></h3><ul hidden={collapsed}>{children}</ul></>;
}
