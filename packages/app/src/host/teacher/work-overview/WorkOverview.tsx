"use client";

// NASTANAK-PREGLED (Daniel 24. 12. 2026.): "Kako je rad nastao", one picture instead of the curve, the strip of sessions and
// the panel of one session. The teacher's "Sažetak procesa" and the student's own page mount this same component (PRODUCT §5
// rule 5). With the rhythm off, neither pauses, rhythm nor speed are shown.
import { useContext, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";

import type { SummaryOutcome } from "@/client/process-summary";
import { indicatorNotes as meaning } from "../../shared/work-review/indicator-notes.hr";
import { workFrameMessages as text } from "../n06/messages.hr";
import { totals } from "../n06/timeline-model";
import { noSessionsText, useTimeline } from "../n06/useTimeline";
import WorkShare from "../n06/WorkShare";
import { KindIcon } from "../n09/KindIcon";
import { duration, sessionsCount } from "../n10/model";
import { groupOf, groupSessions } from "../../shared/session-groups/groups";
import { replayLink, type ReplayOrigin } from "../../shared/replay-entry/entry";
import type { ChangeAt } from "./change-at";
import { columnsOf, periodColumns } from "./columns";
import { overviewMessages as m } from "./messages.hr";
import { PeriodContext, PeriodLine, periodOf, type Period } from "./period";
import PeriodWindow from "./PeriodWindow";
import SessionFigures from "./SessionFigures";
import SessionColumns from "./SessionColumns";
import SessionTable from "./SessionTable";
import { useMostColumns } from "./useMostColumns";
import { useSent } from "./useSent";
import { useSessionMixes } from "./useSessionMixes";
import styles from "./overview.module.css";

const nf = new Intl.NumberFormat("hr-HR");

export default function WorkOverview({ documentId, summary, replayHref, replayOrigin = "summary", plain = false, brief = false, about, onRecord, onFirsts, replayInBar = false }: {
  documentId: string; summary: SummaryOutcome | null; replayHref: string | null; replayOrigin?: ReplayOrigin;
  /** Inside a window: no card of its own. */
  plain?: boolean;
  /** On a page that shows the time, the sessions and the shares elsewhere: nothing stands twice. */
  brief?: boolean;
  /** The page's top bar already leads to the replay. */
  replayInBar?: boolean;
  /** R-172: what the figures are about, said under the heading (the teacher's page). */
  about?: ReactNode;
  /** A setter of state: told how to find the change of an event once the record is read, and null before that. */
  onRecord?: Dispatch<SetStateAction<ChangeAt | null>>;
  /** Told the first change of every session the record can name, by the session's start. */
  onFirsts?: (firsts: ReadonlyMap<string, number>) => void;
}) {
  const { rows, bursts, known } = useTimeline(documentId, summary);
  const { mixes, changeAt } = useSessionMixes(documentId, rows);
  // The record is read once on the page; the list of "Za razgovor" beside it gets its exact places from here.
  useEffect(() => { onRecord?.(() => changeAt); }, [onRecord, changeAt]);
  const sent = useSent(documentId, rows.length > 0);
  const { columns: drawn, by } = useMemo(() => columnsOf(rows, mixes, known?.keys ?? [], known?.removed?.length === rows.length ? known.removed : [], sent), [rows, mixes, known, sent]);
  // A break between sessions is a pause: it is not shown where the rhythm is off.
  const columns = useMemo(() => (bursts === null ? drawn.map(({ pause: _pause, ...column }) => column) : drawn), [drawn, bursts]);
  useEffect(() => {
    onFirsts?.(new Map(rows.flatMap((row, i) => {
      const first = columns[i]?.first ?? null;
      return first === null ? [] : [[row.from, first] as const];
    })));
  }, [onFirsts, rows, columns]);
  const most = useMostColumns();
  const { unit, groups } = useMemo(() => groupSessions(rows.map((r) => r.from), most.sessions, most.periods), [rows, most]);
  const periods = useMemo(() => (unit === "session" ? columns : periodColumns(columns, by, groups)), [unit, groups, columns, by]);
  const [period, setPeriod] = useState<number | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  // A return from replay reselects the same session even if newer sessions have arrived.
  const restored = useRef<string | null>(null);
  const line = useRef<HTMLHeadingElement>(null);
  const [back, setBack] = useState(false);
  useEffect(() => {
    if (rows.length === 0 || restored.current === documentId) return;
    restored.current = documentId;
    const requested = new URLSearchParams(window.location.search).get("sesija");
    const row = rows.find((r) => r.from === requested);
    if (!row) return;
    setChosen(row.index);
    setBack(true);
  }, [documentId, rows]);
  useEffect(() => { if (back) line.current?.focus(); }, [back]);
  // The window of a period follows the session a return named.
  const shown = period ?? (back && unit !== "session" && chosen !== null ? groupOf(groups, chosen) : null);
  const close = () => { setPeriod(null); setChosen(null); setBack(false); };
  // 3-R12: the page holds the chosen period where it has other views of it; alone, the chart holds its own.
  const page = useContext(PeriodContext);
  const [own, setOwn] = useState<Period | null>(null);
  const narrowed = page === null ? own : page.period;
  const choosePeriod = page?.choosePeriod ?? setOwn;
  const pick = (a: number, b: number) => {
    const first = unit === "session" ? a : groups[a]?.sessions[0], last = unit === "session" ? b : groups[b]?.sessions.at(-1);
    if (first === undefined || last === undefined) return;
    close();
    choosePeriod(periodOf(rows, first, last));
  };
  const picked = useMemo((): readonly [number, number] | null => {
    if (narrowed === null) return null;
    if (unit === "session") return [narrowed.first, narrowed.last];
    const inside = groups.flatMap((group, i) => (group.sessions.some((s) => s >= narrowed.first && s <= narrowed.last) ? [i] : []));
    return inside.length === 0 ? null : [inside[0]!, inside.at(-1)!];
  }, [narrowed, unit, groups]);
  const within = narrowed === null ? rows : rows.slice(narrowed.first, narrowed.last + 1);

  const sum = totals(within);
  const open = chosen === null ? null : rows[chosen] ?? null;
  const first = open === null ? null : columns[open.index]?.first ?? null;
  return (
    <section className={plain ? styles.plain : styles.flat} aria-labelledby="kako-je-nastao">
      <header className={styles.head}>
        <h2 id="kako-je-nastao">{text.timeline}</h2>
        {sum !== null && <ul className={styles.totals}>
          {!brief && <li>{duration(sum.minutes)} {text.statWriting}</li>}
          {!brief && <li>{sessionsCount(within.length)}</li>}
          <li>{sum.days} {text.statDays(sum.days)}</li>
          {sum.words !== null && <li>{nf.format(sum.words)} {text.statWords(sum.words)}</li>}
          {bursts !== null && sum.perMinute !== null && <li>{text.perMinute(sum.perMinute)}</li>}
        </ul>}
        {sum !== null && replayHref !== null && !replayInBar && <a className="btn" href={replayLink(replayHref, replayOrigin)}><KindIcon name="play" size={15} />{m.replayAll}</a>}
      </header>
      {sum !== null && about}
      {/* A page with other views of the period says it itself, once. */}
      {page === null && <PeriodContext.Provider value={{ period: own, choosePeriod: setOwn }}><PeriodLine /></PeriodContext.Provider>}
      {sum === null ? <p className={styles.quiet} role="status">{noSessionsText(summary)}</p> : <>
        <SessionColumns band={!plain} columns={periods} by={by} unit={unit} chosen={unit === "session" ? chosen : null} onChoose={unit === "session" ? setChosen : setPeriod} length={duration} picked={picked} onPick={pick}>
          {unit === "session" && open !== null && (
            <SessionFigures rows={rows} open={open} first={first} bursts={bursts} replayHref={replayHref} replayOrigin={replayOrigin} line={line} />
          )}
        </SessionColumns>
        {unit !== "session" && shown !== null && (
          <PeriodWindow groups={groups} columns={columns} by={by} period={shown} onPeriod={setPeriod} chosen={chosen} onChoose={setChosen} onClose={close}>
            {open !== null && <SessionFigures rows={rows} open={open} first={first} bursts={bursts} replayHref={replayHref} replayOrigin={replayOrigin} line={line} />}
          </PeriodWindow>
        )}
        <SessionTable columns={narrowed === null ? columns : columns.slice(narrowed.first, narrowed.last + 1)} />
        {!brief && <>{narrowed !== null && <p className={styles.whole} data-whole="">{m.wholeWork}</p>}<WorkShare documentId={documentId} folded /></>}
        <details className={styles.counted}>
          <summary>{m.howCounted}</summary>
          <p className={styles.quiet}>
            {meaning.days}{sum.words !== null && ` ${meaning.additions}`}
            {` ${meaning.timeline}`}
            {bursts !== null && sum.perMinute !== null && ` ${meaning.rate}`}
          </p>
          <p className={styles.quiet}>{m.derived(bursts !== null && sum.perMinute !== null)} {text.timelineNote}{bursts !== null && sum.perMinute !== null && ` ${rows.some((r) => r.perMinute === null) ? `${text.speedBasis} ` : ""}${text.inputBasis} ${text.speedNote}`}</p>
        </details>
      </>}
    </section>
  );
}
