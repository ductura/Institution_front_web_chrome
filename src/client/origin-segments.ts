// The ranges of origin of one revision (PM1-R01, F4-PM1-R01; origin-segments-v1) behind a port.
// `work.origin-segments.post` records, once per revision and only by the student who owns the work,
// where each range of each text block came from (typed, pasted_*, imported_file, assistant_*);
// `work.origin-segments.get` reads them back for the same work. The route is the server's as merged
// (SRV, ZD409, append-only); this file only calls it. A range never carries text: a block id, two
// offsets in code points and a kind from the closed list.

import { createApi, type ApiResult } from "./api";
import { ORIGIN_KINDS, type OriginKind } from "./input-rhythm";

/**
 * The kinds a range may have in the editor: the closed list of origins and `unknown_input`, text the
 * editor took in without a source it could confirm (no key, no paste, no import, no assistant). On the
 * wire it is `pasted_unknown` with `unknownInput: true` (ORIG-VRSTA-SRV), so the composition and the
 * thresholds count it as pasted, source unknown; the rhythm keeps the six origins.
 */
export const SEGMENT_KINDS = [...ORIGIN_KINDS, "unknown_input"] as const;
export type SegmentKind = (typeof SEGMENT_KINDS)[number];

export type OriginSegment = {
  readonly blockId: string;
  /** Code points from the start of the block's text, as `textBlocksOf` counts them. */
  readonly start: number;
  readonly end: number;
  readonly kind: SegmentKind;
};

/** The contract's `maxItems` for one revision. */
export const MAX_ORIGIN_SEGMENTS = 10_000;
/** The contract's pattern of a block id (a UUID, versions 1 to 8). */
export const BLOCK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_END = 10_000_000;

/**
 * What the server answered. `already` is 409: the revision has its ranges (append-only), so
 * nothing is sent for it again. `rejected` is 422 or an input the client refused before sending.
 */
export type OriginRecordAnswer =
  | { readonly kind: "recorded"; readonly revision: number; readonly recorded: number }
  | { readonly kind: "already" | "notFound" | "rejected" | "signedOut" | "unavailable" | "empty" };

/**
 * The ranges the server keeps for the latest (or the asked) revision of the work, or nothing it could say. `segments`
 * are the ranges of the blocks' own text; `inNotes`, present only when there are any, is the number of ranges the
 * revision has in the text of notes (ED-POB-37), so a revision with those alone is not one without ranges.
 */
export type OriginStoredAnswer =
  | { readonly kind: "ready"; readonly revision: number | null; readonly segments: readonly OriginSegment[]; readonly inNotes?: number }
  | { readonly kind: "unavailable" };

export interface OriginSegmentsPort {
  record(documentId: string, revision: number, segments: readonly OriginSegment[]): Promise<OriginRecordAnswer>;
  /** `revision`: that revision's ranges (ORIG-VRACANJE-WEB: the version a restore brings back); none: the latest. */
  stored(documentId: string, revision?: number): Promise<OriginStoredAnswer>;
}

type Call = ReturnType<typeof createApi>;

const isKind = (value: unknown): value is SegmentKind => (SEGMENT_KINDS as readonly unknown[]).includes(value);

/** A range the contract takes: a block id of the pattern, 0 <= start < end <= 10 000 000, a known kind. */
export function isValidSegment(segment: OriginSegment): boolean {
  return BLOCK_ID.test(segment.blockId) && Number.isInteger(segment.start) && Number.isInteger(segment.end) &&
    segment.start >= 0 && segment.end > segment.start && segment.end <= MAX_END && isKind(segment.kind);
}

/**
 * ED-POB-37 (API 1.503.0): whether a range stands in the block's own text. With `note` its offsets count the text of
 * that note (footnote) of the block, so laid over the block they would mark words the range says nothing about.
 */
export const inBlockText = (range: { readonly note?: number }): boolean => range.note === undefined;

/** A range as origin-segments-v1 carries it: `unknown_input` is `pasted_unknown` with `unknownInput: true`. */
type WireSegment = {
  readonly blockId: string;
  readonly start: number;
  readonly end: number;
  readonly kind: OriginKind;
  readonly unknownInput?: true;
};

/** An `unknown_input` range leaves as `pasted_unknown` flagged `unknownInput`: counted as pasted, never typed. */
export function toWire({ blockId, start, end, kind }: OriginSegment): WireSegment {
  return kind === "unknown_input"
    ? { blockId, start, end, kind: "pasted_unknown", unknownInput: true }
    : { blockId, start, end, kind };
}

export function fromWire({ blockId, start, end, kind, unknownInput }: WireSegment): OriginSegment {
  return { blockId, start, end, kind: kind === "pasted_unknown" && unknownInput === true ? "unknown_input" : kind };
}

/** The answer of work.origin-segments.post; only a 201 counts as recorded. */
export function recordedOf(result: ApiResult<"work.origin-segments.post">): OriginRecordAnswer {
  if (result.ok) return { kind: "recorded", revision: result.body.revision, recorded: result.body.recorded };
  if (result.status === 401) return { kind: "signedOut" };
  if (result.status === 404) return { kind: "notFound" };
  if (result.status === 409) return { kind: "already" };
  if (result.status === 422 || result.status === 0) return { kind: "rejected" };
  return { kind: "unavailable" };
}

/**
 * The port over the server. Nothing here throws, and nothing is sent without at least one valid
 * range (the contract's `minItems: 1`). The client is made on the first call, so a page without
 * `location` (a test) can hold a port it never uses.
 */
export function createOriginSegmentsPort(call?: Call): OriginSegmentsPort {
  let made: Call | null = call ?? null;
  const api = (): Call => (made ??= createApi());
  return {
    async record(documentId, revision, segments) {
      const body = segments.filter(isValidSegment).slice(0, MAX_ORIGIN_SEGMENTS)
        .map(toWire);
      if (body.length === 0 || !Number.isSafeInteger(revision) || revision < 0) return { kind: "empty" };
      try {
        return recordedOf(await api()("work.origin-segments.post", { params: { documentId }, query: undefined, body: { revision, segments: body } }));
      } catch {
        return { kind: "unavailable" };
      }
    },
    async stored(documentId, revision) {
      if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 0)) return { kind: "unavailable" };
      try {
        const query = revision === undefined ? {} : { revision: String(revision) };
        const result = await api()("work.origin-segments.get", { params: { documentId }, query, body: undefined });
        if (!result.ok) return { kind: "unavailable" };
        const segments = result.body.segments.filter(inBlockText).map(fromWire);
        const inNotes = result.body.segments.length - segments.length;
        return { kind: "ready", revision: result.body.revision, segments, ...(inNotes > 0 ? { inNotes } : {}) };
      } catch {
        return { kind: "unavailable" };
      }
    },
  };
}
