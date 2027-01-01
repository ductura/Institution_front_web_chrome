// Pure rules of N-10 "Sažetak procesa" (WEB-2157; INVENTAR-nastavnik 3.9, PARITET N-10 br. 17). Only what the
// server states is shown: no sum of paste sizes, no share, no comparison with the length of the work. A part the
// server does not give is `null` and the screen says it is not available. No network call here.
import { matchesSchema } from "../../../../../../src/client/schema-check";
import { HIDDEN_TIME } from "../../../../../../src/client/hidden-time";
import { countHr } from "../../../../../../src/lib/i18n/hr";
import { zagrebEpochMs, zagrebWall } from "../../../../../../src/lib/i18n/zagreb";
import type { ApiResult } from "../../../../../../src/client/api";
import type { ProcessSummaryV1, SummaryOutcome } from "../../../../../../src/client/process-summary";
import { gapCount, zagrebPair } from "../../../../../../src/components/summary/steps-not-received";
import { ORIGIN_KINDS, holdsThreshold, type OriginKind, type ThresholdKind } from "../../shared/provenance/origin";
import { matchText } from "../../shared/provenance/match-messages.hr";
import { percentHr } from "../../shared/provenance/origin-model";
import { n10Messages as text } from "./messages.hr";

export type Span = { readonly from: string; readonly to: string };
type DetailsBody = Extract<ApiResult<"projection.process-summary-details.post">, { ok: true }>["body"];
/** An import or a transfer from the AI assistant, as the contract names it. */
export type KeyEvent = { readonly kind: DetailsBody["keyEvents"][number]["kind"]; readonly at: Span };
export type SummaryDetails = { readonly activeEditingMinutes: number; readonly keyEvents: readonly KeyEvent[] };
export type SummaryProjection = { readonly summary: ProcessSummaryV1; readonly details: SummaryDetails };
/** The details response repeats the summary, not a revision. Different projections cannot share event links. */
export function agreesWith(summary: ProcessSummaryV1, projection: SummaryProjection): boolean {
  return summary === projection.summary || matchesSchema({ const: summary }, projection.summary);
}
export type DetailsOutcome = ({ readonly kind: "ok" } & SummaryProjection) | { readonly kind: "signedOut" | "notFound" | "unavailable" };
export type N10Version = { readonly kind: "checkpoint" | "submission"; readonly revision: number; readonly savedMinute: string | null };
export type VersionsOutcome = { readonly kind: "ready"; readonly versions: readonly N10Version[] } | { readonly kind: "signedOut" | "unavailable" };
/**
 * P-1 rule 12: one of three labels per origin kind. Since API 1.252.0 (NF-NAS-6-SRV, Daniel 8 Dec 2026) the server
 * also sends the share measured (X) and the faculty threshold (Y); NF-NAS-6B shows them beside the label as
 * „izmjereno X % prema pravilu Y %”. A row keeps X and Y only when both are sent.
 */
export type ThresholdState = "in_line" | "for_review" | "exceeded";
export type ThresholdRow = { readonly origin: ThresholdKind; readonly state: ThresholdState; readonly measuredPercent?: number; readonly thresholdPercent?: number };
/** A row as the contract gives it: the label, and X and Y when the server sends them; it may still name a kind without a threshold. */
export type ThresholdAnswerRow = Omit<ThresholdRow, "origin"> & { readonly origin: OriginKind };
/** R-155: which rules the comparison follows; absent from a server that does not say it yet. */
export type RulesBasis = NonNullable<Extract<ApiResult<"work.origin-thresholds-second.get">, { ok: true }>["body"]["rules"]>;
export type FacultyComparison = {
  readonly rows: readonly ThresholdRow[];
  readonly rules?: RulesBasis;
  /** When no kind can be displayed, distinguish a genuinely empty answer from rows omitted by D-343 or D-345. */
  readonly emptyComparison?: boolean;
};
export type ThresholdsOutcome = ({ readonly kind: "ok" } & FacultyComparison) | { readonly kind: "signedOut" | "notFound" | "unavailable" };

