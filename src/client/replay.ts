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

import { type ArrivalMark, replayMarks, replayResolutions, type RestoreMark, type SuggestionMark } from "./replay-marks";
import { senderReader, type ReplaySenders } from "./replay-senders";
import { browserTransport, createApi, type ProtocolVersion } from "./api";
import type { ReplayPlayer, ReplayRecord } from "./replay-record/replay-player";
import { runReplay } from "./replay-record/replay-run";
import type { ReplayProgress } from "./replay-record/replay-timeline";
import type { ReplayResolution } from "./replay-record/replay-timeline";

export { replayStepsFor } from "./replay-record/replay-format";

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
  /** R-132 (API 1.463.0): when the server accepted each segment of the page; empty from an older server. */
  arrivals: Record<string, ArrivalMark>;
  /** REPRO-SESIJE-SRV (API 1.256.0): the writing sessions of the whole record, on the first page only; empty when absent or not well formed. */
  sessions: ReplaySession[];
};

/** One opening of the work: its segments (first to last, in the record) and the server minutes of the first and the last (D-239: no finer time). */
export type ReplaySession = { number: number; firstIndex: number; lastIndex: number; startedAt: string; endedAt: string };

const HASH = /^[0-9a-f]{64}$/;
const KEYS = ["replayFormat", "segmentCount", "head", "from", "next", "startDocument", "segments", "resumeDocuments"];
/** Since API 1.193.0 every page also has `resolutions` and since 1.256.0 the first page `sessions`; the contract keeps both optional for older servers. */
const OPTIONAL_KEYS = ["resolutions", "sessions", "restores", "suggestions", "arrivals"];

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
  const resolutions = replayResolutions(Object.hasOwn(value, "resolutions") ? value.resolutions : {}, segments.length);
  const annotations = replayMarks(value, segments.length);
  if (resolutions === null || annotations === null) return null;
  // Unlike sparse action marks, arrivals cover every segment of a page when present.
  if (Object.hasOwn(value, "arrivals") && Object.keys(annotations.arrivals).length !== segments.length) return null;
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

/** Checked hashes in segment order, empty if not needed, null for a mark outside the page. */
async function marksOnPage(page: ReplayPage, team: boolean): Promise<string[] | null> {
  const keys = [...Object.keys(page.resolutions), ...Object.keys(page.restores), ...Object.keys(page.suggestions), ...Object.keys(page.arrivals)];
  if (!team && keys.length === 0) return [];
  const hashes = await Promise.all(page.segments.map((segment) => sha256WebCrypto(segment)));
  const onPage = new Set(hashes);
  return keys.every((key) => onPage.has(key)) ? hashes : null;
}

/** R-203: `offline` when no answer came, `later` when the server says it cannot give the record now. Neither says a word of the record. */
export type ReplayUnavailable = { kind: "unavailable"; cause?: "offline" | "later" };

export type ReplayRecordOutcome =
  | { kind: "ok"; record: ReplayRecord; sessions: ReplaySession[] }
  | { kind: "signedOut" }
  | { kind: "notFound" }
  | ReplayUnavailable;

type PageRead = { kind: "page"; page: ReplayPage } | { kind: "changed" } | { kind: "signedOut" | "notFound" } | ReplayUnavailable;

