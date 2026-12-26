import { describe, expect, it } from "vitest";
import { createApi } from "./api";

// STE-KOD-2: a parentId that is no uuid never leaves the client.
const id = "00000000-0000-4000-8000-00000000c102";

describe("parentId in a code request", () => {
  it("refuses a parentId that is no uuid", async () => {
    let calls = 0;
    const api = createApi({ baseUrl: "http://127.0.0.1:1", fetchImpl: async () => { calls += 1; return Response.json({}); } });
    const bad = { parentId: "nije-uuid" };
    expect(await api("student.qual-code.patch", { params: { id }, query: undefined, body: bad })).toMatchObject({ ok: false, code: "client_rejected" });
    expect(await api("student.qual-codes.post", { params: undefined, query: undefined, body: { name: "Vrijeme i rokovi", ...bad } }))
      .toMatchObject({ ok: false, code: "client_rejected" });
    expect(calls).toBe(0);
  });
});