/** The student's own notes at the submission (C-5), as teacher.submission-notes.get gives them; read only. */
export type N10Note = {
  readonly id: string; readonly text: string; readonly createdAt: string;
  /** Present only on a source reported after the submission (R-146): the submitted version it is about. */
  readonly selfReport?: { readonly revision: number };
};
export type NotesOutcome = { readonly kind: "ok"; readonly notes: readonly N10Note[] } | { readonly kind: "signedOut" | "notFound" | "unavailable" };

export interface N10Port {
  summary(documentId: string): Promise<SummaryOutcome>;
  details(documentId: string): Promise<DetailsOutcome>;
  versions(documentId: string): Promise<VersionsOutcome>;
  /** work.origin-thresholds-second.get; a port without it shows no faculty rules. */
  thresholds?(documentId: string): Promise<ThresholdsOutcome>;
  /** teacher.submission-notes.get (NAS-51); a port without it says the notes are not available. */
  notes?(documentId: string): Promise<NotesOutcome>;
}

export type N10Read =
  | { readonly kind: "ready"; readonly summary: ProcessSummaryV1; readonly details: SummaryDetails | null; readonly versions: readonly N10Version[] | null; readonly thresholds?: FacultyComparison; readonly notes?: readonly N10Note[] }
  | { readonly kind: "empty"; readonly thresholds?: FacultyComparison; readonly notes?: readonly N10Note[] }
  | { readonly kind: "signedOut" }
  | { readonly kind: "notFound" }
  | { readonly kind: "unavailable" };

async function safe<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch {
    return fallback;
  }
}

/** A summary with nothing recorded: no session, no paste, no gap. */
export const isEmpty = (s: ProcessSummaryV1): boolean =>
  s.sessions.count === 0 && s.pastes.listed.length === 0 && s.pastes.smallerCount === 0 && gapCount(s) === 0;

/**
 * The summary is required; the details and the versions only add sections. A details answer for another
 * summary (its summary differs) is dropped, so two reads never mix into one screen.
 */
export async function loadSummary(port: N10Port, documentId: string): Promise<N10Read> {
  const [summary, details, versions, thresholds, notes] = await Promise.all([
    safe(() => port.summary(documentId), { kind: "unavailable" } as SummaryOutcome),
    safe(() => port.details(documentId), { kind: "unavailable" } as DetailsOutcome),
    safe(() => port.versions(documentId), { kind: "unavailable" } as VersionsOutcome),
    safe(async () => (port.thresholds === undefined ? NO_THRESHOLDS : port.thresholds(documentId)), NO_THRESHOLDS),
    safe(async () => (port.notes === undefined ? NO_NOTES : port.notes(documentId)), NO_NOTES),
  ]);
  if (summary.kind !== "ok") return { kind: summary.kind };
  // Notes and the basis of comparison are independent of recorded events. An empty record carries no measurements.
  const empty = isEmpty(summary.summary);
  const comparison: { thresholds?: FacultyComparison } = {};
  if (thresholds.kind === "ok" && (thresholds.rules || (!empty && thresholds.rows.length > 0))) {
    const { rows, rules, emptyComparison } = thresholds;
    comparison.thresholds = {
      rows: empty ? [] : rows,
      ...(rules && { rules }),
      ...(empty && rows.length > 0 ? { emptyComparison: false } : emptyComparison !== undefined && { emptyComparison }),
    };
  }
  if (empty) return { kind: "empty", ...comparison, ...(notes.kind === "ok" ? { notes: notes.notes } : {}) };
  return {
    kind: "ready",
    summary: summary.summary,
    details: details.kind === "ok" && agreesWith(summary.summary, details) ? details.details : null,
    versions: versions.kind === "ready" ? versions.versions : null,
    ...comparison,
    // Absent when the notes could not be read: the screen then says so instead of "no notes".
    ...(notes.kind === "ok" ? { notes: notes.notes } : {}),
  };
}

