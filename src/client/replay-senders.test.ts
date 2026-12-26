import { expect, it } from "vitest";
import { replaySenders } from "./replay-senders";

const a = "a".repeat(16);
const b = "b".repeat(16);
const minute = "2026-02-13T08:13:00.000Z";
const span = (person: string, number: number, firstIndex: number, lastIndex: number) =>
  ({ person, number, firstIndex, lastIndex, startedAt: minute, endedAt: minute });
const named = (person: string) => ({ person, familyName: "Ribić", givenName: "Iva" });
const unnamed = (person: string) => ({ person, familyName: null, givenName: null });

function page(from: number, size: number, count = 3) {
  const segments = Array.from({ length: size }, (_, i) => String(i + from));
  return {
    replayFormat: "ductura.replay-authors.v1", notice: "not_authorship_evidence",
    segmentCount: count, head: count ? { segmentHash: "e".repeat(64), segmentCount: count } : null,
    from, next: from + size < count ? from + size : null, segments,
    startDocument: from || !count ? null : "{}", resumeDocuments: {}, resolutions: {}, restores: {}, suggestions: {},
    arrivals: Object.fromEntries(segments.map(s => [s.padStart(64, "0"), { receivedAt: minute, late: false }])),
    persons: [named(a), named(b)],
    sessions: from ? [] : [span(a, 1, 0, 2), span(b, 2, 1, 1)],
    authors: segments.map(s => Number(s) === 1 ? { person: b, session: 2 } : { person: a, session: 1 }),
  };
}

it("joins A–B–A by zero-based segment across pages and distinguishes namesakes without exposing labels", () => {
  const first = page(0, 1);
  const rest = page(1, 2);
  const result = replaySenders([first, rest])!;
  expect(result.notice).toBe("not_authorship_evidence");
  expect(result.senderAt(0)).toEqual({ session: 1, name: { givenName: "Iva", familyName: "Ribić" }, startedAt: minute, endedAt: minute });
  expect(result.senderAt(1)?.session).toBe(2);
  expect(result.senderAt(1)?.name).not.toBe(result.senderAt(0)?.name);
  expect(result.senderAt(2)).toBe(result.senderAt(0));
  for (const n of [-1, 0.1, 3, NaN, Infinity]) expect(result.senderAt(n)).toBeNull();
});

it("allows one sender in two concurrent sessions A1–A2–A1 and preserves explicitly absent names", () => {
  const pages = [page(0, 2), page(2, 1)].map(p => ({
    ...p, persons: [unnamed(a)], sessions: p.sessions.map(s => ({ ...s, person: a })),
    authors: p.authors.map(row => ({ ...row, person: a })),
  }));
  const result = replaySenders(pages)!;
  expect(result.senderAt(1)?.name).toEqual({ givenName: null, familyName: null });
  expect(result.senderAt(1)?.name).toBe(result.senderAt(0)?.name);
  expect([0, 1, 2].map(n => result.senderAt(n)?.session)).toEqual([1, 2, 1]);
  pages[0]!.authors[1]!.session = 1;
  expect(replaySenders(pages)).toBeNull();
});

it("accepts only a single empty page for an empty record", () => {
  const empty = { ...page(0, 0, 0), persons: [], sessions: [] };
  expect(replaySenders([empty])!.senderAt(0)).toBeNull();
  expect(replaySenders([empty, empty])).toBeNull();
  expect(replaySenders([])).toBeNull();
  expect(replaySenders([{ ...empty, persons: [named(a)] }])).toBeNull();
});

it("checks the pin, cursor, persons, and absence of later sessions on every page", () => {
  const first = page(0, 2);
  const last = page(2, 1);
  const changed = [
    { head: { ...last.head, segmentHash: "f".repeat(64) } },
    { segmentCount: 4, head: { ...last.head, segmentCount: 4 }, next: 3 },
    { from: 1 }, { next: 3 }, { startDocument: "{}" }, { sessions: first.sessions }, { sessions: undefined },
    { persons: [named(a)] }, { persons: [named(b), named(a)] }, { persons: [named(a), unnamed(b)] },
    { persons: [named(a), { ...named(b), givenName: "Zora" }] }, { authors: [] }, { notice: null },
  ];
  for (const patch of changed) expect(replaySenders([first, { ...last, ...patch }])).toBeNull();
  for (const pages of [[first], [last], [first, first], [first, last, last]]) expect(replaySenders(pages)).toBeNull();
});

