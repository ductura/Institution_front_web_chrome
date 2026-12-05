"use client";

// PRIKAZ-RADA-GRAF (Daniel 5. 12. 2026.): "Kako je rad nastao", the sessions of the record as the curve of the public
// page's "Kako radi"; a click on the curve opens the session's day, time, duration, words, speed and pastes. Measures
// per D-317: a fact, not a verdict. With the rhythm off, neither pauses nor rhythm are shown.
import { useEffect, useMemo, useState } from "react";

import type { SummaryOutcome } from "@/client/process-summary";
import { readOrigin } from "../../student/work/origin/read";
import type { OriginComposition } from "../provenance/origin";
import { shareRows } from "../provenance/origin-model";
import { at, characters, duration } from "../n10/model";
import { curveOf } from "./curve-model";
import { workFrameMessages as text } from "./messages.hr";
import { countHr } from "../../../../../../src/lib/i18n/hr";
import { pauseText, rhythmOf, sessionRows, shareSegments, totals } from "./timeline-model";
import { readTimelineRhythm } from "./timeline-read";
import { SAMPLE_ON, sampleBursts, sampleComposition, samplePastes, sampleSessions, sampleWords } from "./timeline-sample";
import styles from "./timeline.module.css";
import WorkCurve from "./WorkCurve";

export default function ProcessTimeline({ documentId, summary, replayHref }: {
  documentId: string; summary: SummaryOutcome | null; replayHref: string | null;
}) {
  const [composition, setComposition] = useState<OriginComposition | null>(SAMPLE_ON ? sampleComposition : null);
  const [chosen, setChosen] = useState<number | null>(null);
  // Null while the rhythm is off for the work or cannot be read: then neither pauses nor rhythm are shown.
  const [bursts, setBursts] = useState<readonly { gapsMs: readonly number[]; recordedAt: string }[] | null>(SAMPLE_ON ? sampleBursts : null);
  useEffect(() => {
    if (SAMPLE_ON) return;
    let live = true;
    void readOrigin(documentId).then((r) => { if (live && r.kind === "ready") setComposition(r.composition); });
    void readTimelineRhythm(documentId).then((b) => { if (live) setBursts(b); });
    return () => { live = false; };
  }, [documentId]);

  const read = summary?.kind === "ok" ? summary.summary : null;
  // Memoised so the curve is drawn again only when the record changes, not when a session is chosen.
  const rows = useMemo(() => (SAMPLE_ON ? sessionRows(sampleSessions, samplePastes, sampleWords)
    : read === null ? [] : sessionRows(read.sessions.items, read.pastes.listed)), [read]);
  const sum = totals(rows);
  const curve = useMemo(() => curveOf(rows, text.curveMonths), [rows]);
  const open = chosen === null ? null : rows[chosen] ?? null;
  const rhythm = open === null || bursts === null ? null : rhythmOf(rows, bursts)[open.index] ?? null;
  const dash = (n: number | null, show: (n: number) => string) => (n === null ? text.notGiven : show(n));
  const shares = composition === null ? [] : shareRows(composition);

  return (
    <section className={`panel ${styles.timeline}`} aria-labelledby="kako-je-nastao">
      <header className={styles.head}>
        <h2 id="kako-je-nastao">{text.timeline}</h2>
        {SAMPLE_ON && <p className={styles.sample}>{text.timelineSample}</p>}
      </header>
      {sum === null ? <p className={styles.muted}>{text.timelineEmpty}</p> : <>
        {curve !== null && (
          <WorkCurve curve={curve} rows={rows} chosen={chosen} onChoose={(i) => setChosen(chosen === i ? null : i)} summary={{
            left: sum.perMinute === null ? text.curveMinutes(duration(sum.minutes)) : `${text.curveMinutes(duration(sum.minutes))}, ${text.perMinute(sum.perMinute)}`,
            amount: sum.words === null ? countHr(rows.length, "sesija", "sesije", "sesija") : text.curveWords(sum.words),
            after: sum.words === null ? ` kroz ${text.days(sum.days)}` : `, ${countHr(rows.length, "sesija", "sesije", "sesija")} kroz ${text.days(sum.days)}`,
          }} />
        )}
        {open !== null && (
          <div className={styles.detail} role="region" aria-label={text.sessionTitle(open.index + 1)}>
            <h3 className={styles.detailHead}>{text.sessionTitle(open.index + 1)}<span>{open.day}, {open.time}</span></h3>
            <dl className={styles.facts}>
              <div><dt>{text.sLength}</dt><dd>{duration(open.minutes)}</dd></div>
              <div><dt>{text.sWords}</dt><dd>{dash(open.words, String)}</dd></div>
              <div><dt>{text.sSpeed}</dt><dd>{dash(open.perMinute, text.perMinute)}</dd></div>
            </dl>
            <ul className={styles.more}>
              {bursts !== null && <li>{text.sPause}: {open.pauseBefore === null ? text.sFirst : pauseText(open.pauseBefore)}</li>}
              {rhythm !== null && rhythm.bursts > 0 && <li>{text.sRhythm}: {text.rhythmLine(countHr(rhythm.bursts, "niz", "niza", "nizova"), rhythm.medianGapMs)}</li>}
              {open.pastes.map((p) => <li key={p.at.from}>{text.sPastes}: {at(p.at.from)}, {characters(p.characters)}</li>)}
            </ul>
            {replayHref !== null && <p className={styles.replay}><a href={replayHref}>{text.sReplay}</a></p>}
          </div>
        )}
        {composition !== null && shares.length > 0 && (
          <div className={styles.share}>
            <h3>{text.shareTitle}</h3>
            {/* SVG attributes, not styles (CSP style-src 'self'): each kind's exact share of one bar. */}
            <svg className={styles.shareBar} viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              {shareSegments(composition).map((s) => <rect key={s.kind} data-kind={s.kind} x={s.from} y={0} width={s.width} height={4} />)}
            </svg>
            <ul className={styles.legend}>{shares.map((s) => <li key={s.kind}><i data-kind={s.kind} />{s.label}</li>)}</ul>
          </div>
        )}
        <p className={styles.note}>{text.timelineNote}</p>
      </>}
    </section>
  );
}
