import { summaryFacts, summaryReference as t } from "./summary-facts.hr";

export type SummaryFact = keyof typeof summaryFacts;

// Every key is scoped to the work by the API. No values are inferred from a
// reference: it is written by the student and need not be a genuine event.
export function factKey(fact: SummaryFact, revision: number): string | null {
  return Number.isSafeInteger(revision) && revision > 0 ? `summary/v1/${revision}/${fact}` : null;
}

export function factLabel(fact: SummaryFact, revision: number): string {
  const label = summaryFacts[fact];
  return fact === "assistant" || fact === "shares" ? t.topic(label, revision) : t.scope(label, revision);
}

export function studentReference(key: string, revision?: number): string | null {
  const match = /^summary\/v1\/([1-9][0-9]*)\/([a-z]+)$/.exec(key);
  if (!match || !Object.hasOwn(summaryFacts, match[2]!)) return null;
  const fact = match[2] as SummaryFact;
  if (revision === undefined || factKey(fact, revision) !== key) return t.other;
  return t.student(factLabel(fact, revision));
}
