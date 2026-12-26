"use client";

// PRIKAZ-RADA-GRAF: how the work came about on the live work page: the work in big figures, the strip of sessions and the share
// of the work, with a link to the whole picture on "Sažetak procesa" (`teacher/work-overview`). Measures per D-317: a fact, not a
// verdict. With the rhythm off, no speed is shown.
import { useEffect, useRef, useState } from "react";
import { LinkArrow, reducedMotion } from "@ductura/ui";

import type { SummaryOutcome } from "@/client/process-summary";
import { readAssignmentVersion } from "@/client/teacher-assignment";
import { rhythmMessages as rhythm } from "../review/rhythm/messages.hr";
import { duration } from "../n10/model";
import { WORK_TYPES, type Context } from "../work/review/model";
import { workFrameMessages as text } from "./messages.hr";
import { totals } from "./timeline-model";
import styles from "./timeline.module.css";
import MiniSessions from "./MiniSessions";
import { noSessionsText, useTimeline } from "./useTimeline";
import WorkShare from "./WorkShare";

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

/** The AI rule of the assignment's current version; null until read, and when this teacher cannot read it. */
function useAiRule(assignmentId: string | null): keyof typeof text.aiRule | null {
  const [rule, setRule] = useState<keyof typeof text.aiRule | null>(null);
  useEffect(() => {
    setRule(null);
    if (assignmentId === null) return;
    let live = true;
    void readAssignmentVersion(assignmentId).then((read) => { if (live && read.kind === "ready") setRule(read.value.aiPolicy); });
    return () => { live = false; };
  }, [assignmentId]);
  return rule;
}

export default function ProcessTimeline({ documentId, summary, replayHref, summaryHref, context = null, assignmentId = null }: {
  documentId: string; summary: SummaryOutcome | null; replayHref: string | null; summaryHref: string;
  context?: Context | null; assignmentId?: string | null;
}) {
  const { rows, bursts } = useTimeline(documentId, summary);
  const sum = totals(rows);
  const aiRule = useAiRule(assignmentId);
  const speed = bursts !== null && sum !== null && sum.perMinute !== null;

  return (
    <section className={`panel ${styles.timeline}`} aria-labelledby="kako-je-nastao">
      <header className={styles.head}>
        <h2 id="kako-je-nastao">{text.timeline}</h2>
        <a href={summaryHref}>{text.timelineMore}<LinkArrow /></a>
      </header>
      {sum === null ? <p className={styles.muted} role="status">{noSessionsText(summary)}</p> : <>
        {context && <p className={styles.note}>{text.measuredOn(context.title, WORK_TYPES[context.workType])}{aiRule && ` ${text.aiRule[aiRule]}`}</p>}
        <div className={styles.board}>
        <dl className={styles.stats}>
          <div><dt>{text.statWriting}</dt><dd><b>{duration(sum.minutes)}</b></dd></div>
          {sum.words !== null && <div><dt>{text.statWords(sum.words)}</dt><dd><Count n={sum.words} /></dd></div>}
          <div><dt>{text.statSessions(rows.length)}</dt><dd><Count n={rows.length} /></dd></div>
          <div><dt>{text.statDays(sum.days)}</dt><dd><Count n={sum.days} /></dd></div>
          {bursts !== null && sum.perMinute !== null && <div><dt>{text.statSpeed}</dt><dd><Count n={sum.perMinute} /></dd></div>}
        </dl>
        {sum.words !== null && rows.some((r) => r.restored) && <p className={styles.statsNote}>{text.totalRestored}</p>}
        {replayHref && <MiniSessions key={documentId} rows={rows} replayHref={replayHref} replayOrigin="work" selected={0} />}
        <WorkShare documentId={documentId} />
        </div>
        <p className={styles.note}>{text.timelineNote}{speed && ` ${text.speedBasis} ${text.speedNote} ${rhythm.usual}`}</p>
      </>}
    </section>
  );
}
