// Pure rules of NF-5 PG-3, PG-5, PG-7 and PG-9 in "Pregled rada". No network call here. A fact the server does not
// give is said as unavailable, never invented (B-6). No row is ranked or counted by size; the order is the server's.
import type { CommentThread } from "../../../../../../../src/client/comments";
import type { DisputeKind, EventDispute } from "../../../../../../../src/client/event-disputes";
import type { ProcessSummaryV1 } from "../../../../../../../src/client/process-summary";
import { beforeText, declaredKind, inOrder, stepsNotReceivedLine, stepsNotReceivedOf, zagrebPair } from "../../../../../../../src/components/summary/steps-not-received";
import { zagrebOffset } from "../../../../../../../src/lib/i18n/zagreb";
import { DEFAULT_STAMP, type Stamp } from "../../../settings/region/region";
import type { WorkComment } from "../../comment-bank/model";
import type { SummaryDetails } from "../../n10/model";
import type { OriginComposition, OriginKind } from "../../../shared/provenance/origin";
import { kindLabel, shareOfBasis, unknownShares } from "../../../shared/provenance/origin-model";
import { studentReference } from "../../../shared/work-review/summary-fact";
import { pgMessages as t } from "./pg-messages.hr";

// ---- PG-3 ----

export type CompositionRow = {
  readonly kind: OriginKind; readonly label: string; readonly share: string; readonly means: string; readonly notMeans: string;
};

/** One row per kind with a share, in the closed order of the server rows; the inserted and the matched text are two rows. */
export function compositionRows(c: OriginComposition): readonly CompositionRow[] {
  return c.shares.filter((s) => s.codePoints > 0).map((s) => ({
    kind: s.kind, label: kindLabel(s.kind), share: `${shareOfBasis(s, c.basis)}, ${t.notProof}`, means: t.means[s.kind], notMeans: t.notMeans[s.kind],
  }));
}

/** Text of unknown origin asks for an explanation, not a sanction. */
export const hasUnknown = (c: OriginComposition): boolean => unknownShares(c).length > 0;

// ---- PG-5 ----

export type Place = { readonly key: string; readonly at: string; readonly when: string; readonly what: string };

const minute = (iso: string, stamp: Stamp): string => stamp.dateTime(iso);
const range = (from: string, to: string, stamp: Stamp): string => {
  const pair = zagrebPair(from, to, (iso) => minute(iso, stamp));
  return t.gapRange(pair.from, pair.to);
};