async function readPage(
  documentId: string,
  from: number,
  pin: EvidenceChainHeadV2 | null,
  fetcher: Transport,
  team: ReturnType<typeof senderReader> | null,
): Promise<PageRead> {
  // The page is read only from the bytes of a 200, exactly as the route wrote them.
  let bytes: Uint8Array | null = null;
  let status = 0;
  let answered = true;
  const transport: Transport = async (input, init) => {
    answered = false;
    const response = await fetcher(input, { ...init, credentials: "same-origin", cache: "no-store" });
    answered = true;
    status = response.status;
    bytes = response.status === 200 ? new Uint8Array(await response.clone().arrayBuffer()) : null;
    return response;
  };
  try {
    const route = team ? "evidence.replay-authors.post" : "evidence.replay.post";
    const result = await createApi({ fetchImpl: transport, protocol: REPLAY_PROTOCOL })(route, {
      params: undefined,
      query: undefined,
      body: pin === null ? { documentId, from: 0 } : { documentId, from, head: pin },
    });
    if (team && status === 200 && !result.ok) return { kind: "unavailable" };
  } catch {
    return answered ? { kind: "unavailable" } : { kind: "unavailable", cause: "offline" };
  }
  if (status === 401) return { kind: "signedOut" };
  if (status === 404) return { kind: "notFound" };
  if (status === 409) return { kind: "changed" };
  if (status >= 500 || status === 429) return { kind: "unavailable", cause: "later" };
  if (status !== 200 || bytes === null) return { kind: "unavailable" };
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return { kind: "unavailable" };
  }
  // Only the shared fields go through the ordinary parser. The sender reader
  // checks the original closed envelope and its potentially overlapping sessions.
  let shared = value;
  if (team && isObject(value)) {
    const { notice, persons, authors, ...rest } = value;
    shared = { ...rest, replayFormat: REPLAY_PAGE_FORMAT, sessions: [] };
  }
  const page = parseReplayPage(shared, from, pin);
  if (!page) return { kind: "unavailable" };
  // The chain verifier checks that all segments name the same document.
  // Bind the first one to the request before accepting any sender or following the pin.
  if (team && from === 0 && page.segments.length > 0) {
    try {
      const first: unknown = JSON.parse(page.segments[0]!);
      if (!isObject(first) || first.documentId !== documentId) return { kind: "unavailable" };
    } catch {
      return { kind: "unavailable" };
    }
  }
  const hashes = await marksOnPage(page, team !== null);
  if (!hashes || (team && !team.add(value, hashes))) return { kind: "unavailable" };
  return { kind: "page", page };
}

/**
 * The text at the end of the record's first page, for the wait while the rest
 * is read and checked (ARH-R1). That page passed every check on its own, but
 * the record it belongs to has not: it is never a player, never an answer, and
 * whoever shows it says so. `null` withdraws it.
 */
export type ReplayBeginning = { document: unknown };
export type ShowBeginning = (beginning: ReplayBeginning | null) => void;

/**
 * The first page as a record of its own, ending at its own last segment, under
 * the same checks as a whole record; `null` if any of them fails.
 */
async function beginningOf(page: ReplayPage): Promise<ReplayBeginning | null> {
  const last = page.segments.at(-1);
  if (last === undefined) return null;
  const head = { segmentHash: await sha256WebCrypto(last), segmentCount: page.segments.length };
  const { startDocument, segments, resumeDocuments, resolutions, restores, suggestions, arrivals } = page;
  const player = await runReplay({ startDocument, segments, head, resumeDocuments, resolutions, restores, suggestions, arrivals });
  return player.ok ? { document: player.documentAt(player.total) } : null;
}

/**
 * Reads every page of the record of `documentId`, pinned to the head of the
 * first. `current()` is asked before every request: once the session has
 * ended in this browser nothing more is sent (F-093).
 *
 * `earlierHead` asks for the record as it was at an earlier head of the same
 * chain (ARH-R1): the pages are read in order, pinned as always, up to the
 * segment with that hash, and nothing after it is returned. A record without
 * that segment is `unavailable`. Its beginning is never shown, since the first
 * page may already hold text written after that head.
 */
export async function fetchReplayRecord(
  documentId: string,
  current: () => boolean = () => true,
  fetcher: Transport = browserTransport,
  expectedHeadHash?: string,
  showBeginning?: ShowBeginning,
  earlierHead?: string,
): Promise<ReplayRecordOutcome> {
  return readReplayRecord(documentId, current, fetcher, { team: false, expectedHeadHash, showBeginning, earlierHead });
}

type ReadScope = { team: true } | {
  team: false;
  expectedHeadHash: string | undefined;
  showBeginning: ShowBeginning | undefined;
  earlierHead: string | undefined;
};

