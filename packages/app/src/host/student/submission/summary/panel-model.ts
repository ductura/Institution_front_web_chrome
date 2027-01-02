import type { ProcessSummaryV1 } from "../../../../../../../src/client/process-summary.ts";
import { inOrder, stepsNotReceivedLine, stepsNotReceivedOf, zagrebPair } from "../../../../../../../src/components/summary/steps-not-received.ts";
import { countHr } from "../../../../../../../src/lib/i18n/hr.ts";
import { zagrebOffset } from "../../../../../../../src/lib/i18n/zagreb.ts";

import { atOf, clockOf, dayOf } from "../steps/time";
import { summaryText as t } from "./messages.hr";

// WEB-2108 (PD-1): the eleven sections of the process summary as text, from
// the server's summary and nothing else. What the summary does not carry
// (versions, AI transfers, the declaration's blocks) is said to be
// unavailable, never invented. Pure, so the student and the teacher get the
// same text for the same record (PRODUCT §5 rule 5).

type Span = { readonly from: string; readonly to: string };
type Forms = { readonly one: string; readonly few: string; readonly many: string };

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
const count = (n: number, forms: Forms) => countHr(n, forms.one, forms.few, forms.many);

/** "28. 10. 2026. u 10:50", Europe/Zagreb as the prototype writes it; the raw text when it cannot be read. */
export function at(iso: string): string {
  return atOf(iso);
}

/** "20. 10. do 5. 11. 2026." (the year once when both ends share it), the prototype's "Do sada" range. */
function range(from: string, to: string): string {
  const a = dayOf(from);
  const b = dayOf(to);
  if (a === null || b === null) return fill(t.period.range, { from, to });
  const shared = a.slice(-5) === b.slice(-5);
  return fill(t.period.range, { from: shared ? a.slice(0, -5).trimEnd() : a, to: b });
}

/** "9:30": the hour without a leading zero, as the prototype's list of sessions has it. */
function hourOf(iso: string): string {
  const clock = clockOf(iso);
  return clock === null ? iso : clock.replace(/^0/, "");
}

/** "28. 10. 2026., 9:30 do 10:50"; both dates when the day changes. */
export function spanText(span: Span, template: string = t.sessions.span): string {
  const from = dayOf(span.from);
  const to = dayOf(span.to);
  if (from === null || to === null) return fill(template, { from: span.from, to: span.to });
  if (from === to) {
    const times = zagrebPair(span.from, span.to, hourOf);
    return fill(template, { from: `${from}, ${times.from}`, to: times.to });
  }
  return fill(template, { from: `${from}, ${hourOf(span.from)}`, to: `${to}, ${hourOf(span.to)}` });
}

/** "22. 10. 2026., odsječak oko 10:35": the paste is rounded to the middle of its segment. */
export function pasteWhen(span: Span, template: string = t.pastes.when): string {
  const a = Date.parse(span.from);
  const b = Date.parse(span.to);
  const middle = new Date(Number.isFinite(a) && Number.isFinite(b) ? Math.round((a + b) / 2 / 60_000) * 60_000 : a).toISOString();
  const day = dayOf(middle);
  const clock = clockOf(middle);
  return day === null || clock === null ? span.from : fill(template, { day, clock: clock.replace(/^0/, "") });
}

/** "8 h 05 min", the duration in whole minutes. */
export function durationText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours === 0 ? `${rest} min` : `${hours} h ${String(rest).padStart(2, "0")} min`;
}

function minutesOf(spans: readonly Span[], gaps: ProcessSummaryV1["gaps"]["items"]): number {
  // SummaryRead has no active minutes. Count session spans with pauses, excluding observed gaps.
  // Sweep the endpoints once after sorting, even when the device clocks put sessions out of order.
  const edges: { at: number; sessions: number; gaps: number }[] = [];
  let total = 0;
  for (const span of spans) {
    const from = Date.parse(span.from), to = Date.parse(span.to);
    if (!(from < to)) continue;
    if (gaps.length === 0) total += to - from;
    else edges.push({ at: from, sessions: 1, gaps: 0 }, { at: to, sessions: -1, gaps: 0 });
  }
  for (const gap of gaps) {
    const from = Date.parse(gap.previousEndedAt), to = Date.parse(gap.nextStartedAt);
    if (from < to) edges.push({ at: from, sessions: 0, gaps: 1 }, { at: to, sessions: 0, gaps: -1 });
  }
  edges.sort((a, b) => a.at - b.at);
  let previous = 0, active = 0, missing = 0;
  for (const edge of edges) {
    if (missing === 0) total += (edge.at - previous) * active;
    active += edge.sessions;
    missing += edge.gaps;
    previous = edge.at;
  }
  return Math.round(total / 60_000);
}

