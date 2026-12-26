"use client";

// The page of the replay opens with how the work was made (Daniel 25. 12. 2026.): the columns of "Kako je rad nastao", under them
// the chapters each session worked on, and the way into the replay. The student and the teacher mount this same component.
import { useId, useMemo, useState, type ReactNode } from "react";

import { calendarWeeks, groupSessions } from "../../../shared/session-groups/groups";
import { duration } from "../../n10/model";
import type { DocumentNodeV3 } from "@/domain/document";
import type { Column } from "../../work-overview/columns";
import { EventIcon } from "../../work-overview/EventIcon";
import palette from "../../work-overview/kinds.module.css";
import { overviewMessages as overview } from "../../work-overview/messages.hr";
import { MIX_KINDS } from "../../work-overview/session-mix";
import PeriodWindow from "../../work-overview/PeriodWindow";
import SessionColumns from "../../work-overview/SessionColumns";
import { useMostColumns } from "../../work-overview/useMostColumns";
import { chapterHomes, chapterRows, type ChapterInput } from "../chapter-tracks";
import { KindIcon } from "../KindIcon";
import { lineageOf } from "../text-lineage";
import { ChapterGrid, type ChapterActions } from "./ChapterGrid";
import { chartColumns, gridRows, sessionColumns, type MadeInput } from "./grid";
import { madeMessages as m } from "./messages.hr";
import { useThreads } from "./SessionContext";
import styles from "./Made.module.css";

/** The key describes the whole chart, even while one session is selected. */
function ChartLegend({ columns }: { columns: readonly Column[] }) {
  const icons = { type: "type", replace: "replace", suggestion: "suggestion", paste: "paste", other: "add" } as const;
  const kinds = MIX_KINDS.filter((kind) => columns.some((c) => c.parts?.some((part) => part.kind === kind)));
  const removed = columns.some((c) => c.removed > 0);
  const events = [...new Set(columns.flatMap((c) => c.events))].filter((kind) => kind !== "paste" || !kinds.includes("paste"));
  if (!kinds.length && !removed && !events.length) return null;
  return (
    <ul className={`${styles.legend} ${palette.kinds}`}>
      {kinds.map((kind) => <li key={kind} data-kind={kind} title={kind === "other" ? overview.otherTitle : undefined}>
        <KindIcon name={icons[kind]} size={16} />{overview.kind[kind]}
      </li>)}
      {removed && <li data-kind="removed"><KindIcon name="delete" size={16} />{overview.removed}</li>}
      {events.map((kind) => <li key={kind} data-kind={kind}><EventIcon kind={kind} />{overview.events[kind]}</li>)}
    </ul>
  );
}

export type MadeProps = MadeInput & ChapterActions & {
  /** The finished work, and the work around a change, for the chapters. */
  nodes: readonly DocumentNodeV3[]; blocksBefore: ChapterInput["blocksBefore"]; blocksAt: ChapterInput["blocksAt"];
  total: number; sourceCounts: readonly number[];
  /** The place of the session the page stands at, or null before one is chosen. */
  chosen: number | null; onChoose: (place: number) => void;
  onPlaySession: (from: HTMLElement, place: number) => void;
  /** The way into the whole replay. */
  actions: ReactNode;
  toolbar?: ReactNode;
};

export function Made({ sourceCounts, changes, spans, kinds, histories, sent, nodes, blocksBefore, blocksAt, total, chosen, onChoose, onPlaySession, actions, toolbar, ...chapter }: MadeProps) {
  const threads = useThreads();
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

  const mentorCounts = useMemo(() => periods.groups.map(group => group.sessions.reduce((sum, i) => sum +
    (threads instanceof Map ? threads.get(spans[i]!.number)?.filter(t => t.comments[0]?.role === "teacher").length ?? 0 : 0), 0)), [periods, threads, spans]);
  const addedSources = useMemo(() => periods.groups.map(group => group.sessions.reduce((sum, i) => sum + (sourceCounts[i] ?? 0), 0)), [periods, sourceCounts]);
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
          <li className={minutes > 0 ? "visually-hidden" : undefined}>{m.changes(total)}</li>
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
      <div className={styles.chart}>
        <SessionColumns columns={chart} by="words" unit={periods.unit} chosen={bySession ? chosen : null} onChoose={bySession ? (place) => { if (place !== null) onChoose(place); } : setPeriod} length={duration}
          {...(rows.length === 0 ? {} : { under: (
            <>
            <ChapterGrid rows={rows} columns={chart} session={bySession} chosen={column} open={open} onToggle={(value) => setOpen(value === open ? null : value)}
              kept={standing.find((row) => row.value === open)?.kept ?? null} {...chapter} />
            {chart.some(c => c.events.some(e => e === "review" || e === "submitted" || e === "import" || e === "restore")) && (
              <div className={styles.events} style={{ gridTemplateColumns: `var(--lead) repeat(${chart.length}, minmax(24px, 1fr))` }}>
                <span>Predaje i uvoz</span>
                {chart.map(c => {
                  const event = c.events.find(e => e === "submitted" || e === "review" || e === "import" || e === "restore");
                  return <div key={c.index} data-chosen={c.index === column || undefined}>
                    {event && <button type="button" aria-label={overview.events[event] + ", " + c.label}
                      onClick={() => bySession ? onChoose(c.index) : setPeriod(c.index)}><EventIcon kind={event} /></button>}
                  </div>;
                })}
              </div>
            )}
            {([["Komentari mentora", mentorCounts], ["Dodani izvori", addedSources]] as const).map(([name, counts]) => counts.some(Boolean) && (
              <div key={name} className={styles.events} style={{ gridTemplateColumns: `var(--lead) repeat(${chart.length}, minmax(24px, 1fr))` }}>
                <span>{name}</span>
                {chart.map((c, i) => <div key={c.index} data-chosen={c.index === column || undefined}>
                  {!!counts[i] && <button type="button" className={styles.amount} aria-label={`${name}, ${c.label}, ${counts[i]}`}
                    onClick={() => bySession ? onChoose(c.index) : setPeriod(c.index)}>{counts[i]}</button>}
                </div>)}
              </div>
            ))}
            </>
          ) })} />
      </div>
      <ChartLegend columns={columns} />
      {period !== null && !bySession && periods.groups[period] && (
        <PeriodWindow groups={periods.groups} columns={columns} by="words" period={period} onPeriod={setPeriod} chosen={chosen} onChoose={(place) => { if (place !== null) onChoose(place); }} onClose={() => setPeriod(null)}>{figures}</PeriodWindow>
      )}
    </section>
  );
}
