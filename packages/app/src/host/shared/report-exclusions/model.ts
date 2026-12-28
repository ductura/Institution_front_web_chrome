// The pure part of "Isključeno iz izvještaja" (IZVJ-UKLONI-IZVOR-LOGIKA; API 1.395.0, work.report-exclusions.*).
// Nothing here is summed, ranked or turned into a measure; the rows keep the server's order.
import { inBlockText } from "@/client/origin-segments";

import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";
import { kindLabel } from "../provenance/origin-model";
import { originText } from "../provenance/origin-messages.hr";
import type { OriginKind } from "../provenance/origin";

import { exclusionText as t } from "./messages.hr";

export const REASONS = ["assignment_template", "own_earlier_work", "quotation", "other"] as const;
export type ExclusionReason = (typeof REASONS)[number];
export type ExclusionRole = "teacher" | "mentor" | "seminar_teacher";

export type ExclusionTarget =
  | { readonly kind: "origin_segment"; readonly revision: number; readonly blockId: string; readonly start: number; readonly end: number }
  | { readonly kind: "assistant_match"; readonly segmentRef: string; readonly messageId: string };

export type Actor = { readonly name: string | null; readonly role: ExclusionRole };
export type Restoration = { readonly text: string; readonly restoredBy: Actor; readonly restoredAt: string };
export type Exclusion = {
  readonly exclusionId: string;
  readonly target: ExclusionTarget;
  readonly reason: ExclusionReason;
  readonly text: string;
  readonly excludedBy: Actor;
  readonly excludedAt: string;
  readonly restoration: Restoration | null;
};

/** An item the teacher may exclude: the target as the server takes it, and the words that name it on screen. */
export type Candidate = { readonly key: string; readonly label: string; readonly target: ExclusionTarget };

export const MAX_TEXT = 2000;

const REASON_LABELS: Record<ExclusionReason, string> = {
  assignment_template: t.reasonAssignmentTemplate,
  own_earlier_work: t.reasonOwnEarlierWork,
  quotation: t.reasonQuotation,
  other: t.reasonOther,
};
const ROLE_LABELS: Record<ExclusionRole, string> = { teacher: t.roleTeacher, mentor: t.roleMentor, seminar_teacher: t.roleSeminarTeacher };

export const reasonLabel = (reason: ExclusionReason): string => REASON_LABELS[reason];
export const reasonOptions = REASONS.map((value) => ({ value, label: REASON_LABELS[value] }));

/** The name when the provider gave one, the role in words when it did not (the account id never reaches the client). */
export const actorLabel = (actor: Actor): string => (actor.name === null ? ROLE_LABELS[actor.role] : `${actor.name} (${ROLE_LABELS[actor.role]})`);

/** One key per target: the same item has the same key whatever the exclusion that names it. */
export function targetKey(target: ExclusionTarget): string {
  return target.kind === "origin_segment"
    ? `o:${target.revision}:${target.blockId}:${target.start}:${target.end}`
    : `a:${target.segmentRef}:${target.messageId}`;
}

/** Keys of the items that have an active exclusion (not yet restored). */
export function activeKeys(exclusions: readonly Exclusion[]): ReadonlySet<string> {
  return new Set(exclusions.filter((e) => e.restoration === null).map((e) => targetKey(e.target)));
}

export type ExclusionRow = {
  readonly exclusionId: string;
  readonly item: string;
  readonly reason: string;
  readonly text: string;
  readonly excluded: string;
  readonly active: boolean;
  readonly restored: string | null;
};

/** The history in the server's order; a restoration stays on the row of its exclusion, nothing is deleted. */
export function exclusionRows(exclusions: readonly Exclusion[], labels: ReadonlyMap<string, string>, stamp: Stamp = DEFAULT_STAMP): readonly ExclusionRow[] {
  return exclusions.map((e) => ({
    exclusionId: e.exclusionId,
    item: labels.get(targetKey(e.target)) ?? fallbackLabel(e.target),
    reason: reasonLabel(e.reason),
    text: e.text,
    excluded: t.excludedBy(actorLabel(e.excludedBy), stamp.dateTime(e.excludedAt)),
    active: e.restoration === null,
    restored: e.restoration === null ? null : t.restoredBy(actorLabel(e.restoration.restoredBy), stamp.dateTime(e.restoration.restoredAt), e.restoration.text),
  }));
}

/**
 * Input without a key (dictation, an on-screen keyboard) comes as `pasted_unknown` with `unknownInput: true` and is
 * named apart, as in the marked text (`markKindOf`), never as a paste.
 */
const markLabel = ({ kind, unknownInput }: RangeIn): string =>
  kindLabel(kind === "pasted_unknown" && unknownInput === true ? "unknown_input" : (kind as OriginKind));

function fallbackLabel(target: ExclusionTarget): string {
  return target.kind === "origin_segment" ? t.targetRangeEarlier(target.start + 1, target.end) : t.targetMatchGone;
}

type RangeIn = { readonly blockId: string; readonly start: number; readonly end: number; readonly kind: string; readonly unknownInput?: boolean; readonly note?: number };
type FindingIn = { readonly segmentRef: string; readonly messageId: string };

/**
 * The items of the report that can be excluded: the marked ranges that are not typed (the ones the report
 * draws attention to) and the findings of the match with an answer of the assistant, in the server's order.
 * The block number counts the blocks as they first appear among the ranges; it names a place, never a size.
 * A range of a note (ED-POB-37) is not offered: the target names no note, so it would exclude the block's own words.
 */
export function candidatesOf(revision: number | null, ranges: readonly RangeIn[], findings: readonly FindingIn[]): readonly Candidate[] {
  const blocks = new Map<string, number>();
  const out: Candidate[] = [];
  if (revision !== null) {
    for (const r of ranges.filter(inBlockText)) {
      if (!blocks.has(r.blockId)) blocks.set(r.blockId, blocks.size + 1);
      if (r.kind === "typed") continue;
      const target: ExclusionTarget = { kind: "origin_segment", revision, blockId: r.blockId, start: r.start, end: r.end };
      out.push({ key: targetKey(target), target, label: t.targetRange(markLabel(r), blocks.get(r.blockId) ?? 1, r.start + 1, r.end) });
    }
  }
  findings.forEach((f, index) => {
    const target: ExclusionTarget = { kind: "assistant_match", segmentRef: f.segmentRef, messageId: f.messageId };
    out.push({ key: targetKey(target), target, label: t.targetMatch(index + 1) });
  });
  return out;
}

/** The labels of the candidates by key, for the history rows. */
export const labelMap = (candidates: readonly Candidate[]): ReadonlyMap<string, string> => new Map(candidates.map((c) => [c.key, c.label]));

export type TextCheck = { readonly ok: true; readonly text: string } | { readonly ok: false; readonly error: "empty" | "tooLong" | "badChars" };

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/u;

/** The text as the server takes it: 1 to 2000 characters, NFC, no control character but a new line and a tab. */
export function checkText(raw: string): TextCheck {
  const text = raw.normalize("NFC").trim();
  if (text.length === 0) return { ok: false, error: "empty" };
  if ([...text].length > MAX_TEXT) return { ok: false, error: "tooLong" };
  if (CONTROL.test(text)) return { ok: false, error: "badChars" };
  return { ok: true, text };
}
