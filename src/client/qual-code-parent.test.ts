import { describe, expect, it } from "vitest";
import { createApi } from "./api";

// STE-KOD-2: parentId is accepted before the server sends it; a code without the field stays valid.
// Requests take it only once the server does (SRV #2053).
const id = "00000000-0000-4000-8000-00000000c102";
const code = { id, name: "Vrijeme i rokovi", description: "", order: 2 };
const parents = [{ parentId: "00000000-0000-4000-8000-00000000c101" }, { parentId: null }, {}] as const;

const apiOf = (answer: () => Response, sent: unknown[] = []) => createApi({
  baseUrl: "http://127.0.0.1:1",
  fetchImpl: async (url, init) => {
    const request = new Request(url, init);
    if (request.method !== "GET") sent.push(await request.json());
    return answer();
  },
});

describe("parentId of a code through createApi", () => {
  it.each(parents)("reads %o", async (parent) => {
    const sent: unknown[] = [];
    const body = { name: code.name };
    const answer = { ...code, ...parent };
    expect(await apiOf(() => Response.json({ codes: [answer] }))("student.qual-codes.get", { params: undefined, query: undefined, body: undefined }))
      .toMatchObject({ ok: true, body: { codes: [answer] } });
    expect(await apiOf(() => Response.json(answer, { status: 201 }), sent)("student.qual-codes.post", { params: undefined, query: undefined, body }))
      .toMatchObject({ ok: true, body: answer });
    expect(await apiOf(() => Response.json(answer), sent)("student.qual-code.patch", { params: { id }, query: undefined, body }))
      .toMatchObject({ ok: true, body: answer });
    expect(sent).toEqual([body, body]);
  });

  it("refuses a parentId that is no uuid in an answer", async () => {
    const api = apiOf(() => Response.json({ codes: [{ ...code, parentId: "nije-uuid" }] }));
    expect(await api("student.qual-codes.get", { params: undefined, query: undefined, body: undefined })).toMatchObject({ ok: false });
  });
});
