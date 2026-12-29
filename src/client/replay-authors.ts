/**
 * IP-14: sender labels for an already verified replay. A person is local to this
 * record and says who sent a segment, not who wrote the text. No partial result,
 * independent cache, or fallback to another head if the record has changed.
 */
import { browserTransport, createApi, type ApiResult } from "./api";
import { parseReplayPage, REPLAY_PAGE_FORMAT } from "./replay";
import type { ReplayRecord } from "./replay-record/replay-player";

const route = "evidence.replay-authors.post";
type Page = Extract<ApiResult<typeof route>, { ok: true }>["body"];
type Labels = Pick<Page, "notice" | "persons" | "sessions" | "authors">;
type Outcome = ({ kind: "ok" } & Labels) | { kind: "unavailable" | "signedOut" | "notFound" };
const unavailable = { kind: "unavailable" } as const;

const minute = (value: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

function validDirectory(page: Page) {
  const people = new Set<string>();
  for (const { person, givenName, familyName } of page.persons) {
    if (!/^[0-9a-f]{16}$/.test(person) || people.has(person)) return false;
    if (givenName !== null || familyName !== null) {
      if (!givenName?.trim() || !familyName?.trim()) return false;
    }
    people.add(person);
  }
  const seen = new Set<string>();
  let previous = -1;
  for (const [i, s] of page.sessions.entries()) {
    if (s.number !== i + 1 || !people.has(s.person) ||
        !Number.isSafeInteger(s.firstIndex) || s.firstIndex <= previous ||
        !Number.isSafeInteger(s.lastIndex) || s.lastIndex < s.firstIndex || s.lastIndex >= page.segmentCount ||
        !minute(s.startedAt) || !minute(s.endedAt) || s.startedAt > s.endedAt) return false;
    previous = s.firstIndex;
    seen.add(s.person);
  }
  return seen.size === people.size;
}

function samePeople(a: Page["persons"], b: Page["persons"]) {
  return a.length === b.length && a.every((p, i) => p.person === b[i]?.person &&
    p.givenName === b[i]!.givenName && p.familyName === b[i]!.familyName);
}

/** Sessions may overlap. Only the segment's own label says which session sent it. */
function consistent({ sessions, authors }: Labels) {
  for (const [i, author] of authors.entries()) {
    const s = sessions[author.session - 1];
    if (!s || s.person !== author.person || i < s.firstIndex || i > s.lastIndex) return false;
  }
  return sessions.every(s => authors[s.firstIndex]?.session === s.number && authors[s.lastIndex]?.session === s.number);
}

export async function fetchReplayAuthors(
  documentId: string, record: Pick<ReplayRecord, "head" | "segments" | "startDocument">, current: () => boolean,
  fetcher: typeof browserTransport = browserTransport,
): Promise<Outcome> {
  const { head, segments, startDocument } = record;
  if ((head?.segmentCount ?? 0) !== segments.length) return unavailable;
  const call = createApi({ protocol: "1", fetchImpl: fetcher });
  let labels: Labels | undefined;
  let from: number | null = 0;
  try {
    while (from !== null) {
      if (!current()) return { kind: "signedOut" };
      const result: ApiResult<typeof route> = await call(route, {
        params: undefined, query: undefined, body: from === 0 || !head ? { documentId, from: 0 } : { documentId, from, head },
      });
      if (!current()) return { kind: "signedOut" };
      if (!result.ok) {
        if (result.status === 401) return { kind: "signedOut" };
        if (result.status === 404) return { kind: "notFound" };
        return unavailable;
      }
      const { replayFormat, notice, persons, sessions, authors, ...shared } = result.body;
      if (replayFormat !== "ductura.replay-authors.v1" || notice !== "not_authorship_evidence") return unavailable;
      // The record fields obey ordinary replay paging rules. Its contiguous
      // sessions deliberately do not participate in this overlapping directory.
      const page = parseReplayPage({ ...shared, replayFormat: REPLAY_PAGE_FORMAT }, from, head);
      if (!page || page.segmentCount !== segments.length || page.segments.length !== authors.length ||
          page.startDocument !== (from === 0 ? startDocument : null) ||
          page.segments.some((bytes, i) => bytes !== segments[page.from + i])) return unavailable;
      if (!labels) {
        if (!validDirectory(result.body)) return unavailable;
        labels = { notice, persons, sessions, authors: [] };
      } else if (sessions.length || !samePeople(persons, labels.persons)) return unavailable;
      labels.authors.push(...authors);
      from = page.next;
    }
  } catch {
    return unavailable;
  }
  return labels && consistent(labels) ? { kind: "ok", ...labels } : unavailable;
}
