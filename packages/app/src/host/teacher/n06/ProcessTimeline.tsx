"use client";

// PRIKAZ-RADA-GRAF (Daniel 5. 12. 2026.): "Kako je rad nastao" as a picture the teacher reads at a glance: the work in
// big figures, the sessions as the curve of the public page's "Kako radi", the chosen session as the public page's
// "Ta sesija" panel with arrows to step through, and the share of the work as its "Nastanak teksta". Measures per
// D-317: a fact, not a verdict. With the rhythm off, neither pauses, rhythm nor speed are shown.
import { useEffect, useMemo, useRef, useState } from "react";
import { LinkArrow, reducedMotion } from "@ductura/ui";

import type { SummaryOutcome } from "@/client/process-summary";
import { replayLink } from "../../shared/replay-entry/entry";
import type { OriginComposition } from "../../shared/provenance/origin";
import { readTeacherComposition } from "../../shared/provenance/composition-read";
import { percentHr, teacherShareRows } from "../../shared/provenance/origin-model";
import { at, characters, duration } from "../n10/model";
import { curveOf } from "./curve-model";
import { workFrameMessages as text } from "./messages.hr";
import { countHr } from "../../../../../../src/lib/i18n/hr";
import { pauseText, rhythmOf, sessionRows, sessionShare, shareSegments, totals } from "./timeline-model";
import { readTimelineRhythm, readTimelineWords, type TimelineWords } from "./timeline-read";
import { SAMPLE_ON, sampleBursts, sampleComposition, samplePastes, sampleSessions, sampleWords } from "./timeline-sample";
import styles from "./timeline.module.css";
import MiniSessions, { type SessionOrigin } from "./MiniSessions";
import WorkCurve from "./WorkCurve";

/** A whole number that counts up once when it first shows; the final figure is in the markup from the start. */
function Count({ n }: { n: number }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (node === null || n <= 0 || reducedMotion()) return;
    let frame = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / 900);
      node.textContent = String(Math.round(n * (1 - (1 - u) ** 3)));
      if (u < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); node.textContent = String(n); };
  }, [n]);
  return <b ref={ref}>{n}</b>;
}

