"use client";

import { Button, Card, LinkArrow, Tag } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { summaryMeasures as measure } from "../../../shared/work-review/summary-measures.hr";
import { readAssistantMatch, type MatchCall } from "../../../shared/provenance/contract";
import type { MatchRead } from "../../../shared/provenance/match-model";
import { Kv } from "../../../shared/work-page/WorkPage";
import { gapCount } from "../../../../../../../src/components/summary/steps-not-received";
import { agreesWith, assistantTransfers, noComparisonLine, rulesLine, sessionsCount } from "../../n10/model";
import { matchPart, matchShareLine, partOf, ruleLines, type Outcome, type Part } from "./model";
import type { ReviewReads } from "./read";
import { reviewMessages as t } from "./messages.hr";
import { n10Messages as n10 } from "../../n10/messages.hr";
import stack from "../card-stack.module.css";

/** One read per part, each with its own retry; a failed part never hides the others (PG-4). */
function usePart<T>(read: () => Promise<Part<T>>, key: string): [Part<T>, () => void] {
  const [part, setPart] = useState<Part<T>>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setPart({ kind: "loading" });
    void read().then((next) => { if (live) setPart(next); }, () => { if (live) setPart({ kind: "error" }); });
    return () => { live = false; };
    // `read` is rebuilt on every render; the key names what it reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  return [part, () => setAttempt((n) => n + 1)];
}

const asPart = <T,>(outcome: Promise<Outcome<T>>): Promise<Part<T>> => outcome.then(partOf);

/** The block of one part: its heading, then the value, "not given" with its reason, or the error with a retry. */
export function PartBlock<T>({ id, title, part, onRetry, children }: {
  id: string; title: string; part: Part<T>; onRetry: () => void; children: (value: T) => ReactNode;
}) {
  return (
    <div data-part={id} data-state={part.kind}>
      <Card level={2} title={title}>
        <div className={stack.stack}>
          {part.kind === "ready" ? children(part.value)
            : part.kind === "loading" ? <p className="meta" role="status">{t.partLoading}</p>
            : part.kind === "notGiven" ? <><p className="note">{t.notGiven}</p><p className="meta">{t.notGivenReason}</p></>
            : part.kind === "signedOut" ? <p className="note" role="alert">{t.signedOut}</p>
            : <>
              <p className="note" role="alert">{t.partError(title)}</p>
              <div className={stack.acts}><Button tone="secondary" size="small" onClick={onRetry}>{t.retry}</Button></div>
            </>}
        </div>
      </Card>
    </div>
  );
}

/**
 * PG-4 "Sažetak" of the work review: record state, the Asistent (counts only, no provider or model, Q-10), the
 * match with an answer of the Asistent and faculty rules; the input rhythm stays out (NF5-Q4). Every part is read on its own, so
 * "Trenutačno nije dostupno" (the server does not give the part) reads apart from an error with a retry.
 */
export default function ProcessOverview({ documentId, reads, matchCall = readAssistantMatch, summaryHref, declarationHref }: {
  documentId: string; reads: ReviewReads; matchCall?: MatchCall; summaryHref: string; declarationHref: string;
}) {
  const [summary, retrySummary] = usePart(() => asPart(reads.summary(documentId)), `summary:${documentId}`);
  const [projection, retryDetails] = usePart(() => asPart(reads.details(documentId)), `details:${documentId}`);
  const [match, retryMatch] = usePart(() => matchCall(documentId).then((r: MatchRead) => matchPart(r)), `match:${documentId}`);
  const [rules, retryRules] = usePart(() => asPart(reads.thresholds(documentId)), `rules:${documentId}`);
  const mismatch = projection.kind === "ready" && summary.kind === "ready" && !agreesWith(summary.value, projection.value);
  const retryProjection = () => {
    if (mismatch) retrySummary();
    retryDetails();
  };
  const details = projection.kind !== "ready" ? projection
    : summary.kind === "loading" || summary.kind === "signedOut" ? summary
    : mismatch ? { kind: "error" as const }
    : { kind: "ready" as const, value: projection.value.details };
  const conversations = match.kind === "ready" ? match.value.conversations : null;

  return (
    <div data-review-summary className={stack.cards}>
      <Card level={2} title={t.tabSummary}>
        <div className={stack.stack}>
          <p className="meta">{t.summaryIntro}</p>
          <p><a href={summaryHref}>{t.summaryFull}<LinkArrow /></a></p>
        </div>
      </Card>
      <PartBlock id="pg-record" title={t.recordHeading} part={summary} onRetry={retrySummary}>
        {(s) => s.sessions.count === 0 && s.pastes.listed.length === 0 && gapCount(s) === 0 && s.recordState === "complete"
          ? <p className="note">{t.recordEmpty}</p>
          : <>
            <p>{s.recordState === "complete" ? t.recordComplete : t.recordGaps(gapCount(s))} <Tag>{n10.derived}</Tag></p>
            <p className="meta">{measure.gaps}</p>
            <Kv label={t.sessions}>{sessionsCount(s.sessions.count)}</Kv>
            <p className="meta">{measure.sessions}</p>
            <p>{t.pastes(s.pastes.listed.length, s.pastes.listedAboveCharacters)}</p>
            <p className="meta">{measure.pastes}</p>
          </>}
      </PartBlock>
      <PartBlock id="pg-assistant" title={t.assistantHeading} part={details} onRetry={retryProjection}>
        {(d) => <>
          <Kv label={t.assistantTransfers}>{assistantTransfers(d).length}</Kv>
          <p className="meta">{measure.transfers}</p>
          <Kv label={t.assistantConversations}>{conversations ?? t.notGiven}</Kv>
          {conversations !== null && <p className="meta">{measure.attached}</p>}
          <p className="meta">{t.assistantNote}</p>
          <p><a href={declarationHref}>{t.assistantDeclaration}<LinkArrow /></a></p>
        </>}
      </PartBlock>
      <PartBlock id="pg-match" title={t.matchHeading} part={match} onRetry={retryMatch}>
        {(m) => m.findings === 0 && m.percent <= 0 ? <p>{t.matchNone}</p> : <>
          <p>{t.matchFindings(m.findings)}</p>
          {matchShareLine(m.percent, m.counts) !== null && <p>{matchShareLine(m.percent, m.counts)}</p>}
          <p className="note">{t.matchNote}</p>
        </>}
      </PartBlock>
      <PartBlock id="pg-rules" title={t.rulesHeading} part={rules} onRetry={retryRules}>
        {(c) => c.rows.length === 0 ? <p className="meta">{noComparisonLine(c, t.rulesNone)}</p> : <>
          <ul>{ruleLines(c.rows).map((line) => <li key={line}>{line}</li>)}</ul>
          {rulesLine(c) !== null && <p className="meta">{rulesLine(c)}</p>}
          <p className="meta">{t.rulesNote} {n10.rulesMethod} {n10.rulesLimits}</p>
        </>}
      </PartBlock>
    </div>
  );
}
