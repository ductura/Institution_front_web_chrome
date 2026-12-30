"use client";

import { HIDDEN_TIME } from "@/client/hidden-time";
import { useEffect, useState, type ReactNode } from "react";
import { LinkArrow } from "@ductura/ui";

import type { SummaryOutcome } from "@/client/process-summary";
import { summaryMeasures as measure } from "../../shared/work-review/summary-measures.hr";
import { countHr } from "../../../../../../src/lib/i18n/hr";
import { ClockIcon, PasteIcon, PathIcon, PencilIcon, SendIcon } from "../../public/landing/icons";
import { at, characters, charactersGenitive, measuredLine, noComparisonLine, period, rulesLine, type ThresholdRow, type ThresholdState } from "../n10/model";
import { n10Messages } from "../n10/messages.hr";
import { kindLabel } from "../../shared/provenance/origin-model";
import { dayBars, largestListed } from "./facts-model";
import { readFacts, type FactsRead } from "./facts-read";
import styles from "./facts.module.css";
import { workFrameMessages as text } from "./messages.hr";

const STATE: Record<ThresholdState, string> = {
  in_line: n10Messages.rulesInLine, for_review: n10Messages.rulesForReview, exceeded: n10Messages.rulesExceeded,
};

/** „za pregled, izmjereno 24 % prema pravilu 20 %, nije dokaz autorstva”; the label alone without X and Y (NF-NAS-6B). */
const ruleValue = (row: ThresholdRow): string => {
  const measured = measuredLine(row);
  return measured === null ? STATE[row.state] : `${STATE[row.state]}, ${measured}`;
};

function Section({ icon, title, extra, children }: { icon: ReactNode; title: string; extra?: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.title}><span className={styles.heading}>{icon}{title}</span>{extra !== undefined && <span>{extra}</span>}</h2>
      {children}
    </section>
  );
}

const Row = ({ label, value }: { label: string; value: string }) => <div><dt>{label}</dt><dd>{value}</dd></div>;
const Unavailable = () => <p className={styles.muted}>{text.unavailable}</p>;

/**
 * PRIKAZ-RADA-WEB: the facts column of the teacher's view of a work, laid out as the teacher view on the public page
 * (Nastanak teksta, Put teksta, Sesije, Predaja i izmjene, Umetci). Every part says plainly when it is not available.
 */
export default function WorkFacts({ documentId, current, summary, submittedAt, replayHref, compareHref }: {
  documentId: string; current: () => boolean; summary: SummaryOutcome | null; submittedAt: string | null;
  replayHref: string; compareHref: string | null;
}) {
  const [facts, setFacts] = useState<FactsRead | null>(null);
  useEffect(() => {
    let live = true;
    void readFacts(documentId, current).then((next) => { if (live) setFacts(next); });
    return () => { live = false; };
  }, [documentId, current]);
  const s = summary?.kind === "ok" ? summary.summary : null;
  const span = s === null ? null : period(s.sessions.items);
  const bars = s === null ? [] : dayBars(s.sessions.items);
  const largest = s === null ? null : largestListed(s.pastes);
  const threshold = s === null ? "" : charactersGenitive(s.pastes.listedAboveCharacters);
  const icon = (I: typeof PencilIcon) => <I className={styles.icon} />;

  return (
    <div className={styles.facts} role="region" aria-label={text.factsLabel}>
      <Section icon={icon(PencilIcon)} title={text.origin}>
        {facts === null ? null : facts.origin.kind !== "ok" ? <Unavailable />
          : facts.origin.rows.length === 0 ? <p className={styles.muted}>{noComparisonLine(facts.origin, text.originEmpty)}</p>
          : <><dl className={styles.legend}>{facts.origin.rows.map((r) => <Row key={r.origin} label={kindLabel(r.origin)} value={ruleValue(r)} />)}</dl>
            <p className={styles.muted}>{n10Messages.rulesMethod} {n10Messages.rulesLimits}</p>
            {rulesLine(facts.origin) !== null && <p className={styles.muted}>{rulesLine(facts.origin)}</p>}</>}
      </Section>
      <Section icon={icon(PathIcon)} title={text.pathTitle}
        extra={facts?.path.kind === "ready" ? countHr(facts.path.count, "verzija", "verzije", "verzija") : undefined}>
        {facts?.path.kind === "ready" && <p className={styles.muted}>{measure.versions}</p>}
        {facts === null ? null : facts.path.kind !== "ready" ? <Unavailable />
          : (facts.path.hidden || facts.path.last !== null) && <dl className={styles.legend}><Row label={text.lastVersion} value={facts.path.hidden || facts.path.last === null ? HIDDEN_TIME : at(facts.path.last)} /></dl>}
        <ul className={styles.links}>
          <li><a href={replayHref}>{text.linkReplay}<LinkArrow /></a></li>
          {compareHref !== null && <li><a href={compareHref}>{text.linkCompare}<LinkArrow /></a></li>}
        </ul>
      </Section>
      <Section icon={icon(ClockIcon)} title={text.sessions} extra={s === null ? undefined : countHr(s.sessions.count, "sesija", "sesije", "sesija")}>
        {s === null ? summary === null ? null : <Unavailable />
          : bars.length === 0 ? <p className={styles.muted}>{text.sessionsEmpty}</p>
          : <ol className={styles.days} aria-label={text.sessionsLabel}>
            {bars.map((b) => (
              <li key={b.day} data-level={b.level}>
                <small aria-hidden="true">{b.minutes}</small><i aria-hidden="true" /><span aria-hidden="true">{b.day}</span>
                <span className="visually-hidden">{text.sessionDay(b.day, b.minutes)}</span>
              </li>
            ))}
          </ol>}
        {s && <p className={styles.muted}>{measure.sessions}{bars.length > 0 && ` ${measure.bars}`}</p>}
      </Section>
      <Section icon={icon(SendIcon)} title={text.submission}>
        <dl className={styles.legend}>
          <Row label={text.submittedAt} value={submittedAt === null ? text.notSubmittedYet : at(submittedAt)} />
          {span !== null && <Row label={text.firstEdit} value={at(span.from)} />}
          {span !== null && <Row label={text.lastEdit} value={at(span.to)} />}
          {s !== null && <Row label={text.largestPaste} value={largest === null ? text.noneAbove(threshold) : characters(largest)} />}
        </dl>
        {span && <p className={styles.muted}>{measure.period}</p>}
        {s === null && summary !== null && <Unavailable />}
      </Section>
      <Section icon={icon(PasteIcon)} title={text.inserts} extra={s === null ? undefined : String(s.pastes.listed.length)}>
        {s === null ? summary === null ? null : <Unavailable />
          : <>
            <p className={styles.muted}>{text.insertsRule(threshold)} {measure.pastes}</p>
            {s.pastes.listed.length === 0 ? <p className={styles.muted}>{text.insertsEmpty}</p>
              : <ol className={styles.inserts}>
                {s.pastes.listed.map((p, i) => <li key={`${p.at.from}:${i}`}><b>{i + 1}</b><span>{at(p.at.from)}</span><span>{characters(p.characters)}</span></li>)}
              </ol>}
            {s.pastes.smallerCount > 0 && <p className={styles.muted}>{text.insertsSmaller(s.pastes.smallerCount, threshold)}</p>}
          </>}
      </Section>
      <p className={`${styles.muted} ${styles.derived}`}>{text.factsDerived}</p>
    </div>
  );
}
