"use client";

// NASTANAK-PREGLED (Daniel 24. 12. 2026.): "Kako je rad nastao", one picture instead of the curve, the strip of sessions and
// the panel of one session. The teacher's "Sažetak procesa" and the student's own page mount this same component (PRODUCT §5
// rule 5). With the rhythm off, neither pauses, rhythm nor speed are shown.
import { useEffect, useMemo, useRef, useState } from "react";

import type { SummaryOutcome } from "@/client/process-summary";
import { countHr } from "../../../../../../src/lib/i18n/hr";
import { workFrameMessages as text } from "../n06/messages.hr";
import { pauseText, rhythmOf, sessionShare, totals } from "../n06/timeline-model";
import { noSessionsText, useTimeline } from "../n06/useTimeline";
import WorkShare from "../n06/WorkShare";
import { KindIcon } from "../n09/KindIcon";
import { rhythmMessages } from "../review/rhythm/messages.hr";
import { at, characters, duration, sessionsCount } from "../n10/model";
import { replayLink, sessionLink, type ReplayOrigin } from "../../shared/replay-entry/entry";
import { columnsOf } from "./columns";
import { overviewMessages as m } from "./messages.hr";
import SessionColumns from "./SessionColumns";
import { useSent } from "./useSent";
import { useSessionMixes } from "./useSessionMixes";
import styles from "./overview.module.css";

const nf = new Intl.NumberFormat("hr-HR");

export default function WorkOverview({ documentId, summary, replayHref, replayOrigin = "summary", plain = false, brief = false }: {
  documentId: string; summary: SummaryOutcome | null; replayHref: string | null; replayOrigin?: ReplayOrigin;
  /** Inside a window: no card of its own. */
  plain?: boolean;
  /** On a page that shows the time, the sessions and the shares elsewhere: nothing stands twice. */
  brief?: boolean;
}) {
  const { rows, bursts, known } = useTimeline(documentId, summary);
  const mixes = useSessionMixes(documentId, rows);
  const sent = useSent(documentId, rows.length > 0);
  const { columns, by } = useMemo(() => columnsOf(rows, mixes, known?.keys ?? [], known?.removed?.length === rows.length ? known.removed : [], sent), [rows, mixes, known, sent]);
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

  const sum = totals(rows);
  const open = chosen === null ? null : rows[chosen] ?? null;
  const first = open === null ? null : columns[open.index]?.first ?? null;
  const part = open === null ? null : sessionShare(rows, open.index);
  const rhythm = open === null || bursts === null ? null : rhythmOf(rows, bursts)[open.index] ?? null;
  const speed = open === null || bursts === null ? null : open.inserted ? text.speedInserted : open.restored ? null : open.perMinute === null ? null : text.perMinute(open.perMinute);
  return (
    <section className={plain ? styles.plain : `panel ${styles.card}`} aria-labelledby="kako-je-nastao">
      <header className={styles.head}>
        <h2 id="kako-je-nastao">{text.timeline}</h2>
        {sum !== null && <ul className={styles.totals}>
          {!brief && <li>{duration(sum.minutes)} {text.statWriting}</li>}
          {!brief && <li>{sessionsCount(rows.length)}</li>}
          <li>{sum.days} {text.statDays(sum.days)}</li>
          {sum.words !== null && <li>{nf.format(sum.words)} {text.statWords(sum.words)}</li>}
          {bursts !== null && sum.perMinute !== null && <li>{text.perMinute(sum.perMinute)}</li>}
        </ul>}
        {sum !== null && replayHref !== null && <a className="btn" href={replayLink(replayHref, replayOrigin)}><KindIcon name="play" size={15} />{m.replayAll}</a>}
      </header>
      {sum === null ? <p className={styles.quiet} role="status">{noSessionsText(summary)}</p> : <>
        <SessionColumns columns={columns} by={by} chosen={chosen} onChoose={setChosen} length={duration}>
          {open !== null && (
            <div className={styles.session}>
              <div className={styles.sessionLine}>
                <h3 id="odabrana-sesija" ref={line} tabIndex={-1}>{text.sessionOf(open.index + 1, rows.length)}</h3>
                <span>{open.day}, {open.time}</span>
                <span>{duration(open.minutes)}</span>
                {open.words !== null && <span>{m.words(open.words)}</span>}
              </div>
              {/* Offered only when the record says where the session is, so it never opens another one. */}
              {replayHref !== null && first !== null && <a className="btn secondary" href={sessionLink(replayHref, replayOrigin, open.from, first)}><KindIcon name="play" size={14} />{m.replayOne}</a>}
              {/* Its own element for each session, so another session starts closed. */}
              <details key={open.index} className={styles.more}>
                <summary>{m.more}</summary>
                <ul className={styles.sessionLine}>
                  {part !== null && <li>{part.percent} % {part.unit === "words" ? text.sShareWords : text.sShareMinutes}</li>}
                  {bursts !== null && <li>{text.sSpeed}: {speed ?? text.speedNone}</li>}
                  {bursts !== null && <li>{text.sPause}: {open.pauseBefore === null ? text.sFirst : pauseText(open.pauseBefore)}</li>}
                  {rhythm !== null && rhythm.bursts > 0 && <li>{text.sRhythm}: {text.rhythmLine(countHr(rhythm.bursts, "niz", "niza", "nizova"), rhythm.medianGapMs)}</li>}
                  {open.pastes.map((p, i) => <li key={i}>{m.events.paste}: {at(p.at.from)}, {characters(p.characters)}</li>)}
                  {open.restored && <li>{bursts === null || open.inserted ? text.sRestored : text.sRestoredSpeed}</li>}
                </ul>
              </details>
            </div>
          )}
        </SessionColumns>
        {!brief && <WorkShare documentId={documentId} folded />}
        <p className={styles.quiet}>{text.timelineNote}{bursts !== null && ` ${rhythmMessages.usual}`}</p>
      </>}
    </section>
  );
}