/** The important places of the record, from what the summary and its details state: pastes, transfers, imports, gaps; in time order. */
export function importantPlaces(summary: ProcessSummaryV1, details: SummaryDetails | null, stamp: Stamp = DEFAULT_STAMP): readonly Place[] {
  const places: Place[] = [
    ...summary.pastes.listed.map((p, i) => ({ key: `paste:${i}`, at: p.at.from, when: minute(p.at.from, stamp), what: t.paste(p.characters) })),
    ...summary.gaps.items.map((g, i) => ({
      key: `gap:${i}`, what: t.gap, at: inOrder(g.previousEndedAt, g.nextStartedAt) ? g.previousEndedAt : g.nextStartedAt,
      when: inOrder(g.previousEndedAt, g.nextStartedAt)
        ? range(g.previousEndedAt, g.nextStartedAt, stamp) : beforeText(minute(g.nextStartedAt, stamp)),
    })),
    ...stepsNotReceivedOf(summary).map((step, i) => {
      const from = step.previousEndedAt !== undefined && inOrder(step.previousEndedAt, step.nextStartedAt) ? step.previousEndedAt : null;
      return {
        key: `steps:${i}`, at: from ?? step.nextStartedAt,
        when: from === null ? beforeText(minute(step.nextStartedAt, stamp)) : range(from, step.nextStartedAt, stamp),
        what: `${stepsNotReceivedLine(step, (iso) => minute(iso, stamp), zagrebOffset)} ${declaredKind()}`,
      };
    }),
    ...(details?.keyEvents ?? []).map((e, i) => ({
      key: `event:${i}`, at: e.at.from, when: minute(e.at.from, stamp), what: e.kind === "import" ? t.importFile : t.transfer,
    })),
  ];
  // Equal timestamps give no further chronology. Stable sort keeps each source's order.
  return places.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

// ---- PG-7 ----

export type NoteRow = { readonly key: string; readonly event: string; readonly head: string; readonly text: string };

const NOTE_KIND: Record<DisputeKind, string> = { supplement: t.noteSupplement, dispute: t.noteDispute };

// The summary stores the zero-based slot, without a revision. Never resolve it
// against today's list or treat a different key format as a known fact.
function noteEvent(id: string): string | null {
  const match = /^(sessions|pastes|gaps)\/(0|[1-9][0-9]*)$/.exec(id);
  const position = Number(match?.[2]) + 1;
  if (!match || !Number.isSafeInteger(position)) return null;
  if (match[1] === "sessions") return t.summarySession(position);
  return match[1] === "pastes" ? t.summaryPaste(position) : t.summaryGap(position);
}

/** The student's notes in the order the server gave them. */
export function noteRows(disputes: readonly EventDispute[], stamp: Stamp = DEFAULT_STAMP, revision?: number): readonly NoteRow[] {
  // The same event keeps the same ordinal, in order of first appearance; no technical id reaches the screen.
  const ordinals = new Map<string, number>();
  return disputes.map((d) => {
    const label = studentReference(d.eventId, revision) ?? noteEvent(d.eventId);
    if (!label && !ordinals.has(d.eventId)) ordinals.set(d.eventId, ordinals.size + 1);
    return {
      key: d.id, event: label ?? t.eventOrdinal(ordinals.get(d.eventId)!),
      head: t.noteBy(NOTE_KIND[d.kind], stamp.dateTime(d.createdWindow)), text: d.text,
    };
  });
}

// ---- PG-9 ----

export type GivenRow = { readonly key: string; readonly at: string; readonly when: string; readonly what: string; readonly who: string; readonly state: "published" | "draft" | "student"; readonly deleted: boolean; readonly seenable: boolean; readonly commentId: string | null };

/** Comment id -> time the student first opened it; from work.seen-by-student.get, comments only. */
export function seenComments(items: readonly { readonly kind: string; readonly id: string; readonly firstSeenAt: string }[]): ReadonlyMap<string, string> {
  return new Map(items.filter((i) => i.kind === "comment").map((i) => [i.id, i.firstSeenAt]));
}

/** „Student je vidio, time”, or „Student još nije otvorio”; null where the line does not apply (drafts, replies, colleagues) or the read is missing. */
export function seenText(row: GivenRow, seen: ReadonlyMap<string, string> | null, stamp: Stamp = DEFAULT_STAMP): string | null {
  if (!row.seenable || seen === null || row.commentId === null) return null;
  const at = seen.get(row.commentId);
  return at === undefined ? t.seenNot : t.seenAt(stamp.dateTime(at));
}

/** Published comments of the threads and unpublished drafts, oldest first; a draft is marked „nije objavljeno”. */
export function givenRows(threads: readonly CommentThread[], drafts: readonly WorkComment[], stamp: Stamp = DEFAULT_STAMP): readonly GivenRow[] {
  const published: GivenRow[] = threads.flatMap((thread) => thread.comments.map((c) => ({
    key: `c:${c.id}`, at: c.createdWindow, when: stamp.dateTime(c.createdWindow), what: c.body ?? t.deleted,
    who: c.role === "student" ? t.givenStudent : c.isOwn ? t.givenOwn : t.givenColleague,
    state: c.role === "student" ? "student" as const : "published" as const, deleted: c.body === null,
    seenable: c.role !== "student" && c.isOwn && c.body !== null, commentId: c.id,
  })));
  const unpublished: GivenRow[] = drafts.filter((d) => d.state === "draft").map((d) => ({
    key: `d:${d.id}`, at: d.savedAt, when: stamp.dateTime(d.savedAt), what: d.body, who: t.givenDraftLabel, state: "draft" as const, deleted: false, seenable: false, commentId: null,
  }));
  return [...published, ...unpublished].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.key.localeCompare(b.key)));
}