async function readReplayRecord(
  documentId: string, current: () => boolean, fetcher: Transport, scope: ReadScope,
): Promise<ReplayRecordOutcome & { senders?: ReplaySenders }> {
  const { expectedHeadHash, showBeginning, earlierHead } = scope.team ? {} : scope;
  // The reading whose beginning may still be shown; one of a reading that was given up never is.
  let shown = -1;
  const refuse = (kind: "unavailable" | "notFound" | "signedOut") => { shown = -1; return { kind }; };
  for (let reading = 0; reading <= REPLAY_RESTARTS; reading++) {
    // A fresh reading keeps nothing of the one before it.
    const team = scope.team ? senderReader() : null;
    let pin: EvidenceChainHeadV2 | null = null;
    let startDocument: string | null = null;
    let sessions: ReplaySession[] = [];
    const segments: string[] = [];
    const resumeDocuments: Record<string, string> = {};
    const resolutions: Record<string, ReplayResolution> = {};
    const restores: Record<string, RestoreMark> = {};
    const suggestions: Record<string, SuggestionMark> = {};
    const suggestionIds = new Set<string>();
    const arrivals: Record<string, ArrivalMark> = {};
    let from: number | null = 0;
    let changed = false;
    while (from !== null) {
      if (!current()) return refuse("signedOut");
      const read = await readPage(documentId, from, pin, fetcher, team);
      if (team && !current()) return refuse("signedOut");
      if (read.kind === "changed") {
        changed = true;
        shown = -1;
        showBeginning?.(null);
        break;
      }
      if (read.kind === "unavailable") { shown = -1; return read; }
      if (read.kind !== "page") return refuse(read.kind);
      const { page } = read;
      if (pin === null) {
        // A frozen submission must also match after a 409 restart. Never follow a newer record.
        if (expectedHeadHash !== undefined && page.head?.segmentHash !== expectedHeadHash) return refuse("unavailable");
        pin = page.head;
        startDocument = page.startDocument;
        sessions = page.sessions;
        if (showBeginning !== undefined && earlierHead === undefined && page.next !== null) {
          shown = reading;
          beginningOf(page).then(
            (beginning) => { if (beginning !== null && shown === reading && current()) showBeginning(beginning); },
            () => undefined, // The whole record is still read and judged below.
          );
        }
      }
      for (const [hash, text] of Object.entries(page.resumeDocuments)) {
        // The same hash names one text; two texts for it are no record.
        if (Object.hasOwn(resumeDocuments, hash) && resumeDocuments[hash] !== text) return refuse("unavailable");
        resumeDocuments[hash] = text;
      }
      for (const [hash, mark] of Object.entries(page.resolutions)) {
        // A segment is on one page only; a second mark for it is no record.
        if (Object.hasOwn(resolutions, hash)) return refuse("unavailable");
        resolutions[hash] = mark;
      }
      for (const [hash, mark] of Object.entries(page.restores)) {
        if (Object.hasOwn(restores, hash)) return refuse("unavailable");
        restores[hash] = mark;
      }
      for (const [hash, mark] of Object.entries(page.suggestions)) {
        if (Object.hasOwn(suggestions, hash) || suggestionIds.has(mark.suggestionId)) return refuse("unavailable");
        suggestionIds.add(mark.suggestionId);
        suggestions[hash] = mark;
      }
      for (const [hash, mark] of Object.entries(page.arrivals)) {
        if (Object.hasOwn(arrivals, hash)) return refuse("unavailable");
        arrivals[hash] = mark;
      }
      from = page.next;
      if (earlierHead === undefined) {
        segments.push(...page.segments);
        continue;
      }
      const hashes = await Promise.all(page.segments.map((segment) => sha256WebCrypto(segment)));
      const at = hashes.indexOf(earlierHead);
      if (at < 0) {
        if (from === null) return refuse("unavailable");
        segments.push(...page.segments);
        continue;
      }
      segments.push(...page.segments.slice(0, at + 1));
      for (const later of hashes.slice(at + 1)) {
        delete resolutions[later];
        delete restores[later];
        delete suggestions[later];
        delete arrivals[later];
      }
      pin = { segmentHash: earlierHead, segmentCount: segments.length };
      // An opening of the work that went on after this head has no end time here, so then none is given.
      const inside = sessions.filter((session) => session.lastIndex < segments.length);
      sessions = inside.at(-1)?.lastIndex === segments.length - 1 ? inside : [];
      from = null;
    }
    if (!changed) {
      const record: ReplayRecord = { startDocument, segments, head: pin, resumeDocuments };
      if (Object.keys(restores).length > 0) record.restores = restores;
      if (Object.keys(suggestions).length > 0) record.suggestions = suggestions;
      if (Object.keys(arrivals).length > 0) record.arrivals = arrivals;
      // A record with no mark is the record of before (no field), so every reader sees it the same way.
      const senders = team?.finish();
      if (senders === null) return refuse("unavailable");
      return { kind: "ok", record: Object.keys(resolutions).length === 0 ? record : { ...record, resolutions }, sessions,
        ...(senders && { senders }) };
    }
  }
  return refuse("unavailable");
}

