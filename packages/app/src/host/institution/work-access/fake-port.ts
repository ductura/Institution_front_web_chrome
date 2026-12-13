// An in-memory server for "Trag pristupa" (NF-A-TRAG-PRISTUPA-WEB): invented people, courses and works only. Tests only.
// It answers as the contract says: newest first, 50 rows a page, nextPage or null, an unknown work or person 404,
// since not before until 422.
import { OPERATION, type TrailCall, type TrailEntry, type TrailPage, type TrailQuery } from "./contract";

export const PERSON = {
  ana: "0b6d7a9e-3c1f-4c2a-9d5e-1a2b3c4d5e01",
  ivo: "0b6d7a9e-3c1f-4c2a-9d5e-1a2b3c4d5e02",
} as const;
export const WORK = { esej: "demo-rad-esej-1", seminar: "demo-rad-seminar-2" } as const;
const COURSE = { id: "5f0c2d1e-8a7b-4c6d-9e0f-112233445566", name: "Izmišljeni kolegij iz metodologije", academicYear: "2026/2027" };

const START = Date.parse("2026-12-10T09:00:00.000Z");
const MINUTE = 60_000;
const id = (n: number) => `9a1b2c3d-0000-4000-8000-${String(n).padStart(12, "0")}`;

/**
 * Sixty openings, newest first: Ana (teacher) and Ivo (mentor) alternate on two works, every seventh is an anonymous
 * peer review, one reader has no name and one work has no title.
 */
export function demoEntries(count = 60): TrailEntry[] {
  return Array.from({ length: count }, (_, i): TrailEntry => {
    const peer = i % 7 === 6;
    const ana = i % 2 === 0;
    return {
      id: id(i + 1),
      at: new Date(START - i * 37 * MINUTE).toISOString(),
      readerRole: peer ? "peer_reviewer" : ana ? "teacher" : "mentor",
      surface: (["live_view", "replay", "submitted_text", "process_summary", "declaration", "fast_path"] as const)[i % 6]!,
      reader: peer ? null : { id: ana ? PERSON.ana : PERSON.ivo, name: ana ? { givenName: "Ana", familyName: "Izmišljena" } : i === 1 ? null : { givenName: "Ivo", familyName: "Primjerić" } },
      work: i % 3 === 0
        ? { documentId: WORK.seminar, assignmentTitle: i === 3 ? null : "Seminarski rad o izmišljenom gradu", owner: { givenName: "Marta", familyName: "Testić" } }
        : { documentId: WORK.esej, assignmentTitle: "Esej o izmišljenom pokusu", owner: null },
      course: COURSE,
    };
  });
}

type Options = { entries?: TrailEntry[]; status?: number; code?: string; throws?: boolean; body?: unknown };

export function fakeTrailServer(opts: Options = {}) {
  const queries: TrailQuery[] = [];
  const entries = opts.entries ?? demoEntries();
  const call: TrailCall = async (operation, input) => {
    if (operation !== OPERATION) throw new Error(`unexpected ${operation}`);
    const query = input.query ?? {};
    queries.push(structuredClone(query));
    if (opts.throws === true) throw new Error("offline");
    if (opts.status !== undefined) return { ok: false as const, status: opts.status, code: (opts.code ?? "unavailable") as "unavailable" };
    if (opts.body !== undefined) return { ok: true as const, status: 200 as const, headers: {}, body: structuredClone(opts.body) as TrailPage };
    if (query.documentId !== undefined && !Object.values<string>(WORK).includes(query.documentId)) return { ok: false as const, status: 404, code: "not_found" as const };
    if (query.personId !== undefined && !Object.values<string>(PERSON).includes(query.personId)) return { ok: false as const, status: 404, code: "not_found" as const };
    if (query.since !== undefined && query.until !== undefined && query.since >= query.until) return { ok: false as const, status: 422, code: "invalid_input" as const };
    const page = query.page === undefined ? 1 : Number(query.page);
    const matching = entries.filter((entry) =>
      (query.documentId === undefined || entry.work.documentId === query.documentId)
      && (query.personId === undefined || entry.reader?.id === query.personId)
      && (query.since === undefined || entry.at >= query.since)
      && (query.until === undefined || entry.at < query.until));
    const rows = matching.slice((page - 1) * 50, page * 50);
    const body: TrailPage = { entries: structuredClone(rows), page, pageSize: 50, nextPage: matching.length > page * 50 ? page + 1 : null };
    return { ok: true as const, status: 200 as const, headers: {}, body };
  };
  return { call, queries };
}