export type PanelContext = { readonly submitted: boolean };

export type Period =
  | { readonly kind: "none"; readonly text: string }
  | { readonly kind: "rows"; readonly rows: readonly { readonly label: string; readonly value: string }[] };

export type PanelSections = {
  readonly intro?: string;
  readonly period: Period;
  readonly sessions: { readonly value: string; readonly meta: string; readonly list: readonly string[] };
  readonly editing: { readonly label: string; readonly value: string };
  readonly pastes: { readonly items: readonly string[]; readonly meta: string };
  /** `declared`: breaks the browser reported (OS-2), listed after the observed ones; no supplement or dispute on them. */
  readonly gaps: { readonly items: readonly string[]; readonly declared: readonly string[]; readonly hint?: string };
  readonly record: { readonly state: string; readonly unchanged?: string };
};

/** Sections 1, 2, 3, 5, 7 and 10 of PD-1 from the summary; the rest need no summary or are unavailable. */
type GapTemplates = {
  readonly item: string; readonly itemBefore: string;
  readonly steps?: { readonly at: string; readonly before: string; readonly between: string };
};

/** OS-2: every gap of the record with its times, the same for the summary and the receipt; a receipt in English gives its own words. */
export function gapLines(summary: ProcessSummaryV1, clock: (iso: string) => string = at, words: GapTemplates = t.gaps) {
  return {
    observed: summary.gaps.items.map((g) => inOrder(g.previousEndedAt, g.nextStartedAt)
      ? fill(words.item, zagrebPair(g.previousEndedAt, g.nextStartedAt, clock))
      : fill(words.itemBefore, { to: clock(g.nextStartedAt) })),
    declared: stepsNotReceivedOf(summary).map((step) => stepsNotReceivedLine(step, clock, zagrebOffset, words.steps)),
  };
}

export function panelSections(summary: ProcessSummaryV1, { submitted }: PanelContext): PanelSections {
  const { sessions, pastes, gaps } = summary;
  const items = sessions.items;
  const hasGaps = summary.recordState === "has_gaps";
  const listedGaps = gapLines(summary);
  const first = items.reduce<string | null>((min, s) => (min === null || s.from < min ? s.from : min), null);
  const last = items.reduce<string | null>((max, s) => (max === null || s.to > max ? s.to : max), null);
  let period: Period;
  if (first === null || last === null) period = { kind: "none", text: t.period.none };
  else if (submitted) {
    const times = zagrebPair(first, last, at);
    period = { kind: "rows", rows: [{ label: t.period.first, value: times.from }, { label: t.period.last, value: times.to }] };
  } else period = { kind: "rows", rows: [{ label: t.period.soFar, value: range(first, last) }] };
  return {
    intro: submitted ? undefined : t.beforeSubmit,
    period,
    sessions: {
      value: count(sessions.count, t.sessions.forms),
      meta: fill(t.sessions.meta, { n: sessions.breakAboveMinutes }) + (gaps.items.length > 0 ? t.sessions.gapNotCounted : ""),
      list: items.map((s) => spanText(s)),
    },
    editing: {
      label: fill(t.editing.label, { n: count(sessions.count, t.editing.forms) }),
      value: durationText(minutesOf(items, gaps.items)),
    },
    pastes: {
      items: pastes.listed.map((p) => fill(t.pastes.item, { at: pasteWhen(p.at), n: count(p.characters, t.pastes.forms) })),
      meta: fill(t.pastes.meta, { n: pastes.listedAboveCharacters }),
    },
    gaps: {
      items: listedGaps.observed,
      declared: listedGaps.declared,
      hint: gaps.items.length > 0 && !submitted ? t.gaps.noteHint : undefined,
    },
    record: { state: hasGaps ? t.record.hasGaps : t.record.complete, unchanged: submitted ? t.record.unchanged : undefined },
  };
}