/**
 * R-73: the record was read whole, but it does not agree with itself or with the submitted text. `part` is the place of the
 * first segment that does not (from 1, of `parts`), null when the disagreement has no place of its own. It says something of
 * the record and nothing of its writer, and is never a lost connection.
 */
export type ReplayDamage = { kind: "damaged"; part: number | null; parts: number };

type VerifiedPlayer = Extract<ReplayPlayer, { ok: true }>;
// Bound to the exact full read, never to a document ID alone. Receipt players,
// partial records and copies used to group changes cannot request names.
const activeHeads = new WeakMap<VerifiedPlayer, { documentId: string; head: EvidenceChainHeadV2 }>();

export type ReplayOutcome =
  | ReplayDamage
  | { kind: "ok"; player: Extract<ReplayPlayer, { ok: true }>; sessions: ReplaySession[] }
  | { kind: "signedOut" }
  | { kind: "notFound" }
  | ReplayUnavailable;

/**
 * The one entry both views call: the record read and verified, then replayed.
 * There is no input about who looks; a record that fails any check is
 * `damaged`, never shown in part. While a record of more than one page is
 * still on its way, `showBeginning` is given its first page's text (ARH-R1).
 * `progress` hears how much of the whole record is checked.
 */
export async function loadReplay(
  documentId: string,
  current: () => boolean = () => true,
  fetcher?: Transport,
  showBeginning?: ShowBeginning,
  progress?: ReplayProgress,
): Promise<ReplayOutcome> {
  const read = await fetchReplayRecord(documentId, current, fetcher, undefined, showBeginning);
  if (read.kind !== "ok") return read;
  const player = await runReplay(read.record, progress);
  if (player.ok && player.end === "complete" && read.record.head && read.record.head.segmentCount > 1) {
    activeHeads.set(player, { documentId, head: read.record.head });
  }
  return player.ok ? { kind: "ok", player, sessions: read.sessions } : refusalOf(player, read.record);
}

export type TeamReplayOutcome = Exclude<ReplayOutcome, { kind: "ok" }>
  | { kind: "ok"; player: Extract<ReplayPlayer, { ok: true }>; senders: ReplaySenders };

/**
 * IP-14: only for an active work read in full. No earlier head, partial
 * preview or submitted-version mode: the person list covers the whole head.
 * Both ordinary and shared works are authorised by the server. The caller keeps the session guard live.
 */
export async function loadTeamReplay(
  documentId: string, current: () => boolean, fetcher: Transport = browserTransport, progress?: ReplayProgress,
): Promise<TeamReplayOutcome> {
  const read = await readReplayRecord(documentId, current, fetcher, { team: true });
  if (!current()) return { kind: "signedOut" };
  if (read.kind !== "ok") return read;
  if (!read.senders) return { kind: "unavailable" };
  const player = await runReplay(read.record, progress && ((done, total) => { if (current()) progress(done, total); }));
  if (!current()) return { kind: "signedOut" };
  if (!player.ok) return refusalOf(player, read.record);
  if (player.end !== "complete") return { kind: "unavailable" };
  if (read.record.head) activeHeads.set(player, { documentId, head: read.record.head });
  return { kind: "ok", player, senders: read.senders };
}

/** What a refused record is called. A format this version does not read is no damage: a newer version may read it. */
export function refusalOf(player: Extract<ReplayPlayer, { ok: false }>, record: Pick<ReplayRecord, "segments">): ReplayDamage | { kind: "unavailable" } {
  if (player.reason === "unsupported_format") return { kind: "unavailable" };
  return { kind: "damaged", part: player.segment === undefined ? null : player.segment + 1, parts: record.segments.length };
}

// IP-14: an explicit lookup only. The ordinary reader keeps its own session
// boundaries. A different head, even one of identical length, means reload.
export function senderLookup(player: VerifiedPlayer) {
  const scope = activeHeads.get(player);
  if (!scope) return null;
  return async (current: () => boolean, fetcher?: Transport): Promise<ReplaySenders | "changed" | "signedOut" | "notFound" | "unavailable" | "single"> => {
    const read = await loadTeamReplay(scope.documentId, current, fetcher);
    if (!current()) return "signedOut";
    if (read.kind !== "ok") return read.kind === "damaged" ? "unavailable" : read.kind;
    const head = activeHeads.get(read.player)?.head;
    if (head?.segmentHash !== scope.head.segmentHash || head.segmentCount !== scope.head.segmentCount) return "changed";
    if (read.senders.names().length < 2) return "single";
    return read.senders;
  };
}
