/**
 * The browser side of the replay (DAN-537, rb 261, contract on #1836; route
 * evidence.replay.post of the contract, through createApi). The body names the document, the page
 * start and, after the first page, the head the first page reported; who asks
 * comes only from the session cookie, so the student and the teacher send the
 * same requests, get the same bytes and see the same player (PRODUCT §5 rule 5).
 *
 * A page is taken only when it is exactly a replay page that continues the
 * pages before it: the same head, the next index, no field it does not know.
 * Anything else is `unavailable`, never part of a record. When the record no
 * longer holds the pinned head (409, a submission cut it) everything read so
 * far is dropped and the reading starts again from the first page, at most
 * twice; pages of two records are never joined.
 *
 * KR-V4-RESOLUTION (F4-EDI-R05-SRV, API 1.193.0): a page also carries
 * `resolutions`, per hash of a segment on that page whose revision was
 * committed over a conflict: the committing device kept its text, begun from
 * revision `conflictBaseRevision`, over the revisions of another device after
 * it. The marks are not in the signed chain; they only explain the change in
 * the replay. A mark of any other shape, or for a segment not on its page, is
 * no page; a page without the field (an older server) has none.
 */

import type { EvidenceChainHeadV2 } from "../../packages/editor-core/src/document/forensics/evidence-chain-v2";

import { sha256WebCrypto } from "../../packages/editor-core/src/document/forensics/crypto";

import { replayMarks, type RestoreMark, type SuggestionMark } from "./replay-marks";
import { browserTransport, createApi, type ProtocolVersion } from "./api";
import { buildReplayPlayer, type ReplayPlayer, type ReplayRecord } from "./replay-record/replay-player";
import type { ReplayResolution } from "./replay-record/replay-timeline";
import { createBrowserReplayStepsV1, createBrowserReplayStepsV3, createBrowserReplayStepsV4 } from "./replay-record/replay-steps";
import type { ReplayStepReplayer } from "./replay-record/replay-timeline";

const REPLAY_PROTOCOL = "1" satisfies ProtocolVersion;
/** The transport createApi is handed: the browser's by default, a test's own. */
type Transport = typeof browserTransport;

export const REPLAY_PAGE_FORMAT = "ductus-evidence-replay-v1";
/** The route's MAX_REPLAY_PAGE_SEGMENTS: a page with more is no page of it. */
export const REPLAY_PAGE_MAX_SEGMENTS = 256;
/** Fresh readings after a 409 before the record counts as unavailable. */
export const REPLAY_RESTARTS = 2;

export type ReplayPage = {
  segmentCount: number;
  head: EvidenceChainHeadV2 | null;
  from: number;
  next: number | null;
  startDocument: string | null;
  segments: string[];
  resumeDocuments: Record<string, string>;
  /** KR-V4-RESOLUTION: per segment hash; checked against the page's segments by `readPage`. */
  resolutions: Record<string, ReplayResolution>;
  restores: Record<string, RestoreMark>;
  suggestions: Record<string, SuggestionMark>;
  /** REPRO-SESIJE-SRV (API 1.256.0): the writing sessions of the whole record, on the first page only; empty when absent or not well formed. */
  sessions: ReplaySession[];
};

/** One opening of the work: its segments (first to last, in the record) and the server minutes of the first and the last (D-239: no finer time). */
export type ReplaySession = { number: number; firstIndex: number; lastIndex: number; startedAt: string; endedAt: string };

