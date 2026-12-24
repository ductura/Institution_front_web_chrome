import { describe, expect, it, vi } from "vitest";

import { RETRY_MAX_MS } from "@/client/submission";

import { searchable, searchPeople } from "./people-search";

const EVA = {
  personId: "33333333-3333-4333-8333-333333333333", name: { givenName: "Eva", familyName: "Zamišljena" },
  roles: ["teacher"], state: "active", sameName: false, sameNameAndRoles: false,
};
const signal = new AbortController().signal;
const by = (fetchImpl: typeof fetch) => ({ baseUrl: "http://localhost", fetchImpl });
const answering = (body: unknown) => by(async () => Response.json(body));
const refusing = (status: number, retryAfter: string | null = null) =>
  by(async () => Response.json({ error: "refused" }, { status, headers: retryAfter === null ? {} : { "retry-after": retryAfter } }));

describe("the name sent to the search", () => {
  it.each([
    ["", null], [" e ", null], ["š", null], ["- .", "- ."], ["ev", "ev"], ["  Eva \t Zam ", "Eva Zam"], ["Šć", "Šć"], ["a b", "a b"],
    ["Eva\u0000\nZam", "Eva Zam"], ["x".repeat(130), "x".repeat(100)],
  ])("%j is sent as %j", (text, sent) => { expect(searchable(text)).toBe(sent); });
});

describe("the answer of the search", () => {
  it("asks for active people who can be appointed, with the role only when one is chosen", async () => {
    const call = vi.fn<typeof fetch>(async () => Response.json({ users: [EVA], more: true }));
    expect(await searchPeople("eva", "teacher", signal, by(call))).toEqual({ kind: "ok", value: { users: [EVA], more: true } });
    await searchPeople("eva", null, signal, by(call));
    expect(call.mock.calls.map(([url]) => String(url))).toEqual([
      "http://localhost/api/v1/institution/users/search?name=eva&role=teacher&state=active&appointable=true",
      "http://localhost/api/v1/institution/users/search?name=eva&state=active&appointable=true",
    ]);
    expect(call.mock.calls.every(([, init]) => init?.method === "GET" && init.signal === signal)).toBe(true);
  });

  it.each([
    ["without more", { users: [EVA] }],
    ["without the mark of a shared name", { users: [{ ...EVA, sameNameAndRoles: undefined }], more: false }],
    ["with a person who left", { users: [{ ...EVA, state: "left" }], more: false }],
    ["with an unknown role", { users: [{ ...EVA, roles: ["owner"] }], more: false }],
    ["with the same person twice", { users: [EVA, EVA], more: false }],
    ["with more than a hundred people", { users: Array.from({ length: 101 }, () => EVA), more: true }],
    ["with more people but nobody sent", { users: [], more: true }],
    ["that is not an object", null],
  ])("an answer %s is unavailable, never an empty list", async (_name, body) => {
    expect(await searchPeople("eva", null, signal, answering(body))).toEqual({ kind: "unavailable" });
  });

  it.each([[401, "signedOut"], [403, "denied"], [422, "unavailable"], [503, "unavailable"]])("%i is %s", async (status, kind) => {
    expect(await searchPeople("eva", null, signal, refusing(status))).toEqual({ kind });
  });

  it("a thrown call is unavailable", async () => {
    expect(await searchPeople("eva", null, signal, by(async () => { throw new TypeError("offline"); }))).toEqual({ kind: "unavailable" });
  });

  it.each([["7", 7_000], [null, 5_000], ["999999", RETRY_MAX_MS]])("429 with Retry-After %j waits %i ms", async (header, waitMs) => {
    expect(await searchPeople("eva", null, signal, refusing(429, header))).toEqual({ kind: "tooMany", waitMs });
  });
});