const NO_THRESHOLDS: ThresholdsOutcome = { kind: "ok", rows: [] };
const NO_NOTES: NotesOutcome = { kind: "unavailable" };

/**
 * The comparison in the order of the closed list of origin kinds, so the screen never sorts kinds by their state.
 * An answer naming a kind twice, or a label that contradicts X and Y (in_line is exactly X <= Y), is not usable
 * (`null`), so two states of one kind or a state the numbers do not support never reach the screen. X and Y are
 * kept together or not at all (NF-NAS-6B). A row of `typed` (D-345) or `unknown_input` (D-343) from an
 * older server is left out once the answer is checked: those kinds hold no threshold any more.
 */
export function thresholdRows(comparison: readonly ThresholdAnswerRow[]): readonly ThresholdRow[] | null {
  const origins = comparison.map((row) => row.origin);
  if (new Set(origins).size !== origins.length) return null;
  if (comparison.some((row) => !labelAgrees(row))) return null;
  return comparison
    .filter((row): row is ThresholdRow => holdsThreshold(row.origin))
    .sort((a, b) => ORIGIN_KINDS.indexOf(a.origin) - ORIGIN_KINDS.indexOf(b.origin))
    .map(({ origin, state, measuredPercent: x, thresholdPercent: y }) =>
      (x === undefined || y === undefined ? { origin, state } : { origin, state, measuredPercent: x, thresholdPercent: y }));
}

/**
 * NF-NAS-6B: „izmjereno 24 % prema pravilu 20 %, nije dokaz autorstva”; null when the server sent no X and Y. X has
 * the basis of the composition (all recorded inputs, Ductus#2064 c.7501596642); C-6: every figure says it is no proof.
 */
export function measuredLine(row: ThresholdRow): string | null {
  const { measuredPercent: x, thresholdPercent: y } = row;
  if (x === undefined || y === undefined) return null;
  const measured = percentHr(x, 0);
  const rule = percentHr(y, 0);
  const sameDisplay = atEdge(row);
  const figures = sameDisplay && x !== y ? text.rulesRounded(measured, rule) : text.rulesMeasured(measured, rule);
  const line = `${figures}, ${matchText.notProof}`;
  if (!sameDisplay) return line;
  // Compare only the supplied X and Y. The server may already have rounded X.
  const relation = x === y ? text.rulesEqual : x > y ? text.rulesAbove : text.rulesBelow;
  return `${line}. ${text.rulesAtEdge} ${relation}`;
}

/** R-113: the figures read the same as shown (one decimal), including equality. */
export const atEdge = ({ measuredPercent: x, thresholdPercent: y }: ThresholdRow): boolean =>
  x !== undefined && y !== undefined && percentHr(x, 0) === percentHr(y, 0);

/** R-155: one sentence on the rules the comparison follows; null when the server does not say it. */
export function rulesLine({ rows, rules, emptyComparison = rows.length === 0 }: FacultyComparison): string | null {
  if (rules === undefined) return null;
  if (rules.basis === "unknown") return text.rulesUnknown;
  if (rules.basis === "current") return emptyComparison ? text.rulesNoneCurrent : text.rulesCurrent;
  const held = emptyComparison ? text.rulesNoneAtSubmission : text.rulesAtSubmission;
  return rules.changedSince ? `${held} ${text.rulesChangedSince}` : held;
}

/** Without a comparison: what is known of the rules of the submission, else `noneNow` (no rules are set now). */
export const noComparisonLine = (c: FacultyComparison, noneNow: string): string =>
  (c.rules === undefined || (c.rules.basis === "current" && c.emptyComparison !== false) ? noneNow : rulesLine(c) ?? noneNow);

function labelAgrees({ state, measuredPercent: x, thresholdPercent: y }: ThresholdAnswerRow): boolean {
  if (x === undefined || y === undefined) return true;
  return (state === "in_line") === (x <= y);
}

