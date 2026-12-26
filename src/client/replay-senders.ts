// IP-14. Validate the entire attribution alongside the ordinary record checks.
// A sender is the signed-in person who sent a segment, not a claim about who
// wrote it. Never reuse this mapping with another reading, even of the same work.
import { replayMarks, replayResolutions } from "./replay-marks";

const NOTICE = "not_authorship_evidence";
const HASH = /^[0-9a-f]{64}$/;
const PAGE = [
  "replayFormat", "notice", "segmentCount", "head", "from", "next", "segments", "startDocument",
  "resumeDocuments", "resolutions", "restores", "suggestions", "arrivals", "persons", "sessions", "authors",
];

type Name = Readonly<{ givenName: string; familyName: string } | { givenName: null; familyName: null }>;
/** Object identity distinguishes namesakes and unnamed accounts within this reading only. */
export type ReplaySender = Readonly<{ name: Name; session: number; startedAt: string; endedAt: string }>;
export type ReplaySenders = {
  notice: typeof NOTICE;
  names(): readonly Name[];
  /** Zero-based record segment, never a step number, displayed change or timestamp. */
  senderAt: (segment: number) => ReplaySender | null;
};

const object = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const exact = (v: unknown, keys: readonly string[]): v is Record<string, unknown> =>
  object(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const index = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const minute = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/.test(v)
  && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;

type Person = { person: string; name: Name };
type Span = { sender: ReplaySender; firstIndex: number; lastIndex: number };

function personsOf(value: unknown, count: number): Person[] | null {
  if (!Array.isArray(value) || value.length > count) return null;
  const seen = new Set<string>();
  const people: Person[] = [];
  for (const row of value) {
    if (!exact(row, ["person", "givenName", "familyName"])) return null;
    const { person, givenName, familyName } = row;
    if (typeof person !== "string" || !/^[0-9a-f]{16}$/.test(person) || seen.has(person)) return null;
    seen.add(person);
    let name: Name;
    if (givenName === null && familyName === null) name = { givenName, familyName };
    else if (typeof givenName === "string" && givenName.length && typeof familyName === "string" && familyName.length) {
      name = { givenName, familyName };
    } else return null;
    // The server orders by Croatian family and given names, nulls last, then by the record-local label.
    const prev = people.at(-1);
    if (prev) {
      const byName = prev.name.familyName === null ? (familyName === null ? 0 : 1)
        : name.familyName === null ? -1 : prev.name.familyName.localeCompare(name.familyName, "hr")
          || prev.name.givenName.localeCompare(name.givenName, "hr");
      if (byName > 0 || (byName === 0 && prev.person >= person)) return null;
    }
    people.push({ person, name });
  }
  return people;
}

function spansOf(value: unknown, count: number, names: Map<string, Name>): Span[] | null {
  if (!Array.isArray(value) || value.length > count) return null;
  const spans: Span[] = [];
  const used = new Set<string>();
  for (const row of value) {
    if (!exact(row, ["person", "number", "firstIndex", "lastIndex", "startedAt", "endedAt"])) return null;
    const { person, number, firstIndex, lastIndex, startedAt, endedAt } = row;
    if (typeof person !== "string" || number !== spans.length + 1) return null;
    const name = names.get(person);
    if (!name || !index(firstIndex) || !index(lastIndex) || firstIndex > lastIndex || lastIndex >= count) return null;
    if (firstIndex <= (spans.at(-1)?.firstIndex ?? -1)) return null;
    if (!minute(startedAt) || !minute(endedAt) || startedAt > endedAt || (firstIndex === lastIndex && startedAt !== endedAt)) return null;
    used.add(person);
    spans.push({ firstIndex, lastIndex, sender: { name, session: number, startedAt, endedAt } });
  }
  return used.size === names.size ? spans : null;
}

/**
 * The complete response sequence of evidence.replay-authors.post or no mapping.
 * Linear in the wire input, including the repeated person lists. This neither
 * verifies segment bytes nor binds marks to hashes: keep the ordinary replay
 * checks on the same pages before using any sender in a player.
 */
export function replaySenders(pages: Iterable<unknown>): ReplaySenders | null {
  const reader = senderReader();
  for (const page of pages) if (!reader.add(page)) return null;
  return reader.finish();
}

/** One private accumulator per attempt, discarded on any refusal or restart.
 * Never retain a copy of the complete person list for every page. */
export function senderReader() {
  let people: Person[] | undefined;
  let spans: Span[] = [];
  let head: string | null = null;
  const names = new Map<string, Name>();
  const rows: ReplaySender[] = [];
  let next: number | null = 0;
  let total = 0;
  function consume(page: unknown, hashes?: readonly string[]): boolean {
    if (next === null || !exact(page, PAGE) || page.replayFormat !== "ductura.replay-authors.v1" || page.notice !== NOTICE) return false;
    const { segmentCount, from, segments, resumeDocuments, sessions, authors } = page;
    if (!index(segmentCount) || from !== next || !Array.isArray(segments) || segments.length > 256) return false;
    for (const segment of segments) if (typeof segment !== "string") return false;
    const end: number = from + segments.length;
    if (end > segmentCount || page.next !== (end < segmentCount ? end : null)) return false;
    if (!object(resumeDocuments) || Object.entries(resumeDocuments).some(([k, v]) => !HASH.test(k) || typeof v !== "string")) return false;
    if (segmentCount === 0) {
      if (page.head !== null || Object.keys(resumeDocuments).length !== 0 || page.startDocument !== null) return false;
    } else {
      if (!segments.length || (from === 0 ? typeof page.startDocument !== "string" : page.startDocument !== null)) return false;
      if (!exact(page.head, ["segmentHash", "segmentCount"]) || page.head.segmentCount !== segmentCount) return false;
      const hash = page.head.segmentHash;
      if (typeof hash !== "string" || !HASH.test(hash) || (from > 0 && (hash !== head || segmentCount !== total))) return false;
      head = hash;
    }
    const marks = replayMarks(page, segments.length);
    if (!marks || Object.keys(marks.arrivals).length !== segments.length || !replayResolutions(page.resolutions, segments.length)) return false;
    const listed = personsOf(page.persons, segmentCount);
    if (!listed) return false;
    if (!people) {
      people = listed;
      total = segmentCount;
      for (const p of people) names.set(p.person, p.name);
      const first = spansOf(sessions, total, names);
      if (!first) return false;
      spans = first;
    } else {
      if (!Array.isArray(sessions) || sessions.length || people.length !== listed.length) return false;
      for (const [i, p] of people.entries()) {
        const other = listed[i]!;
        if (p.person !== other.person || p.name.givenName !== other.name.givenName || p.name.familyName !== other.name.familyName) return false;
      }
    }
    if (!Array.isArray(authors) || authors.length !== segments.length) return false;
    for (const row of authors) {
      if (!exact(row, ["person", "session"]) || !index(row.session) || typeof row.person !== "string") return false;
      const span = spans[row.session - 1];
      if (!span || names.get(row.person) !== span.sender.name || rows.length < span.firstIndex || rows.length > span.lastIndex) return false;
      // Both routes derive these minutes from evidence.segment.accepted_at.
      // Compare by the verified segment hash, never by the order of the JSON map.
      if (hashes) {
        const hash = hashes[rows.length - from];
        if (!hash) return false;
        const minute = marks.arrivals[hash]?.receivedAt;
        if ((rows.length === span.firstIndex && minute !== span.sender.startedAt)
          || (rows.length === span.lastIndex && minute !== span.sender.endedAt)) return false;
      }
      rows.push(span.sender);
    }
    next = end < segmentCount ? end : null;
    return true;
  }
  let valid = true;
  function add(page: unknown, hashes?: readonly string[]) {
    valid = valid && consume(page, hashes);
    return valid;
  }
  function finish(): ReplaySenders | null {
    if (!valid || next !== null || rows.length !== total) return null;
    // Validate both endpoints, never scan or fill an interval: A–B–A belongs to two senders.
    for (const span of spans) {
      if (rows[span.firstIndex] !== span.sender || rows[span.lastIndex] !== span.sender) return null;
    }
    return { notice: NOTICE, names: () => [...names.values()], senderAt: segment => index(segment) ? rows[segment] ?? null : null };
  }
  return { add, finish };
}
