"use client";

import { Checkbox, Details, LinkArrow } from "@ductura/ui";
import { type ComponentProps, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { ReplaySession } from "@/client/replay";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";

import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { eventMessages } from "./event.messages.hr";
import { kindTitle } from "./kinds";
import { RecordedDay } from "./RecordedDay";
import { StoryEvents } from "./StoryEvents";
import { storyOf, type StoryDay } from "./story-rows";
import { storyMessages as t } from "./story.messages.hr";
import css from "./Story.module.css";

type Jump = (button: HTMLButtonElement, first: number) => void;
type Picking = { has: (id: string) => boolean; toggle: (ids: string[], on: boolean) => void };
/** `keep` narrows the rows that are read out; what a row says is still decided from the whole day. */
type DayProps = { day: StoryDay; prose: boolean; onOpen?: Jump | undefined; pick?: Picking | undefined; keep?: ReadonlySet<string> | undefined };
type Props = {
  chronology?: Omit<ComponentProps<typeof StoryEvents>, "record" | "onOpen"> | undefined;
  onOpen?: Jump; player: Extract<ReplayPlayer, { ok: true }>; sessions: readonly ReplaySession[];
  /** The title of the work, for the printed page. */
  work?: string | null;
};

function ChangeLink({ first, last, prose, onOpen }: { first: number; last: number } & Pick<DayProps, "prose" | "onOpen">) {
  const label = prose ? t.changes(first, last) : t.range(first, last);
  if (!onOpen) return label;
  return <button type="button" className={css.jump} aria-label={t.jump(label, first, last)}
    onClick={event => onOpen(event.currentTarget, first)}>{label}</button>;
}

type ChangeRow = Extract<StoryDay["rows"][number], { row: "change" }>;
type Evidence = NonNullable<ChangeRow["evidence"]>;

const changeRows = (day: StoryDay) => day.rows.filter((row): row is ChangeRow => row.row === "change");
const countOf = (rows: readonly ChangeRow[]) => rows.reduce((n, row) => n + row.last - row.first + 1, 0);
const rowsOf = (day: StoryDay, keep: DayProps["keep"]) => (keep === undefined ? day.rows : day.rows.filter((row) => keep.has(row.id)));

/** Keep breaks within the selection or a whole day, and the report of any selected recovery step. */
function partOf(days: readonly StoryDay[], picked: ReadonlySet<string>): ReadonlySet<string> {
  const rows = days.flatMap((day) => {
    const whole = changeRows(day).every((row) => picked.has(row.id)) && changeRows(day).length > 0;
    return day.rows.map((row) => ({ row, whole }));
  });
  const chosen = rows.flatMap(({ row }, i) => (picked.has(row.id) ? [i] : []));
  if (chosen.length === 0) return new Set();
  const [from, to] = [chosen[0]!, chosen.at(-1)!];
  return new Set(rows.filter(({ row, whole }, i) => {
    if (row.row === "change") return picked.has(row.id);
    return whole || (i > from && i < to) || row.declaredFor?.some(id => picked.has(id));
  }).map(({ row }) => row.id));
}

/** The kind of evidence said once for the day: the only one its rows carry, when at least two carry it. A row without it says so. */
function dayEvidence(day: StoryDay): { kind: Evidence; missing: boolean } | "perRow" | null {
  // A browser report speaks for itself. A day label would also appear to describe the report.
  if (day.rows.some((row) => row.row === "gap" && row.declaredFor !== undefined)) return "perRow";
  const rows = day.rows.filter((row): row is ChangeRow => row.row === "change");
  const known = rows.flatMap((row) => (row.evidence ? [row.evidence] : []));
  if (known.length < 2 || known.some((kind) => kind !== known[0])) return null;
  return { kind: known[0]!, missing: known.length < rows.length };
}

/** What a row says of its evidence: nothing where the day already said it. */
const rowLevel = (row: ChangeRow, common: ReturnType<typeof dayEvidence>): string | null => {
  if (row.unshared) return eventMessages.level(row.unshared.levels);
  if (!row.evidence) return common ? t.noLevel : null;
  return common === null || common === "perRow" ? eventMessages.level(row.evidence) : null;
};

function DayLevel({ day }: { day: StoryDay }) {
  const common = dayEvidence(day);
  return common && common !== "perRow" && <p>{eventMessages.level(common.kind)}{common.missing && <> {t.unlessRow}</>}</p>;
}

// Read exactly the same rows as the table, including its grouped changes, excerpts and gaps.
function DayRows({ day, prose, onOpen, pick, keep }: DayProps) {
  if (!prose) return <><DayLevel day={day} /><DayTable day={day} onOpen={onOpen} pick={pick} keep={keep} /></>;
  const common = dayEvidence(day);
  return <div className={css.prose}><DayLevel day={day} />{rowsOf(day, keep).map((row) => {
    if (row.row === "gap") return <p key={row.id}>{row.text} {row.note}</p>;
    const text = <p key={row.id}>
      {!pick && <strong><ChangeLink first={row.first} last={row.last} prose onOpen={onOpen} /></strong>} {row.annotation ?? kindTitle(row.kind)}. {t.place(row)}.
      {rowLevel(row, common) !== null && <> {rowLevel(row, common)}</>}
      {row.removed !== "" && <> {t.removed} <q>{row.removed}</q></>}
      {row.inserted !== "" && <> {t.inserted} <q>{row.inserted}</q></>}
    </p>;
    return pick ? <div key={row.id} className={css.choice}><Checkbox label={t.changes(row.first, row.last)} checked={pick.has(row.id)} onChange={(e) => pick.toggle([row.id], e.currentTarget.checked)} />{text}</div> : text;
  })}</div>;
}

// The roles are written out because the narrow layout shows the rows as blocks, which would take them from a table.
function DayTable({ day, onOpen, pick, keep }: Omit<DayProps, "prose">) {
  const common = dayEvidence(day);
  return <div className={css.wrap}><table role="table" className={css.table} aria-label={day.date ?? t.noDate}>
    <thead role="rowgroup"><tr role="row">{[t.change, t.what, t.where, t.text].map((name) => <th key={name} role="columnheader" scope="col">{name}</th>)}</tr></thead>
    <tbody role="rowgroup">{rowsOf(day, keep).map((row) => row.row === "gap"
      ? <tr key={row.id} role="row"><td role="cell" colSpan={4}>{row.text}{row.note !== null && <> {row.note}</>}</td></tr>
      : <tr key={row.id} role="row">
        <th role="rowheader" scope="row">{pick
          ? <Checkbox label={t.range(row.first, row.last)} checked={pick.has(row.id)} onChange={(e) => pick.toggle([row.id], e.currentTarget.checked)} />
          : <ChangeLink first={row.first} last={row.last} prose={false} onOpen={onOpen} />}</th>
        <td role="cell">{row.annotation ?? kindTitle(row.kind)}{rowLevel(row, common) !== null && <> <small>{rowLevel(row, common)}</small></>}</td>
        <td role="cell">{t.place(row)}</td>
        <td role="cell">
          {row.removed !== "" && <p>{t.removed} <del>{row.removed}</del></p>}
          {row.inserted !== "" && <p>{t.inserted} <ins>{row.inserted}</ins></p>}
        </td>
      </tr>)}</tbody>
  </table></div>;
}

/** The only day of a work is open from the start: there is nothing to choose between. */
function Day({ day, prose, onOpen, pick, alone }: DayProps & { alone: boolean }) {
  const [open, setOpen] = useState(alone);
  const last = open && !pick ? day.rows.findLast(row => row.row === "change")?.last : undefined;
  const node = (
    <Details className={css.day} open={open} summary={t.day(day.date, day.changes, day.kinds)}
      onToggle={(e) => { e.stopPropagation(); setOpen(e.currentTarget.open); }}>
      {last !== undefined && day.date !== null && onOpen && (
        <button type="button" className={css.jump} onClick={(event) => onOpen(event.currentTarget, last)}>{day.overnight ? t.sessionEnd(day.date) : t.dayEnd(day.date)}</button>
      )}
      {open && <DayRows day={day} prose={prose} onOpen={onOpen} pick={pick} />}
    </Details>
  );
  if (!pick) return node;
  const ids = changeRows(day).map((row) => row.id);
  const chosen = ids.filter(pick.has).length;
  // "Some of the day" is a property of the input, with no attribute to write it as.
  const mixed = (host: HTMLDivElement | null) => { const box = host?.querySelector("input"); if (box) box.indeterminate = chosen > 0 && chosen < ids.length; };
  return <div className={css.picking}>
    <div ref={mixed}><Checkbox className={css.dayBox} label={t.pickDay(day.date)} disabled={ids.length === 0} checked={ids.length > 0 && chosen === ids.length} onChange={(e) => pick.toggle(ids, e.currentTarget.checked)} /></div>
    {node}
  </div>;
}

type Part = { keep: ReadonlySet<string>; chosen: number; all: number };

/** Every day at once, beside the page, for as long as the print window needs it. */
function Paper({ days, work, prose, onDone, part }: { prose: boolean; days: readonly StoryDay[]; work: string | null; onDone: () => void; /** When only a part is printed. */ part?: Part | undefined }) {
  useEffect(() => {
    window.addEventListener("afterprint", onDone);
    window.print();
    return () => window.removeEventListener("afterprint", onDone);
  }, [onDone]);
  return createPortal(<div className={css.paper} data-story-paper="">
    <h1>{prose ? t.proseTitle : t.title}{part && t.partTitle}</h1>
    {work !== null && <p>{work}</p>}
    {part && <p><strong>{t.partNote(part.chosen, part.all)}</strong></p>}
    <p>{t.lead}</p>
    <p>{t.limit}</p>
    {days.map((day, i) => {
      if (part && rowsOf(day, part.keep).length === 0) return null;
      const title = part ? t.partDay(day.date, countOf(changeRows(day).filter((row) => part.keep.has(row.id))), day.changes) : t.day(day.date, day.changes, day.kinds);
      return <section key={i}><h2>{title}</h2><DayRows day={day} prose={prose} keep={part?.keep} /></section>;
    })}
    <RecordLimits open />
  </div>, document.body);
}

function Days({ player, sessions, work = null, onOpen, chronology }: Props) {
  const [prose, setProse] = useState(false);
  const days = useMemo(() => storyOf(player, sessions), [player, sessions]);
  // Counted, not switched: where `afterprint` never comes, the next press still prints.
  const [printing, setPrinting] = useState<{
    serial: number; of: typeof player; days: typeof days; work: typeof work; prose: boolean; picked: ReadonlySet<string> | null;
  } | null>(null);
  // Row ids repeat from record to record, so a choice belongs to the record it was made in.
  const [choice, setChoice] = useState<{ of: typeof player; ids: ReadonlySet<string> } | null>(null);
  const picked = choice?.of === player ? choice.ids : null;
  const pick: Picking | undefined = picked === null ? undefined : {
    has: (id) => picked.has(id),
    toggle: (ids, on) => setChoice((old) => {
      const next = new Set(old?.ids);
      for (const id of ids) if (on) next.add(id); else next.delete(id);
      return { of: player, ids: next };
    }),
  };
  const all = countOf(days.flatMap(changeRows));
  const chosen = countOf(days.flatMap(changeRows).filter((row) => picked?.has(row.id)));
  // A non-blocking print can outlive its selection. Never re-render the
  // pending sheet with a wider choice, a new title or another record.
  const print = () => setPrinting(old => ({ serial: (old?.serial ?? 0) + 1, of: player, days, work, prose, picked }));
  const current = printing?.of === player && printing.days === days && printing.work === work &&
    printing.prose === prose && printing.picked === picked;
  const [done] = useState(() => () => setPrinting(null));
  useEffect(() => {
    if (printing && !current) done();
  }, [printing, current, done]);
  return <div className={css.days}>
    <p>{t.lead}</p>
    <p>{t.limit}</p>
    {picked === null && onOpen && <RecordedDay player={player} sessions={sessions} onOpen={onOpen} />}
    <div className={css.tools}>
      {days.length > 0 && <Checkbox label={t.prose} checked={prose} onChange={(e) => setProse(e.currentTarget.checked)} />}
      <span className={css.actions}>
        {/* One button for both ways, so the keyboard stays where it was. */}
        {all > 0 && <button type="button" className={css.print} onClick={() => setChoice(picked === null ? { of: player, ids: new Set() } : null)}>{picked === null ? t.printPart : t.cancel}</button>}
        {picked === null && <button type="button" className={css.print} onClick={print}>{t.print}<LinkArrow /></button>}
      </span>
    </div>
    {picked !== null && <div className={css.bar}>
      <p role="status">{chosen === 0 ? t.pickHint : t.picked(chosen, all)}</p>
      <button type="button" className={css.print} disabled={chosen === 0} onClick={print}>{t.printPicked}<LinkArrow /></button>
    </div>}
    {days.map((day, i) => <Day key={i} day={day} alone={days.length === 1} prose={prose} onOpen={onOpen} pick={pick} />)}
    {picked === null && chronology && onOpen && <StoryEvents {...chronology} record={player} onOpen={onOpen} />}
    {current && <Paper key={printing.serial} days={days} part={picked === null ? undefined : { keep: partOf(days, picked), chosen, all }} prose={prose} work={work} onDone={done} />}
  </div>;
}

// The native toggle event can arrive after the next Tab. Follow the open
// attribute before the next key, without interrupting the closing animation.
function followStoryOpen(body: HTMLDivElement | null) {
  const details = body?.closest("details");
  if (!body || !details) return;
  const sync = () => { body.inert = !details.open; };
  sync();
  const observer = new MutationObserver(sync);
  observer.observe(details, { attributes: true, attributeFilter: ["open"] });
  return () => observer.disconnect();
}

/** Closed until asked for; the record is read into text only then. */
export function Story({ children, ...props }: Props & { children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Details summary={t.title} data-replay-story="" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <div ref={followStoryOpen} className={css.storyBody}>
        {open && <Days {...props} />}
        {children}
      </div>
    </Details>
  );
}