const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

function wall(iso: string, padHour = false): { date: string; time: string } | null {
  const ms = zagrebEpochMs(iso);
  if (ms === null) return null;
  const w = zagrebWall(ms);
  return { date: `${w.day}. ${w.month}. ${w.year}.`, time: `${padHour ? pad2(w.hour) : w.hour}:${pad2(w.minute)}` };
}

/** `20. 10. 2026. u 18:05` (prototype form). */
export function at(iso: string): string {
  const w = wall(iso);
  return w === null ? iso : `${w.date} u ${w.time}`;
}

/** The student's declared gap uses a two-digit hour, including after midnight. */
export function declaredAt(iso: string): string {
  const w = wall(iso, true);
  return w === null ? iso : `${w.date} u ${w.time}`;
}

/** `20. 10. 2026., 18:05 do 19:40`; both dates when the day changes. */
export function sessionLine(span: Span): string {
  const from = wall(span.from), to = wall(span.to);
  if (from === null || to === null) return `${span.from} – ${span.to}`;
  if (from.date !== to.date) return `${from.date}, ${from.time} do ${to.date}, ${to.time}`;
  const times = zagrebPair(span.from, span.to, (iso) => iso === span.from ? from.time : to.time);
  return `${from.date}, ${times.from} do ${times.to}`;
}

/** `22. 10. 2026., odsječak oko 10:35`; a segment spanning minutes is given as its range. */
export function segmentLine(span: Span): string {
  const from = wall(span.from), to = wall(span.to);
  if (from === null || to === null) return `${span.from} – ${span.to}`;
  if (from.date === to.date && from.time === to.time) return `${from.date}, odsječak oko ${from.time}`;
  return from.date === to.date ? `${from.date}, odsječak od ${from.time} do ${to.time}` : `${from.date}, odsječak od ${from.time} do ${to.date}, ${to.time}`;
}

/** First and last recorded event: the earliest start and the latest end of the sessions. */
export function period(items: readonly Span[]): Span | null {
  if (items.length === 0) return null;
  let from = items[0]!.from, to = items[0]!.to;
  for (const s of items) {
    if (s.from < from) from = s.from;
    if (s.to > to) to = s.to;
  }
  return { from, to };
}

export const sessionsCount = (n: number): string => countHr(n, "sesija", "sesije", "sesija");
export const sessionsGenitive = (n: number): string => countHr(n, "sesije", "sesije", "sesija");
export const minutesGenitive = (n: number): string => countHr(n, "minute", "minute", "minuta");
export const characters = (n: number): string => countHr(n, "znak", "znaka", "znakova");
export const charactersGenitive = (n: number): string => countHr(n, "znaka", "znaka", "znakova");

/** `8 h 05 min`, `45 min`. */
export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h === 0 ? `${m} min` : `${h} h ${pad2(m)} min`;
}

export type VersionLine = { readonly revision: number; readonly line: string };

/**
 * Submitted versions, oldest first. As on N-11 (WEB-2160), the newest submission is the submitted work and
 * every older one was sent for review; checkpoints are not versions here.
 */
export function versionLines(versions: readonly N10Version[]): readonly VersionLine[] {
  const byRevision = new Map<number, N10Version>();
  for (const v of versions) if (v.kind === "submission") byRevision.set(v.revision, v);
  const sorted = [...byRevision.values()].sort((a, b) => a.revision - b.revision);
  return sorted.map((v, i) => ({
    revision: v.revision,
    line: `${v.savedMinute === null ? HIDDEN_TIME : at(v.savedMinute)}, ${i === sorted.length - 1 ? text.versionSubmitted : text.versionSent}`,
  }));
}

/** Transfers from the AI assistant, in the server's order. */
export const assistantTransfers = (details: SummaryDetails): readonly Span[] =>
  details.keyEvents.filter((e) => e.kind === "ai-transfer").map((e) => e.at);
