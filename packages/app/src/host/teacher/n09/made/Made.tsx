"use client";

// The page of the replay opens with how the work was made (Daniel 25. 12. 2026.): the columns of "Kako je rad nastao", under them
// the chapters each session worked on, and the way into the replay. The student and the teacher mount this same component.
import { useId, useMemo, useState, type ReactNode } from "react";

import { calendarWeeks, groupSessions } from "../../../shared/session-groups/groups";
import { duration } from "../../n10/model";
import type { DocumentNodeV3 } from "@/domain/document";
import PeriodWindow from "../../work-overview/PeriodWindow";
import SessionColumns from "../../work-overview/SessionColumns";
import { useMostColumns } from "../../work-overview/useMostColumns";
import { chapterHomes, chapterRows, type ChapterInput } from "../chapter-tracks";
import { KindIcon } from "../KindIcon";
import { lineageOf } from "../text-lineage";
import { ChapterGrid, type ChapterActions } from "./ChapterGrid";
import { chartColumns, gridRows, sessionColumns, type MadeInput } from "./grid";
import { madeMessages as m } from "./messages.hr";
import styles from "./Made.module.css";

export type MadeProps = MadeInput & ChapterActions & {
  /** The finished work, and the work around a change, for the chapters. */
  nodes: readonly DocumentNodeV3[]; blocksBefore: ChapterInput["blocksBefore"]; blocksAt: ChapterInput["blocksAt"];
  total: number;
  /** The place of the session the page stands at, or null before one is chosen. */
  chosen: number | null; onChoose: (place: number) => void;
  onPlaySession: (from: HTMLElement, place: number) => void;
  /** The way into the whole replay. */
  actions: ReactNode;
  toolbar?: ReactNode;
};

export function Made({ changes, spans, kinds, histories, sent, nodes, blocksBefore, blocksAt, total, chosen, onChoose, onPlaySession, actions, toolbar, ...chapter }: MadeProps) {
  const most = useMostColumns();
  const grouping = useId();
  const [weekly, setWeekly] = useState(false);
  const starts = useMemo(() => spans.map((s) => s.startedAt), [spans]);
  const periods = useMemo(() => weekly ? calendarWeeks(starts) : groupSessions(starts, most.sessions, most.periods), [starts, weekly, most]);
  const days = useMemo(() => groupSessions(starts, Infinity).groups, [starts]);
  const input = useMemo(() => ({ changes, spans, kinds, histories, sent }), [changes, spans, kinds, histories, sent]);
  const columns = useMemo(() => sessionColumns(input, days), [input, days]);
  const chart = useMemo(() => chartColumns(columns, periods), [columns, periods]);
  const chapterInput = useMemo<ChapterInput>(() => ({ nodes, changes, kinds, spans, histories, blocksBefore, blocksAt }), [nodes, changes, kinds, spans, histories, blocksBefore, blocksAt]);
  const homes = useMemo(() => chapterHomes(chapterInput), [chapterInput]);
  const rows = useMemo(() => gridRows(input, chapterRows(chapterInput, homes), homes.rowOf, periods.groups), [input, chapterInput, homes, periods]);
  const [open, setOpen] = useState<string | null>(null);
  // How much of the text stands follows the text of the whole record, so it is read once someone asks about a chapter.
  const asked = open !== null;
  const standing = useMemo(() => (asked ? chapterRows({ ...chapterInput, lineage: lineageOf(histories, total) }, homes) : []), [asked, chapterInput, histories, total, homes]);
  const [period, setPeriod] = useState<number | null>(null);

  const bySession = periods.unit === "session";
  const session = chosen === null ? null : columns[chosen] ?? null;
  const minutes = columns.reduce((n, c) => n + c.minutes, 0);
  // The period the shown session stands in, where the columns are periods.
  const column = chosen === null ? null : bySession ? chosen : periods.groups.findIndex((g) => g.sessions.includes(chosen));
  const figures = session !== null && (
    <div className={styles.session}>
      <h3>{m.session(session.number)}, {session.day}</h3>
      {session.minutes > 0 && <span>{duration(session.minutes)}</span>}
      <span>{m.changes(spans[session.index]!.last - spans[session.index]!.first + 1)}</span>
      <div>
        <button type="button" className="btn secondary" disabled={session.index === 0} aria-label={m.previous} title={m.previous} onClick={() => onChoose(session.index - 1)}>←</button>
        <button type="button" className="btn secondary" disabled={session.index === columns.length - 1} aria-label={m.next} title={m.next} onClick={() => onChoose(session.index + 1)}>→</button>
        <button type="button" className="btn secondary" onClick={(e) => onPlaySession(e.currentTarget, session.index)}><KindIcon name="play" size={14} />{m.playSession}</button>
      </div>
    </div>
  );
  return (
    <section className={`panel ${styles.card}`} aria-labelledby="rp-made" data-made="">
      <header className={styles.top}>
        <h2 id="rp-made">{m.title}</h2>
        <ul>
          <li>{m.days(new Set(days.map((d) => d.label)).size)}</li>
          <li>{m.sessions(spans.length)}</li>
          <li>{m.changes(total)}</li>
          {minutes > 0 && <li>{duration(minutes)}</li>}
        </ul>
        {actions}
      </header>
      <div className={styles.tools}>
        <div className={styles.switcher} role="group" aria-label="Prikaz zapisa">
          {["Sesije", "Tjedni"].map((label, index) => (
            <label key={label}>
              <input type="radio" name={grouping} checked={weekly === (index === 1)}
                onChange={() => { setPeriod(null); setWeekly(index === 1); }} />
              <span>{label}</span>
            </label>
          ))}
        </div>
        {toolbar}
      </div>
      <SessionColumns columns={chart} by="words" unit={periods.unit} chosen={bySession ? chosen : null} onChoose={bySession ? (place) => { if (place !== null) onChoose(place); } : setPeriod} length={duration}
        {...(rows.length === 0 ? {} : { under: (
          <ChapterGrid rows={rows} columns={chart} session={bySession} chosen={column} open={open} onToggle={(value) => setOpen(value === open ? null : value)}
            kept={standing.find((row) => row.value === open)?.kept ?? null} {...chapter} />
        ) })} />
      {period !== null && !bySession && periods.groups[period] && (
        <PeriodWindow groups={periods.groups} columns={columns} by="words" period={period} onPeriod={setPeriod} chosen={chosen} onChoose={(place) => { if (place !== null) onChoose(place); }} onClose={() => setPeriod(null)}>{figures}</PeriodWindow>
      )}
    </section>
  );
}
