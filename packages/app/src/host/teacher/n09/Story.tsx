"use client";

import { Checkbox, Details, LinkArrow } from "@ductura/ui";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { ReplaySession } from "@/client/replay";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";

import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { eventMessages } from "./event.messages.hr";
import { kindTitle } from "./kinds";
import { storyOf, type StoryDay } from "./story-rows";
import { storyMessages as t } from "./story.messages.hr";
import css from "./Story.module.css";

type Jump = (button: HTMLButtonElement, first: number) => void;
type DayProps = { day: StoryDay; prose: boolean; onOpen?: Jump | undefined };
type Props = { onOpen?: Jump; player: Extract<ReplayPlayer, { ok: true }>; sessions: readonly ReplaySession[]; /** The title of the work, for the printed page. */ work?: string | null };

function ChangeLink({ first, last, prose, onOpen }: { first: number; last: number } & Pick<DayProps, "prose" | "onOpen">) {
  const label = prose ? t.changes(first, last) : t.range(first, last);
  if (!onOpen) return label;
  return <button type="button" className={css.jump} aria-label={t.jump(label, first, last)}
    onClick={event => onOpen(event.currentTarget, first)}>{label}</button>;
}

type ChangeRow = Extract<StoryDay["rows"][number], { row: "change" }>;
type Evidence = NonNullable<ChangeRow["evidence"]>;

/** The kind of evidence said once for the day: the only one its rows carry, when at least two carry it. A row without it says so. */
function dayEvidence(day: StoryDay): { kind: Evidence; missing: boolean } | null {
  const rows = day.rows.filter((row): row is ChangeRow => row.row === "change");
  const known = rows.flatMap((row) => (row.evidence ? [row.evidence] : []));
  if (known.length < 2 || known.some((kind) => kind !== known[0])) return null;
  return { kind: known[0]!, missing: known.length < rows.length };
}

/** What a row says of its evidence: nothing where the day already said it. */
const rowLevel = (row: ChangeRow, common: ReturnType<typeof dayEvidence>): string | null =>
  common === null ? (row.evidence ? eventMessages.level(row.evidence) : null) : row.evidence ? null : t.noLevel;

function DayLevel({ day }: { day: StoryDay }) {
  const common = dayEvidence(day);
  return common && <p>{eventMessages.level(common.kind)}{common.missing && <> {t.unlessRow}</>}</p>;
}

// Read exactly the same rows as the table, including its grouped changes, excerpts and gaps.
function DayRows({ day, prose, onOpen }: DayProps) {
  if (!prose) return <><DayLevel day={day} /><DayTable day={day} onOpen={onOpen} /></>;
  const common = dayEvidence(day);
  return <div className={css.prose}><DayLevel day={day} />{day.rows.map((row) => row.row === "gap"
    ? <p key={row.id}>{row.text} {row.note}</p>
    : <p key={row.id}>
      <strong><ChangeLink first={row.first} last={row.last} prose onOpen={onOpen} /></strong> {row.annotation ?? kindTitle(row.kind)}. {t.place(row)}.
      {rowLevel(row, common) !== null && <> {rowLevel(row, common)}</>}
      {row.removed !== "" && <> {t.removed} <q>{row.removed}</q></>}
      {row.inserted !== "" && <> {t.inserted} <q>{row.inserted}</q></>}
    </p>)}</div>;
}

// The roles are written out because the narrow layout shows the rows as blocks, which would take them from a table.
function DayTable({ day, onOpen }: Omit<DayProps, "prose">) {
  const common = dayEvidence(day);
  return <div className={css.wrap}><table role="table" className={css.table} aria-label={day.date ?? t.noDate}>
    <thead role="rowgroup"><tr role="row">{[t.change, t.what, t.where, t.text].map((name) => <th key={name} role="columnheader" scope="col">{name}</th>)}</tr></thead>
    <tbody role="rowgroup">{day.rows.map((row) => row.row === "gap"
      ? <tr key={row.id} role="row"><td role="cell" colSpan={4}>{row.text}{row.note !== null && <> {row.note}</>}</td></tr>
      : <tr key={row.id} role="row">
        <th role="rowheader" scope="row"><ChangeLink first={row.first} last={row.last} prose={false} onOpen={onOpen} /></th>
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
function Day({ day, prose, onOpen, alone }: DayProps & { alone: boolean }) {
  const [open, setOpen] = useState(alone);
  return <Details className={css.day} open={open} summary={t.day(day.date, day.changes, day.kinds)} onToggle={(e) => { e.stopPropagation(); setOpen(e.currentTarget.open); }}>{open && <DayRows day={day} prose={prose} onOpen={onOpen} />}</Details>;
}

/** Every day at once, beside the page, for as long as the print window needs it. */
function Paper({ days, work, prose, onDone }: { prose: boolean; days: readonly StoryDay[]; work: string | null; onDone: () => void }) {
  useEffect(() => {
    window.addEventListener("afterprint", onDone);
    window.print();
    return () => window.removeEventListener("afterprint", onDone);
  }, [onDone]);
  return createPortal(<div className={css.paper} data-story-paper="">
    <h1>{prose ? t.proseTitle : t.title}</h1>
    {work !== null && <p>{work}</p>}
    <p>{t.lead}</p>
    <p>{t.limit}</p>
    {days.map((day, i) => <section key={i}><h2>{t.day(day.date, day.changes, day.kinds)}</h2><DayRows day={day} prose={prose} /></section>)}
    <RecordLimits open />
  </div>, document.body);
}

function Days({ player, sessions, work = null, onOpen }: Props) {
  const [prose, setProse] = useState(false);
  const days = useMemo(() => storyOf(player, sessions), [player, sessions]);
  // Counted, not switched: where `afterprint` never comes, the next press still prints.
  const [printing, setPrinting] = useState(0);
  const [done] = useState(() => () => setPrinting(0));
  return <div className={css.days}>
    <p>{t.lead}</p>
    <p>{t.limit}</p>
    <div className={css.tools}>
      {days.length > 0 && <Checkbox label={t.prose} checked={prose} onChange={(e) => setProse(e.currentTarget.checked)} />}
      <button type="button" className={css.print} onClick={() => setPrinting((n) => n + 1)}>{t.print}<LinkArrow /></button>
    </div>
    {days.map((day, i) => <Day key={i} day={day} alone={days.length === 1} prose={prose} onOpen={onOpen} />)}
    {printing > 0 && <Paper key={printing} days={days} prose={prose} work={work} onDone={done} />}
  </div>;
}

/** R-24: the story for a phone, one row that opens into the days. */
export function StoryBrief({ player, sessions, title, onOpen, children }: Pick<Props, "player" | "sessions"> & { title: string; onOpen: Jump; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const days = useMemo(() => storyOf(player, sessions), [player, sessions]);
  const first = days[0];
  if (!first) return null;
  const summary = days.length === 1 ? t.day(first.date, first.changes, first.kinds) : t.span(first.date, days.at(-1)!.date, days.length);
  return <details className={css.brief} onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}>
    <summary><span><strong>{title}</strong><small>{summary}</small></span></summary>
    {open && <>
      <p>{t.limit}</p>
      {days.length === 1 ? <DayRows day={first} prose onOpen={onOpen} />
        : days.map((day, i) => <Day key={i} day={day} alone={false} prose onOpen={onOpen} />)}
      {children}
    </>}
  </details>;
}

/** Closed until asked for; the record is read into text only then. */
export function Story({ children, ...props }: Props & { children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <Details summary={t.title} data-replay-story="" onToggle={(e) => setOpen(e.currentTarget.open)}>{open && <Days {...props} />}{children}</Details>;
}
