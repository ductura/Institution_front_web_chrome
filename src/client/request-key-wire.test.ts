import { describe, expect, it } from "vitest";

import { createApi } from "./api";

// ARH-S9b: the routes of the server's extract that take a request key. A key that is not a UUID never leaves the browser.
const KEY = "00000000-0000-4000-8000-0000000000a1";
const D = "izmisljeni-rad-0001";
const passage = { nodeId: "n1", quote: "Izmjereni uzorak." };
const ROUTES = [
  ["teacher.work-teams-second.post", { assignmentId: KEY }, {}, 201, { teamId: KEY }, `/teacher/assignments/${KEY}/teams-v2`],
  ["work.event-disputes.post", { documentId: D }, { kind: "dispute", eventId: "pastes/0", text: "tekst" }, 201, { disputeId: KEY, createdAt: "2026-11-21T09:15:00.123Z" }, `/works/${D}/event-disputes`],
  ["work.studio-exchange.post", { documentId: D, lane: "portfolio" }, { op: "create", lane: "portfolio", period: "2026-11", skill: "argument", text: "tekst" }, 200, { saved: true }, `/works/${D}/studio-exchange/portfolio`],
  ["work.studio-exchange.post", { documentId: D, lane: "mentors" }, { op: "create", lane: "mentors", ...passage, topic: "Tema", lead: "Uputa", otherId: KEY }, 200, { saved: true }, `/works/${D}/studio-exchange/mentors`],
] as const;

function answering(status: number, body: unknown, seen: { url: string; body: unknown }[]) {
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    seen.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return createApi({ baseUrl: "http://example.test", fetchImpl });
}

describe("request key on the wire", () => {
  it.each(ROUTES)("%s %j sends the key and refuses anything that is not one", async (id, params, body, status, reply, path) => {
    const seen: { url: string; body: unknown }[] = [];
    const call = answering(status, reply, seen);
    expect(await call(id, { params, body: { ...body, requestKey: KEY } } as never)).toMatchObject({ ok: true, status });
    expect(seen).toEqual([{ url: `http://example.test/api/v1${path}`, body: { ...body, requestKey: KEY } }]);
    expect(await call(id, { params, body: { ...body, requestKey: "tekst rada" } } as never)).toMatchObject({ ok: false, status: 0 });
    expect(seen).toHaveLength(1);
  });

  it("a write on an entry that exists takes no key", async () => {
    const seen: { url: string; body: unknown }[] = [];
    const answer = await answering(200, { saved: true }, seen)("work.studio-exchange.post", { params: { documentId: D, lane: "audio" }, body: { op: "revoke", lane: "audio", id: KEY, revision: 1, requestKey: KEY } } as never);
    expect(answer).toMatchObject({ ok: false, status: 0 });
    expect(seen).toHaveLength(0);
  });
});