const HASH = /^[0-9a-f]{64}$/;
const KEYS = ["replayFormat", "segmentCount", "head", "from", "next", "startDocument", "segments", "resumeDocuments"];
/** Since API 1.193.0 every page also has `resolutions` and since 1.256.0 the first page `sessions`; the contract keeps both optional for older servers. */
const OPTIONAL_KEYS = ["resolutions", "sessions", "restores", "suggestions"];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function exactly(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  if (!isObject(value)) return false;
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

/** Every required key, and of the others only the optional ones. */
function withOptional(value: unknown, required: readonly string[], optional: readonly string[]): value is Record<string, unknown> {
  if (!isObject(value) || !required.every((key) => Object.hasOwn(value, key))) return false;
  return Object.keys(value).every((key) => required.includes(key) || optional.includes(key));
}

const whole = (value: unknown, min: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min;

function head(value: unknown): EvidenceChainHeadV2 | null {
  if (!exactly(value, ["segmentHash", "segmentCount"])) return null;
  const { segmentHash, segmentCount } = value;
  if (typeof segmentHash !== "string" || !HASH.test(segmentHash) || !whole(segmentCount, 1)) return null;
  return { segmentHash, segmentCount };
}

function texts(value: unknown): Record<string, string> | null {
  if (!isObject(value)) return null;
  const out: Record<string, string> = {};
  for (const [key, text] of Object.entries(value)) {
    if (!HASH.test(key) || typeof text !== "string") return null;
    out[key] = text;
  }
  return out;
}

/** Exactly `{kind: "keep_local", conflictBaseRevision: M}` per segment hash, M a whole number; otherwise null. */
function resolutionsOf(value: unknown): Record<string, ReplayResolution> | null {
  if (!isObject(value)) return null;
  const out: Record<string, ReplayResolution> = {};
  for (const [key, mark] of Object.entries(value)) {
    if (!HASH.test(key) || !exactly(mark, ["kind", "conflictBaseRevision"])) return null;
    if (mark.kind !== "keep_local" || !whole(mark.conflictBaseRevision, 0)) return null;
    out[key] = { kind: "keep_local", conflictBaseRevision: mark.conflictBaseRevision };
  }
  return out;
}

const MINUTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/;
const minuteOf = (value: unknown): value is string => typeof value === "string" && MINUTE.test(value) && !Number.isNaN(Date.parse(value));

/**
 * The sessions of a first page that holds `count` segments: numbered from 1, one after the other from segment 0 to the last,
 * minutes in the server's shape. Anything else gives none (the sessions only help to move in the player; the record is read without them).
 */
function sessionsOf(value: unknown, from: number, count: number): ReplaySession[] {
  if (!Array.isArray(value) || from !== 0 || count === 0) return [];
  const out: ReplaySession[] = [];
  for (const [i, item] of value.entries()) {
    if (!exactly(item, ["number", "firstIndex", "lastIndex", "startedAt", "endedAt"])) return [];
    const { number, firstIndex, lastIndex, startedAt, endedAt } = item;
    if (number !== i + 1 || !whole(firstIndex, 0) || !whole(lastIndex, firstIndex) || !minuteOf(startedAt) || !minuteOf(endedAt)) return [];
    if (firstIndex !== (out[i - 1] === undefined ? 0 : out[i - 1]!.lastIndex + 1) || Date.parse(endedAt) < Date.parse(startedAt)) return [];
    out.push({ number, firstIndex, lastIndex, startedAt, endedAt });
  }
  return out.length > 0 && out[out.length - 1]!.lastIndex === count - 1 ? out : [];
}

/**
 * The page when `value` is exactly the replay page that starts at `from` and,
 * for every page after the first, ends at the `pin` the first one reported;
 * otherwise null.
 */
export function parseReplayPage(value: unknown, from: number, pin: EvidenceChainHeadV2 | null): ReplayPage | null {
  if (!withOptional(value, KEYS, OPTIONAL_KEYS) || value.replayFormat !== REPLAY_PAGE_FORMAT) return null;
  const { segmentCount: count, next, startDocument, segments } = value;
  if (!whole(count, 0) || value.from !== from) return null;

  const pageHead = value.head === null ? null : head(value.head);
  if (value.head !== null && pageHead === null) return null;
  // No head exactly when the record is empty, and the head's count is the page's.
  if ((pageHead === null) !== (count === 0) || (pageHead !== null && pageHead.segmentCount !== count)) return null;
  if (pin !== null && (pageHead === null || pageHead.segmentHash !== pin.segmentHash || pageHead.segmentCount !== pin.segmentCount)) {
    return null;
  }

  if (!Array.isArray(segments) || !segments.every((segment) => typeof segment === "string")) return null;
  if (segments.length > REPLAY_PAGE_MAX_SEGMENTS) return null;
  const resumeDocuments = texts(value.resumeDocuments);
  if (resumeDocuments === null) return null;
  const resolutions = Object.hasOwn(value, "resolutions") ? resolutionsOf(value.resolutions) : {};
  const annotations = replayMarks(value, segments.length);
  if (resolutions === null || annotations === null) return null;
  // A segment resolves at most one conflict, so a page has no more marks than segments.
  if (Object.keys(resolutions).length > segments.length) return null;

  if (count === 0) {
    // The empty record is one first page with nothing on it.
    if (from !== 0 || segments.length !== 0 || next !== null || startDocument !== null || Object.keys(resumeDocuments).length !== 0) {
      return null;
    }
  } else {
    const end = from + segments.length;
    if (segments.length === 0 || end > count || next !== (end < count ? end : null)) return null;
    // The document before the first change comes on the first page and only there.
    if (from === 0 ? typeof startDocument !== "string" : startDocument !== null) return null;
  }
  return {
    segmentCount: count,
    head: pageHead,
    from,
    next: next as number | null,
    startDocument: startDocument as string | null,
    segments: segments as string[],
    resumeDocuments,
    resolutions,
    ...annotations,
    sessions: sessionsOf(value.sessions, from, count),
  };
}

/** True when every mark of `page` names a segment on it (the SHA-256 of its exact text). */
async function marksOnPage(page: ReplayPage): Promise<boolean> {
  const keys = [...Object.keys(page.resolutions), ...Object.keys(page.restores), ...Object.keys(page.suggestions)];
  if (keys.length === 0) return true;
  const hashes = new Set(await Promise.all(page.segments.map((segment) => sha256WebCrypto(segment))));
  return keys.every((key) => hashes.has(key));
}

export type ReplayRecordOutcome =
  | { kind: "ok"; record: ReplayRecord; sessions: ReplaySession[] }
  | { kind: "signedOut" | "notFound" | "unavailable" };

type PageRead = { kind: "page"; page: ReplayPage } | { kind: "changed" } | { kind: "signedOut" | "notFound" | "unavailable" };

async function readPage(
  documentId: string,
  from: number,
  pin: EvidenceChainHeadV2 | null,
  fetcher: Transport,
): Promise<PageRead> {
  // The page is read only from the bytes of a 200, exactly as the route wrote them.
  let bytes: Uint8Array | null = null;
  let status = 0;
  const transport: Transport = async (input, init) => {
    const response = await fetcher(input, { ...init, credentials: "same-origin", cache: "no-store" });
    status = response.status;
    bytes = response.status === 200 ? new Uint8Array(await response.clone().arrayBuffer()) : null;
    return response;
  };
  try {
    await createApi({ fetchImpl: transport, protocol: REPLAY_PROTOCOL })("evidence.replay.post", {
      params: undefined,
      query: undefined,
      body: pin === null ? { documentId, from: 0 } : { documentId, from, head: pin },
    });
  } catch {
    return { kind: "unavailable" };
  }
  if (status === 401) return { kind: "signedOut" };
  if (status === 404) return { kind: "notFound" };
  if (status === 409) return { kind: "changed" };
  if (status !== 200 || bytes === null) return { kind: "unavailable" };
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return { kind: "unavailable" };
  }
  const page = parseReplayPage(value, from, pin);
  if (page === null || !await marksOnPage(page)) return { kind: "unavailable" };
  return { kind: "page", page };
}

/**
 * Reads every page of the record of `documentId`, pinned to the head of the
 * first. `current()` is asked before every request: once the session has
 * ended in this browser nothing more is sent (F-093).
 */
export async function fetchReplayRecord(
  documentId: string,
  current: () => boolean = () => true,
  fetcher: Transport = browserTransport,
): Promise<ReplayRecordOutcome> {
  for (let reading = 0; reading <= REPLAY_RESTARTS; reading++) {
    // A fresh reading keeps nothing of the one before it.
    let pin: EvidenceChainHeadV2 | null = null;
    let startDocument: string | null = null;
    let sessions: ReplaySession[] = [];
    const segments: string[] = [];
    const resumeDocuments: Record<string, string> = {};
    const resolutions: Record<string, ReplayResolution> = {};
    const restores: Record<string, RestoreMark> = {};
    const suggestions: Record<string, SuggestionMark> = {};
    let from: number | null = 0;
    let changed = false;
    while (from !== null) {
      if (!current()) return { kind: "signedOut" };
      const read = await readPage(documentId, from, pin, fetcher);
      if (read.kind === "changed") {
        changed = true;
        break;
      }
      if (read.kind !== "page") return { kind: read.kind };
      const { page } = read;
      if (pin === null) {
        pin = page.head;
        startDocument = page.startDocument;
        sessions = page.sessions;
      }
      for (const [hash, text] of Object.entries(page.resumeDocuments)) {
        // The same hash names one text; two texts for it are no record.
        if (Object.hasOwn(resumeDocuments, hash) && resumeDocuments[hash] !== text) return { kind: "unavailable" };
        resumeDocuments[hash] = text;
      }
      for (const [hash, mark] of Object.entries(page.resolutions)) {
        // A segment is on one page only; a second mark for it is no record.
        if (Object.hasOwn(resolutions, hash)) return { kind: "unavailable" };
        resolutions[hash] = mark;
      }
      for (const [hash, mark] of Object.entries(page.restores)) {
        if (Object.hasOwn(restores, hash)) return { kind: "unavailable" };
        restores[hash] = mark;
      }
      for (const [hash, mark] of Object.entries(page.suggestions)) {
        if (Object.hasOwn(suggestions, hash)) return { kind: "unavailable" };
        suggestions[hash] = mark;
      }
      segments.push(...page.segments);
      from = page.next;
    }
    if (!changed) {
      const record: ReplayRecord = { startDocument, segments, head: pin, resumeDocuments };
      if (Object.keys(restores).length > 0) record.restores = restores;
      if (Object.keys(suggestions).length > 0) record.suggestions = suggestions;
      // A record with no mark is the record of before (no field), so every reader sees it the same way.
      return { kind: "ok", record: Object.keys(resolutions).length === 0 ? record : { ...record, resolutions }, sessions };
    }
  }
  return { kind: "unavailable" };
}

/** The step formats the replay reads, each with the replayer of its document schema (INT-23). */
const STEP_REPLAYERS: Readonly<Record<string, () => ReplayStepReplayer<unknown>>> = {
  "ductus-edit-steps-v1": createBrowserReplayStepsV1 as () => ReplayStepReplayer<unknown>,
  "ductus-edit-steps-v3": createBrowserReplayStepsV3 as () => ReplayStepReplayer<unknown>,
  "ductus-edit-steps-v4": createBrowserReplayStepsV4 as () => ReplayStepReplayer<unknown>,
};

/**
 * The replayer of the work's schema, named by the step format of its first
 * segment; `null` for a format the replay does not read or a first segment
 * with no format. Nothing is trusted here: the timeline still checks the
 * chain, that every segment has this same format and that the start document
 * is one of this schema, and fails closed otherwise. An empty record is read
 * as before, with the v1 replayer.
 */
export function replayStepsFor(record: Pick<ReplayRecord, "segments">): ReplayStepReplayer<unknown> | null {
  const first = record.segments[0];
  if (first === undefined) return STEP_REPLAYERS["ductus-edit-steps-v1"]!();
  let format: unknown;
  try {
    const segment: unknown = JSON.parse(first);
    const context = isObject(segment) ? segment.captureContext : undefined;
    format = isObject(context) ? context.transactionFormat : undefined;
  } catch {
    return null;
  }
  return typeof format === "string" && Object.hasOwn(STEP_REPLAYERS, format) ? STEP_REPLAYERS[format]!() : null;
}

export type ReplayOutcome =
  | { kind: "ok"; player: Extract<ReplayPlayer, { ok: true }>; sessions: ReplaySession[] }
  | { kind: "signedOut" | "notFound" | "unavailable" };

/**
 * The one entry both views call: the record read and verified, then replayed.
 * There is no input about who looks; a record that fails any check is
 * `unavailable`, never shown in part.
 */
export async function loadReplay(
  documentId: string,
  current: () => boolean = () => true,
  fetcher?: Transport,
): Promise<ReplayOutcome> {
  const read = await fetchReplayRecord(documentId, current, fetcher);
  if (read.kind !== "ok") return read;
  // The reader preserves these annotations, but the timeline and views do not represent them yet.
  // Do not show their changes as ordinary input until the player supports their meaning.
  if (Object.keys(read.record.restores ?? {}).length > 0 || Object.keys(read.record.suggestions ?? {}).length > 0) {
    return { kind: "unavailable" };
  }
  const steps = replayStepsFor(read.record);
  if (steps === null) return { kind: "unavailable" };
  const player = await buildReplayPlayer(read.record, steps);
  return player.ok ? { kind: "ok", player, sessions: read.sessions } : { kind: "unavailable" };
}
