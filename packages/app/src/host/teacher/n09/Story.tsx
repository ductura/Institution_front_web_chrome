"use client";

import { Button, Details } from "@ductura/ui";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { ReplaySession } from "@/client/replay";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";

import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { kindTitle } from "./kinds";
import { storyOf, type StoryDay } from "./story-rows";
import { storyMessages as t } from "./story.messages.hr";
import css from "./Story.module.css";

type Props = { player: Extract<ReplayPlayer, { ok: true }>; sessions: readonly ReplaySession[]; /** The title of the work, for the printed page. */ work?: string | null };

// The roles are written out because the narrow layout shows the rows as blocks, which would take them from a table.
function DayTable({ day }: { day: StoryDay }) {
  return <div className={css.wrap}><table role="table" className={css.table} aria-label={day.date ?? t.noDate}>
    <thead role="rowgroup"><tr role="row">{[t.change, t.what, t.where, t.text].map((name) => <th key={name} role="columnheader" scope="col">{name}</th>)}</tr></thead>
    <tbody role="rowgroup">{day.rows.map((row) => row.row === "gap"
      ? <tr key={row.id} role="row"><td role="cell" colSpan={4}>{row.text}{row.note !== null && <> {row.note}</>}</td></tr>
      : <tr key={row.id} role="row">
        <th role="rowheader" scope="row">{t.range(row.first, row.last)}</th>
        <td role="cell">{row.annotation ?? kindTitle(row.kind)}</td>
        <td role="cell">{t.place(row)}</td>
        <td role="cell">
          {row.removed !== "" && <p>{t.removed} <del>{row.removed}</del></p>}
          {row.inserted !== "" && <p>{t.inserted} <ins>{row.inserted}</ins></p>}
        </td>
      </tr>)}</tbody>
  </table></div>;
}

function Day({ day }: { day: StoryDay }) {
  const [open, setOpen] = useState(false);
  return <Details summary={t.day(day.date, day.changes, day.kinds)} onToggle={(e) => { e.stopPropagation(); setOpen(e.currentTarget.open); }}>{open && <DayTable day={day} />}</Details>;
}

/** Every day at once, beside the page, for as long as the print window needs it. */
function Paper({ days, work, onDone }: { days: readonly StoryDay[]; work: string | null; onDone: () => void }) {
  useEffect(() => {
    window.addEventListener("afterprint", onDone);
    window.print();
    return () => window.removeEventListener("afterprint", onDone);
  }, [onDone]);
  return createPortal(<div className={css.paper} data-story-paper="">
    <h1>{t.title}</h1>
    {work !== null && <p>{work}</p>}
    <p>{t.lead}</p>
    {days.map((day, i) => <section key={i}><h2>{t.day(day.date, day.changes, day.kinds)}</h2><DayTable day={day} /></section>)}
    <RecordLimits open />
  </div>, document.body);
}

function Days({ player, sessions, work = null }: Props) {
  const days = useMemo(() => storyOf(player, sessions), [player, sessions]);
  // Counted, not switched: where `afterprint` never comes, the next press still prints.
  const [printing, setPrinting] = useState(0);
  const [done] = useState(() => () => setPrinting(0));
  return <div className={css.days}>
    <p>{t.lead}</p>
    {days.map((day, i) => <Day key={i} day={day} />)}
    <div><Button tone="secondary" onClick={() => setPrinting((n) => n + 1)}>{t.print}</Button></div>
    {printing > 0 && <Paper key={printing} days={days} work={work} onDone={done} />}
  </div>;
}

/** Closed until asked for; the record is read into text only then. */
export function Story({ children, ...props }: Props & { children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <Details summary={t.title} data-replay-story="" onToggle={(e) => setOpen(e.currentTarget.open)}>{open && <Days {...props} />}{children}</Details>;
}
