"use client";

import { Button, Checkbox, Details } from "@ductura/ui";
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

// Read exactly the same rows as the table, including its grouped changes, excerpts and gaps.
function DayRows({ day, prose, onOpen }: DayProps) {
  if (!prose) return <DayTable day={day} onOpen={onOpen} />;
  return <div className={css.prose}>{day.rows.map((row) => row.row === "gap"
    ? <p key={row.id}>{row.text} {row.note}</p>
    : <p key={row.id}>
      <strong><ChangeLink first={row.first} last={row.last} prose onOpen={onOpen} /></strong> {row.annotation ?? kindTitle(row.kind)}. {t.place(row)}.
      {row.evidence && <> {eventMessages.level(row.evidence)}</>}
      {row.removed !== "" && <> {t.removed} <q>{row.removed}</q></>}
      {row.inserted !== "" && <> {t.inserted} <q>{row.inserted}</q></>}
    </p>)}</div>;
}

// The roles are written out because the narrow layout shows the rows as blocks, which would take them from a table.
function DayTable({ day, onOpen }: Omit<DayProps, "prose">) {
  return <div className={css.wrap}><table role="table" className={css.table} aria-label={day.date ?? t.noDate}>
    <thead role="rowgroup"><tr role="row">{[t.change, t.what, t.where, t.text].map((name) => <th key={name} role="columnheader" scope="col">{name}</th>)}</tr></thead>
    <tbody role="rowgroup">{day.rows.map((row) => row.row === "gap"
      ? <tr key={row.id} role="row"><td role="cell" colSpan={4}>{row.text}{row.note !== null && <> {row.note}</>}</td></tr>
      : <tr key={row.id} role="row">
        <th role="rowheader" scope="row"><ChangeLink first={row.first} last={row.last} prose={false} onOpen={onOpen} /></th>
        <td role="cell">{row.annotation ?? kindTitle(row.kind)}{row.evidence && <> <small>{eventMessages.level(row.evidence)}</small></>}</td>
        <td role="cell">{t.place(row)}</td>
        <td role="cell">
          {row.removed !== "" && <p>{t.removed} <del>{row.removed}</del></p>}
          {row.inserted !== "" && <p>{t.inserted} <ins>{row.inserted}</ins></p>}
        </td>
      </tr>)}</tbody>
  </table></div>;
}

function Day({ day, prose, onOpen }: DayProps) {
  const [open, setOpen] = useState(false);
  return <Details summary={t.day(day.date, day.changes, day.kinds)} onToggle={(e) => { e.stopPropagation(); setOpen(e.currentTarget.open); }}>{open && <DayRows day={day} prose={prose} onOpen={onOpen} />}</Details>;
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
    {days.map((day, i) => <Day key={i} day={day} prose={prose} onOpen={onOpen} />)}
    {days.length > 0 && <Checkbox label={t.prose} checked={prose} onChange={(e) => setProse(e.currentTarget.checked)} />}
    <div><Button tone="secondary" onClick={() => setPrinting((n) => n + 1)}>{t.print}</Button></div>
    {printing > 0 && <Paper key={printing} days={days} prose={prose} work={work} onDone={done} />}
  </div>;
}

/** Closed until asked for; the record is read into text only then. */
export function Story({ children, ...props }: Props & { children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <Details summary={t.title} data-replay-story="" onToggle={(e) => setOpen(e.currentTarget.open)}>{open && <Days {...props} />}{children}</Details>;
}