it("requires closed rows and a complete header matching the contract", () => {
  const valid = page(0, 3);
  for (const key of Object.keys(valid)) {
    const broken: Record<string, unknown> = { ...valid };
    delete broken[key];
    expect(replaySenders([broken])).toBeNull();
  }
  for (const patch of [
    { extra: null }, { notice: "authorship" }, { replayFormat: "ductus-evidence-replay-v1" },
    { segmentCount: 4 }, { head: null }, { head: { ...valid.head, segmentHash: "invalid" } },
    { segments: [] }, { startDocument: null }, { arrivals: {} }, { persons: null },
    { persons: [named(a), named(a)] }, { persons: [named(a), named(b), unnamed("c".repeat(16))] },
    { persons: [unnamed(a), named(b)] }, { persons: [named(a), { ...named(b), familyName: null }] },
    { persons: [named(a), { ...named(b), givenName: "" }] }, { persons: [named(a), { ...named(b), id: "x" }] },
    { sessions: [] }, { authors: null }, { authors: valid.authors.slice(0, 2) },
    { authors: [...valid.authors, valid.authors[0]] },
  ]) expect(replaySenders([{ ...valid, ...patch }])).toBeNull();
  for (const person of ["x", "A".repeat(16), "1".repeat(17)]) {
    expect(replaySenders([{ ...valid, persons: [named(person), named(b)],
      sessions: [span(person, 1, 0, 2), valid.sessions[1]],
      authors: valid.authors.map(row => row.person === a ? { ...row, person } : row),
    }])).toBeNull();
  }
});

it("rejects out-of-range, missing, invented and inconsistent session endpoints", () => {
  const valid = page(0, 3);
  for (const patch of [
    { number: 0 }, { number: 2 }, { firstIndex: -1 }, { firstIndex: 1 }, { lastIndex: 3 },
    { lastIndex: 1.5 }, { lastIndex: 0 }, { person: b }, { extra: true },
    { startedAt: "2026-02-30T08:13:00.000Z" }, { endedAt: "2026-02-13T08:12:00.000Z" },
    { startedAt: "2026-02-13T08:12:01.000Z" },
  ]) expect(replaySenders([{ ...valid, sessions: [{ ...valid.sessions[0], ...patch }, valid.sessions[1]] }])).toBeNull();
  for (const patch of [
    { session: 1 }, { session: 0 }, { session: 3 }, { session: 1.5 }, { person: a },
    { person: "d".repeat(16) }, { givenName: "Iva" }, { session: 1, person: a },
  ]) expect(replaySenders([{ ...valid, authors: [valid.authors[0], { ...valid.authors[1], ...patch }, valid.authors[2]] }])).toBeNull();
  // Every row is in range, yet the session of B does not own its declared last segment.
  expect(replaySenders([{ ...valid, sessions: [valid.sessions[0], span(b, 2, 1, 2)] }])).toBeNull();
});

it("keeps all sessions even when each spans most of a long record", () => {
  const count = 8192;
  const pages = [];
  for (let from = 0; from < count; from += 256) {
    const p = page(from, 256, count);
    pages.push({ ...p, persons: [named(a)],
      sessions: from ? [] : Array.from({ length: count / 2 }, (_, i) => span(a, i + 1, i, count - i - 1)),
      authors: p.segments.map(s => ({ person: a, session: Math.min(Number(s) + 1, count - Number(s)) })),
    });
  }
  const result = replaySenders(pages)!;
  expect(result.senderAt(count - 1)).toBe(result.senderAt(0));
  expect(result.senderAt(count / 2)?.session).toBe(count / 2);
});
