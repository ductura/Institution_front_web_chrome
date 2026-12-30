"use client";

// The page of the replay opens with how the work was made (Daniel 25. 12. 2026.): the columns of "Kako je rad nastao", under them
// the chapters each session worked on, and the way into the replay. The student and the teacher mount this same component.
import { useId, useMemo, useState, type ReactNode } from "react";

import { calendarWeeks, groupSessions } from "../../../shared/session-groups/groups";
import { duration } from "../../n10/model";
import type { DocumentNodeV3 } from "@/domain/document";
import type { Column, EventKind } from "../../work-overview/columns";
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
import { SessionReadings, type Readings } from "./SessionReadings";
import { activityDays, chartColumns, gridRows, sessionColumns, type MadeInput } from "./grid";
import { madeMessages as m } from "./messages.hr";
import { useThreads } from "./SessionContext";
import styles from "./Made.module.css";

const DELIVERY_KINDS: ReadonlySet<EventKind> = new Set(["import", "review", "submitted"]);

/** The key describes the whole chart, even while one session is selected. */
function ChartLegend({ columns }: { columns: readonly Column[] }) {
  const icons = { type: "type", replace: "replace", suggestion: "suggestion", paste: "paste", other: "add" } as const;
  const kinds = MIX_KINDS.filter((kind) => columns.some((c) => c.parts?.some((part) => part.kind === kind)));
  const removed = columns.some((c) => c.removed > 0);
  const imported = columns.some((c) => c.events.includes("import"));
  if (!kinds.length && !removed && !imported) return null;
  return (
    <ul className={`${styles.legend} ${palette.kinds}`}>
      {kinds.map((kind) => <li key={kind} data-kind={kind} title={kind === "other" ? overview.otherTitle : undefined}>
        <KindIcon name={icons[kind]} size={16} />{overview.kind[kind]}
      </li>)}
      {removed && <li data-kind="removed"><KindIcon name="delete" size={16} />{overview.removed}</li>}
      {imported && <li data-kind="import"><EventIcon kind="import" />{overview.events.import}</li>}
    </ul>
  );
}

export type MadeProps = MadeInput & ChapterActions & {
  showPhases?: boolean;
  readings?: Readings | undefined;
  /** The finished work, and the work around a change, for the chapters. */
  nodes: readonly DocumentNodeV3[]; blocksBefore: ChapterInput["blocksBefore"]; blocksAt: ChapterInput["blocksAt"];
  total: number; sourceCounts: readonly ReadonlySet<string>[]; sourceHistory: ReactNode;
  /** The place of the session the page stands at, or null before one is chosen. */
  chosen: number | null; onChoose: (place: number) => void;
  onPlaySession: (from: HTMLElement, place: number) => void;
  /** The way into the whole replay. */
  actions: ReactNode;
  toolbar?: ReactNode;
};

