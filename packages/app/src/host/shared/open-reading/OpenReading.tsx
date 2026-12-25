import { useId } from "react";

import type { EvidenceSourceV4 } from "@/domain/forensics/evidence-segment-v2";

import { openReadingMessages as t, type OpenFact } from "./messages.hr";

const FACT_OF: Partial<Record<EvidenceSourceV4, OpenFact>> = {
  paste: "paste", drop: "paste", import: "import", "ai-transfer": "assistant", "keyless-input": "keyless", "system-replacement": "keyless", unattributed: "unobserved",
};

/**
 * What there is to talk about at one change. What the record itself names (an accepted suggestion, a restored version) needs no
 * explaining, and typing is nothing to ask about: both give none.
 */
export function openFactsOf(change: { source: EvidenceSourceV4; suggestion?: unknown; restore?: unknown; studio?: unknown }, afterGap: boolean): OpenFact[] {
  const named = change.suggestion !== undefined || change.restore !== undefined || Boolean(change.studio);
  const fact = named ? undefined : FACT_OF[change.source];
  return [...(afterGap ? ["gap" as const] : []), ...(fact === undefined ? [] : [fact])];
}

/** R-119: the same words for the student and the teacher; no weight, no count and no conclusion. */
export function OpenReading({ facts, className }: { facts: readonly OpenFact[]; className?: string | undefined }) {
  const id = useId();
  if (facts.length === 0) return null;
  return (
    <details className={className} data-open-reading="">
      <summary>{t.title}</summary>
      {facts.map((fact) => {
        const { limit, explanations, questions } = t.facts[fact];
        return (
          <div key={fact}>
            <p>{limit}</p>
            <p id={`${id}${fact}e`}><b>{t.explanations}</b></p>
            <ul aria-labelledby={`${id}${fact}e`}>{explanations.map((x) => <li key={x}>{x}</li>)}</ul>
            <p id={`${id}${fact}q`}><b>{t.questions}</b></p>
            <ul aria-labelledby={`${id}${fact}q`}>{questions.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        );
      })}
      <p>{t.order}</p>
    </details>
  );
}
