"use client";

// PRIKAZ-RADA-GRAF (Daniel 4. 12. 2026.): "Kako je rad nastao", the sessions of the record as bars the reader clicks;
// the chosen session opens its day, time, duration, words, speed and pastes. Measures per D-317: a fact, not a verdict.
import { useEffect, useState } from "react";

import type { SummaryOutcome } from "@/client/process-summary";
import { readOrigin } from "../../student/work/origin/read";
import type { OriginComposition } from "../provenance/origin";
import { shareRows } from "../provenance/origin-model";
import { at, characters, duration } from "../n10/model";
import { workFrameMessages as text } from "./messages.hr";
import { countHr } from "../../../../../../src/lib/i18n/hr";
import { pauseText, rhythmOf, sessionRows, totals } from "./timeline-model";
import { readTimelineRhythm } from "./timeline-read";
import { SAMPLE_ON, sampleBursts, sampleComposition, samplePastes, sampleSessions, sampleWords } from "./timeline-sample";
import styles from "./timeline.module.css";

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
  const rows = SAMPLE_ON ? sessionRows(sampleSessions, samplePastes, sampleWords)
    : read === null ? [] : sessionRows(read.sessions.items, read.pastes.listed);
  const sum = totals(rows);
  const typed = composition?.shares.find((s) => s.kind === "typed");
  const open = chosen === null ? null : rows[chosen] ?? null;
  const rhythm = open === null || bursts === null ? null : rhythmOf(rows, bursts)[open.index] ?? null;
  const dash = (n: number | null, show: (n: number) => string) => (n === null ? text.notGiven : show(n));

  return (
    <section className={`panel ${styles.timeline}`} aria-labelledby="kako-je-nastao">
      <header className={styles.head}>
        <h2 id="kako-je-nastao">{text.timeline}</h2>
        {SAMPLE_ON && <p className={styles.sample}>{text.timelineSample}</p>}
      </header>
      {sum === null ? <p className={styles.muted}>{text.timelineEmpty}</p> : <>
        <dl className={styles.totals}>
          <div><dt>{text.tDays}</dt><dd>{text.days(sum.days)}</dd></div>
          <div><dt>{text.tSessions}</dt><dd>{rows.length}</dd></div>
          <div><dt>{text.tWriting}</dt><dd>{duration(sum.minutes)}</dd></div>
          <div><dt>{text.tWords}</dt><dd>{dash(sum.words, String)}</dd></div>
          <div><dt>{text.tSpeed}</dt><dd>{dash(sum.perMinute, text.perMinute)}</dd></div>
          <div><dt>{text.tShare}</dt><dd>{typed === undefined ? text.notGiven : `${typed.percent} %`}</dd></div>
        </dl>
        <p className={styles.note}>{text.timelineNote}</p>
        <p className={styles.muted}>{text.timelineHint}</p>
        <ol className={styles.bars}>
          {rows.map((r) => (
            <li key={r.from} data-level={r.level}>
              <button type="button" aria-pressed={chosen === r.index} onClick={() => setChosen(chosen === r.index ? null : r.index)}
                aria-label={`${text.sessionButton(r.index + 1, r.day, r.time)}${r.pastes.length > 0 ? `, ${text.withPaste}` : ""}`}>
                <i data-paste={r.pastes.length > 0 ? "" : undefined} />
                <span>{r.day}</span>
              </button>
            </li>
          ))}
        </ol>
        {open !== null && (
          <div className={styles.detail} role="region" aria-label={text.sessionTitle(open.index + 1)}>
            <h3>{text.sessionTitle(open.index + 1)}</h3>
            <dl className={styles.totals}>
              <div><dt>{text.sDay}</dt><dd>{open.day}</dd></div>
              <div><dt>{text.sTime}</dt><dd>{open.time}</dd></div>
              <div><dt>{text.sLength}</dt><dd>{duration(open.minutes)}</dd></div>
              {bursts !== null && <div><dt>{text.sPause}</dt><dd>{open.pauseBefore === null ? text.sFirst : pauseText(open.pauseBefore)}</dd></div>}
              <div><dt>{text.sWords}</dt><dd>{dash(open.words, String)}</dd></div>
              <div><dt>{text.sSpeed}</dt><dd>{dash(open.perMinute, text.perMinute)}</dd></div>
            </dl>
            {rhythm !== null && <>
              <h4>{text.sRhythm}</h4>
              <p className={styles.muted}>{rhythm.bursts === 0 ? text.sNoRhythm
                : text.rhythmLine(countHr(rhythm.bursts, "niz", "niza", "nizova"), rhythm.medianGapMs)}</p>
            </>}
            <h4>{text.sPastes}</h4>
            {open.pastes.length === 0 ? <p className={styles.muted}>{text.sNoPastes}</p>
              : <ul className={styles.pastes}>{open.pastes.map((p) => <li key={p.at.from}>{at(p.at.from)}, {characters(p.characters)}</li>)}</ul>}
            {replayHref !== null && <p><a href={replayHref}>{text.sReplay}</a></p>}
          </div>
        )}
        {composition !== null && (
          <div className={styles.share}>
            <h3>{text.shareTitle}</h3>
            <ul className={styles.pastes}>{shareRows(composition).map((s) => <li key={s.kind}>{s.label}</li>)}</ul>
          </div>
        )}
      </>}
    </section>
  );
}