export function Made({ readings, showPhases, sourceCounts, sourceHistory, changes, spans, kinds, histories, sent, nodes, blocksBefore, blocksAt, total, chosen, onChoose, onPlaySession, actions, toolbar, ...chapter }: MadeProps) {
  const threads = useThreads();
  const most = useMostColumns();
  const grouping = useId();
  const [weekly, setWeekly] = useState(() => typeof matchMedia === "function" && matchMedia("(max-width: 720px)").matches);
  const starts = useMemo(() => spans.map((s) => s.startedAt), [spans]);
  const periods = useMemo(() => weekly ? calendarWeeks(starts) : groupSessions(starts, most.sessions, most.periods), [starts, weekly, most]);
  const days = useMemo(() => groupSessions(starts, Infinity).groups, [starts]);
  const dayCounts = useMemo(() => activityDays(spans), [spans]);
  const input = useMemo(() => ({ changes, spans, kinds, histories, sent }), [changes, spans, kinds, histories, sent]);
  const columns = useMemo(() => sessionColumns(input, days), [input, days]);
  const chart = useMemo(() => chartColumns(columns, periods), [columns, periods]);
  const plot = useMemo(() => chart.map((c) => ({
    ...c,
    events: c.events.filter((event) => !DELIVERY_KINDS.has(event)),
    counts: c.counts.filter((_, i) => !DELIVERY_KINDS.has(c.events[i]!)),
  })), [chart]);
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
  const addedSources = useMemo(() => periods.groups.map(group => new Set(group.sessions.flatMap(i => [...(sourceCounts[i] ?? [])])).size), [periods, sourceCounts]);
  const deliveries = chart.some((c) => c.events.some((event) => DELIVERY_KINDS.has(event)));
  const countRows = ([["Komentari mentora", mentorCounts], ["Dodani izvori", addedSources]] as const).filter(([, counts]) => counts.some(Boolean));
  const under = rows.length > 0 || deliveries || countRows.length > 0;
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
        <h2 id="rp-made" className="visually-hidden">{m.title}</h2>
        <ul>
          <li title={minutes > 0 ? `${m.days(dayCounts.active)} sa sesijama` : undefined}>{m.days(minutes > 0 ? dayCounts.elapsed : dayCounts.active)}</li>
          <li>{m.sessions(spans.length)}</li>
          <li className={minutes > 0 ? "visually-hidden" : undefined}>{m.changes(total)}</li>
          {minutes > 0 && <li>{duration(minutes)}</li>}
        </ul>
        {actions}
      </header>
      <div className={styles.body}>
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
        <SessionColumns columns={plot} by="words" unit={periods.unit} chosen={bySession ? chosen : null} current={bySession ? null : column} onChoose={bySession ? (place) => { if (place !== null) onChoose(place); } : setPeriod} length={duration}
          {...(under ? { under: (
            <>
            {rows.length > 0 && <ChapterGrid phaseSource={showPhases ? input : null} rows={rows} columns={chart} session={bySession} chosen={column} open={open} onToggle={(value) => setOpen(value === open ? null : value)}
              kept={standing.find((row) => row.value === open)?.kept ?? null} {...chapter} />}
            {deliveries && (
              <div className={styles.events} style={{ gridTemplateColumns: `var(--lead) repeat(${chart.length}, minmax(24px, 1fr))` }}>
                <span>Predaje i uvoz</span>
                {chart.map((c) => <div key={c.index} data-chosen={c.index === column || undefined}>
                  {c.events.map((event, i) => {
                    if (!DELIVERY_KINDS.has(event)) return null;
                    const label = overview.times(overview.events[event], c.counts[i]!);
                    return <button key={event} type="button" data-kind={event} title={label} aria-label={label + ", " + c.label}
                      onClick={() => bySession ? onChoose(c.index) : setPeriod(c.index)}><EventIcon kind={event === "import" ? "import" : "submitted"} /></button>;
                  })}
                </div>)}
              </div>
            )}
            {countRows.map(([name, counts]) => (
              <div key={name} className={styles.events} style={{ gridTemplateColumns: `var(--lead) repeat(${chart.length}, minmax(24px, 1fr))` }}>
                <span>{name}</span>
                {chart.map((c, i) => <div key={c.index} data-chosen={c.index === column || undefined}>
                  {!!counts[i] && <button type="button" className={styles.amount} aria-label={`${name}, ${c.label}, ${counts[i]}`}
                    onClick={() => bySession ? onChoose(c.index) : setPeriod(c.index)}>{counts[i]}</button>}
                </div>)}
              </div>
            ))}
            </>
          ) } : {})} />
      </div>
      <ChartLegend columns={columns} />
      {readings && session && <SessionReadings scope={readings} rows={rows} span={spans[session.index]!} onOpen={chapter.onOpen} />}
      {sourceHistory}
      </div>
      {period !== null && !bySession && periods.groups[period] && (
        <PeriodWindow groups={periods.groups} columns={columns} by="words" period={period} onPeriod={setPeriod} chosen={chosen} onChoose={(place) => { if (place !== null) onChoose(place); }} onClose={() => setPeriod(null)}>{figures}</PeriodWindow>
      )}
    </section>
  );
}
