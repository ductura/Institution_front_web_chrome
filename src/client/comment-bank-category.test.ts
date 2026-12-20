import { describe, expect, it } from "vitest";
import { createApi } from "./api";

const entryId = "00000000-0000-4000-8000-0000000000a1";
const createdAt = "2026-11-03T10:00:00.000Z";
const fields = { text: "Provjerite odlomke.", kind: "sugg", label: null } as const;

describe("teacher comment bank categories through createApi", () => {
  it.each([null, "structure", "citation", "language", "content"] as const)("sends and reads %s on the real contract", async category => {
    const sent: unknown[] = [];
    const body = { ...fields, category };
    const api = createApi({
      baseUrl: "http://127.0.0.1:1",
      fetchImpl: async (url, init) => {
        const request = new Request(url, init);
        if (request.method === "GET") return Response.json({ entries: [{ id: entryId, createdAt, ...body }] });
        sent.push([request.method, await request.json()]);
        return request.method === "POST" ? Response.json({ id: entryId, createdAt }, { status: 201 }) : new Response(null, { status: 204 });
      },
    });
    expect(await api("teacher.comment-bank.post", { params: undefined, query: undefined, body })).toMatchObject({ ok: true, status: 201 });
    expect(await api("teacher.comment-bank-entry.put", { params: { entryId }, query: undefined, body })).toMatchObject({ ok: true, status: 204 });
    expect(sent).toEqual([["POST", body], ["PUT", body]]);
    expect(await api("teacher.comment-bank.get", { params: undefined, query: undefined, body: undefined }))
      .toMatchObject({ ok: true, body: { entries: [{ ...body, id: entryId }] } });
  });

  it("still refuses an unknown category before transport", async () => {
    let calls = 0;
    const api = createApi({ baseUrl: "http://127.0.0.1:1", fetchImpl: async () => { calls++; throw new Error("unexpected transport"); } });
    const body = { ...fields, category: "other" } as never;
    expect(await api("teacher.comment-bank.post", { params: undefined, query: undefined, body })).toMatchObject({ ok: false, code: "client_rejected" });
    expect(await api("teacher.comment-bank-entry.put", { params: { entryId }, query: undefined, body })).toMatchObject({ ok: false, code: "client_rejected" });
    expect(calls).toBe(0);
  });
});
