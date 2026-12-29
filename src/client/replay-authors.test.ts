import { afterAll, beforeAll, expect, it, vi } from "vitest";

import type { ApiResult } from "./api";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };
import { fetchReplayAuthors } from "./replay-authors";

type Page = Extract<ApiResult<"evidence.replay-authors.post">, { ok: true }>["body"];
const first = vectors.find(v => v.route === "evidence.replay-authors.post" && v.name === "first-page")!.response.body as Page;
const doc = "dokument-izmisljeni-zv-1";
const [a, b] = ["1111111111111111", "2222222222222222"] as const;
const record = {
  startDocument: first.startDocument, resumeDocuments: {}, segments: ["one", "two", "three"],
  head: { segmentCount: 3, segmentHash: "a".repeat(64) },
};
const persons = [a, b].map(person => ({ person, givenName: null, familyName: null }));
const sessions = [
  { ...first.sessions[0]!, person: a, number: 1, firstIndex: 0, lastIndex: 2 },
  { ...first.sessions[0]!, person: b, number: 2, firstIndex: 1, lastIndex: 1 },
];
const authors = [{ person: a, session: 1 }, { person: b, session: 2 }, { person: a, session: 1 }];
const start: Page = { ...first, persons, sessions, authors: authors.slice(0, 2), head: record.head, segmentCount: 3, next: 2, segments: record.segments.slice(0, 2) };
const end: Page = { ...start, sessions: [], authors: authors.slice(2), startDocument: null, from: 2, next: null, segments: ["three"] };

beforeAll(() => { vi.stubGlobal("location", { origin: "http://localhost" }); });
afterAll(() => { vi.unstubAllGlobals(); });

function sending(...pages: (Page | number)[]) {
  return vi.fn<typeof fetch>(async () => {
    const next = pages.shift();
    return new Response(JSON.stringify(typeof next === "number" ? { error: "unavailable" } : next),
      { status: typeof next === "number" ? next : 200, headers: { "content-type": "application/json" } });
  });
}

it("binds alternating senders by segment across pages even for two missing names", async () => {
  const send = sending(start, end);
  expect(await fetchReplayAuthors(doc, record, () => true, send)).toEqual({
    kind: "ok", notice: "not_authorship_evidence", persons, sessions, authors,
  });
  expect(send.mock.calls.map(([url, init]) => [String(url), init?.cache, init?.credentials, JSON.parse(String(init?.body))])).toEqual([
    ["http://localhost/api/v1/evidence/replay-authors", "no-store", "same-origin", { documentId: doc, from: 0 }],
    ["http://localhost/api/v1/evidence/replay-authors", "no-store", "same-origin", { documentId: doc, from: 2, head: record.head }],
  ]);
});

it("refuses a changed person, wrong page, different segment or head and a second session directory", async () => {
  for (const change of [{ persons: [persons[0]!] }, { segments: ["wrong"] }, { authors: [] }, { authors: [{ person: b, session: 1 }] },
    { sessions }, { from: 1 }, { head: { ...record.head, segmentHash: "b".repeat(64) } }, { authors: [{ person: b, session: 2 }] }]) {
    expect(await fetchReplayAuthors(doc, record, () => true, sending(start, { ...end, ...change }))).toEqual({ kind: "unavailable" });
  }
});

it("rejects ambiguous persons, unreferenced senders, broken session boundaries and an absent notice", async () => {
  const named = { ...persons[0]!, givenName: "Ana", familyName: "Izmišljena" };
  for (const change of [{ persons: [named, named] }, { persons: [{ ...named, familyName: null }, persons[1]!] },
    { persons: [...persons, { ...named, person: "3333333333333333" }] }, { sessions: [{ ...sessions[0]!, lastIndex: 1 }, sessions[1]!] },
    { sessions: [{ ...sessions[0]!, startedAt: "2026-02-31T10:00:00.000Z" }, sessions[1]!] }, { notice: undefined }]) {
    expect(await fetchReplayAuthors(doc, record, () => true, sending({ ...start, ...change } as Page, end))).toEqual({ kind: "unavailable" });
  }
});

it("never falls back to another route, returns partial names or mutates a verified ordinary replay", async () => {
  const copy = structuredClone(record);
  for (const status of [401, 403, 404, 409, 503]) {
    const send = sending(start, status);
    expect(await fetchReplayAuthors(doc, record, () => true, send)).toEqual({
      kind: status === 401 ? "signedOut" : status === 404 ? "notFound" : "unavailable",
    });
    expect(send).toHaveBeenCalledTimes(2);
  }
  expect(await fetchReplayAuthors(doc, record, () => true, sending(404))).toEqual({ kind: "notFound" });
  expect(record).toEqual(copy);
});

it("does not deliver names after sign-out while the final page is in flight", async () => {
  const send = sending(start, end);
  expect(await fetchReplayAuthors(doc, record, () => send.mock.calls.length < 2, send)).toEqual({ kind: "signedOut" });
});

it("preserves two distinct labels for the same name", async () => {
  const names = [a, b].map(person => ({ person, givenName: "Ana", familyName: "Izmišljena" }));
  const outcome = await fetchReplayAuthors(doc, record, () => true, sending({ ...start, persons: names }, { ...end, persons: names }));
  expect(outcome).toEqual({ kind: "ok", notice: start.notice, authors, sessions, persons: names });
});

it("does not request sender data after access ends or without a matching head", async () => {
  const send = sending(start);
  expect(await fetchReplayAuthors(doc, record, () => false, send)).toEqual({ kind: "signedOut" });
  expect(await fetchReplayAuthors(doc, { ...record, head: null }, () => true, send)).toEqual({ kind: "unavailable" });
  expect(send).not.toHaveBeenCalled();
});