export default function ProcessTimeline({ documentId, summary, replayHref, replayOrigin = "summary", summaryHref = null, plain = false }: {
  documentId: string; summary: SummaryOutcome | null; replayHref: string | null;
  replayOrigin?: SessionOrigin;
  /** The live work page keeps the session strip but links out for the full curve and details. */
  summaryHref?: string | null;
  /** Inside a window: no card of its own. */
  plain?: boolean;
}) {
  const compact = summaryHref !== null;
  const [composition, setComposition] = useState<OriginComposition | null>(SAMPLE_ON ? sampleComposition : null);
  const [chosen, setChosen] = useState<number | null>(null);
  // Null while the rhythm is off for the work or cannot be read: then neither pauses, rhythm nor speed are shown.
  const [bursts, setBursts] = useState<readonly { gapsMs: readonly number[]; recordedAt: string }[] | null>(SAMPLE_ON ? sampleBursts : null);
  useEffect(() => {
    if (SAMPLE_ON) return;
    let live = true;
    void readTeacherComposition(documentId).then((r) => { if (live && r.kind === "ready") setComposition(r.composition); });
    void readTimelineRhythm(documentId).then((b) => { if (live) setBursts(b); });
    return () => { live = false; };
  }, [documentId]);

  const read = summary?.kind === "ok" ? summary.summary : null;
  const items = read?.sessions.items;
  const [added, setAdded] = useState<{ readonly of: typeof items; readonly read: TimelineWords | null } | null>(null);
  useEffect(() => {
    if (SAMPLE_ON || items === undefined || items.length === 0) return;
    let live = true;
    void readTimelineWords(documentId, items).then((next) => { if (live) setAdded({ of: items, read: next }); });
    return () => { live = false; };
  }, [documentId, items]);
  const known = added !== null && added.of === items ? added.read : null;
  // Memoised so the curve is drawn again only when the record changes, not when a session is chosen.
  const rows = useMemo(() => (SAMPLE_ON ? sessionRows(sampleSessions, samplePastes, sampleWords)
    : read === null ? [] : sessionRows(read.sessions.items, read.pastes.listed, known?.words ?? null, known?.insertedAt, known?.restores)), [read, known]);
  // A return from replay reselects the same session even if newer sessions have arrived.
  const restored = useRef<string | null>(null);
  useEffect(() => {
    if (compact || rows.length === 0 || restored.current === documentId) return;
    restored.current = documentId;
    const requested = new URLSearchParams(window.location.search).get("sesija");
    const back = rows.find((row) => row.from === requested);
    if (!back) return;
    setChosen(back.index);
    document.getElementById("odabrana-sesija")?.focus();
  }, [compact, documentId, rows]);
  const sum = totals(rows);
  const curve = useMemo(() => curveOf(rows, text.curveMonths), [rows]);
  // The last session is open until the teacher chooses another, so the panel is never empty.
  const current = rows.length === 0 ? null : Math.min(chosen ?? rows.length - 1, rows.length - 1);
  const open = current === null ? null : rows[current] ?? null;
  const part = current === null ? null : sessionShare(rows, current);
  const rhythm = open === null || bursts === null ? null : rhythmOf(rows, bursts)[open.index] ?? null;
  const dash = (n: number | null, show: (n: number) => string) => (n === null ? text.notGiven : show(n));
  const shares = composition === null ? [] : teacherShareRows(composition);
  const typed = composition?.shares.find((s) => s.kind === "typed") ?? null;
  const step = (by: number) => current !== null && setChosen(Math.max(0, Math.min(rows.length - 1, current + by)));

  return (
    <section className={plain ? styles.plain : `panel ${styles.timeline}${compact ? ` ${styles.compact}` : ""}`} aria-labelledby="kako-je-nastao">
      <header className={styles.head}>
        <h2 id="kako-je-nastao">{text.timeline}</h2>
        {SAMPLE_ON && <p className={styles.sample}>{text.timelineSample}</p>}
        {compact && <a href={summaryHref}>{text.timelineMore}<LinkArrow /></a>}
      </header>
      {sum === null ? <p className={styles.muted}>{text.timelineEmpty}</p> : <>
        {/* One board in three rows (Daniel 5. 12., example 5): the figures, the curve, then the session beside the share. */}
        <div className={styles.board}>
        <dl className={styles.stats}>
          <div><dt>{text.statWriting}</dt><dd><b>{duration(sum.minutes)}</b></dd></div>
          {sum.words !== null && <div><dt>{text.statWords(sum.words)}</dt><dd><Count n={sum.words} /></dd></div>}
          <div><dt>{text.statSessions(rows.length)}</dt><dd><Count n={rows.length} /></dd></div>
          <div><dt>{text.statDays(sum.days)}</dt><dd><Count n={sum.days} /></dd></div>
          {bursts !== null && sum.perMinute !== null && <div><dt>{text.statSpeed}</dt><dd><Count n={sum.perMinute} /></dd></div>}
        </dl>
        {sum.words !== null && rows.some((r) => r.restored) && <p className={styles.statsNote}>{text.totalRestored}</p>}
        {!SAMPLE_ON && replayHref && <MiniSessions key={documentId} rows={rows} replayHref={replayHref}
          replayOrigin={replayOrigin} selected={chosen ?? 0} />}
        {!compact && curve !== null && <div className={styles.plot}><WorkCurve curve={curve} rows={rows} chosen={current} onChoose={setChosen} replayHref={replayHref === null ? null : replayLink(replayHref, replayOrigin)} /></div>}
        <div className={styles.pair}>
          {!compact && open !== null && (
            <section className={styles.detail} aria-labelledby="odabrana-sesija">
              <header className={styles.detailHead}>
                {/* Announced when the arrows or the curve choose another session. */}
                <div aria-live="polite">
                  <h3 id="odabrana-sesija" tabIndex={-1}>{text.sessionOf(open.index + 1, rows.length)}</h3>
                  <p>{open.day}, {open.time}</p>
                </div>
                <button type="button" className={styles.arrow} onClick={() => step(-1)} disabled={open.index === 0} aria-label={text.prevSession}>‹</button>
                <button type="button" className={styles.arrow} onClick={() => step(1)} disabled={open.index === rows.length - 1} aria-label={text.nextSession}>›</button>
              </header>
              {/* Keyed by the session so the figures rise again on every step. */}
              <div key={open.index} className={styles.detailBody}>
                <dl className={styles.facts}>
                  <div><dt>{text.sLength}</dt><dd>{duration(open.minutes)}</dd></div>
                  <div><dt>{text.sWords}</dt><dd>{dash(open.words, String)}</dd></div>
                  {bursts !== null && <div><dt>{text.sSpeed}</dt><dd>{open.inserted ? text.speedInserted : open.restored ? text.speedNone : dash(open.perMinute, text.perMinute)}</dd></div>}
                </dl>
                {part !== null && (
                  <div className={styles.part}>
                    <p><b>{part.percent} %</b> {part.unit === "words" ? text.sShareWords : text.sShareMinutes}</p>
                    {/* SVG attributes, not styles (CSP style-src 'self'). */}
                    <svg className={styles.partBar} viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                      <rect className={styles.partTrack} x={0} y={0} width={100} height={4} />
                      <rect className={styles.partFill} x={0} y={0} width={Math.max(1, part.percent)} height={4} />
                    </svg>
                    {open.restored && <p className={styles.partNote}>{bursts === null || open.inserted ? text.sRestored : text.sRestoredSpeed}</p>}
                  </div>
                )}
                <ul className={styles.more}>
                  {bursts !== null && <li>{text.sPause}: {open.pauseBefore === null ? text.sFirst : pauseText(open.pauseBefore)}</li>}
                  {rhythm !== null && rhythm.bursts > 0 && <li>{text.sRhythm}: {text.rhythmLine(countHr(rhythm.bursts, "niz", "niza", "nizova"), rhythm.medianGapMs)}</li>}
                  {open.pastes.map((p) => <li key={p.at.from} className={styles.paste}><i aria-hidden="true" />{text.sPastes}: {at(p.at.from)}, {characters(p.characters)}</li>)}
                </ul>
                {replayHref !== null && <a className={`btn ${styles.replay}`} href={replayLink(replayHref, replayOrigin, SAMPLE_ON ? undefined : { kind: "session", at: open.from })}>{text.sReplay}<LinkArrow /></a>}
              </div>
            </section>
          )}
          {composition !== null && shares.length > 0 && (
            <section className={styles.share} aria-labelledby="udio-rada">
              <h3 id="udio-rada" className={compact ? "visually-hidden" : undefined}>{text.shareTitle}</h3>
              {typed !== null && typed.codePoints > 0 && <p className={styles.big}><b>{percentHr(typed.percent, typed.codePoints)}</b><span>{text.typedIn}</span></p>}
              {typed !== null && typed.codePoints > 0 && composition.basis !== undefined && <p className={styles.note}>{text.typedOf(typed.codePoints, composition.basis.characters)}</p>}
              <svg className={styles.shareBar} viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                {shareSegments(composition).map((s) => <rect key={s.kind} data-kind={s.kind} x={s.from} y={0} width={s.width} height={4} />)}
              </svg>
              <ul className={styles.legend}>{shares.map((s) => <li key={s.kind}><i data-kind={s.kind} />{s.label}</li>)}</ul>
            </section>
          )}
        </div>
        </div>
        <p className={styles.note}>{text.timelineNote}</p>
      </>}
    </section>
  );
}
