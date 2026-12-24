import { describe, expect, it, vi } from "vitest";

import { openPlacement, signEntries } from "./read";

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const api = (answer: Answer) => vi.fn(async () => answer) as never;
const fail = (status: number, code: string): Answer => ({ ok: false, status, code });
const OPEN = { mentorshipId: "m1", organisationName: "Ogledna d.o.o.", startsOn: "2026-03-02", endsOn: "2026-06-30" };

describe("openPlacement", () => {
  it("sends the body to practice.placements.post and returns the id", async () => {
    const call = vi.fn(async () => ({ ok: true as const, status: 201, body: { placementId: "p1" } }));
    expect(await openPlacement(call as never, OPEN)).toEqual({ kind: "opened", placementId: "p1" });
    expect(call).toHaveBeenCalledWith("practice.placements.post", { params: undefined, query: undefined, body: { ...OPEN, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) } });
  });
  it("keeps the request key while the outcome is unknown; a changed field or a refusal takes a new one", async () => {
    const send = async (body: typeof OPEN, answer: Answer) => {
      const call = vi.fn(async (_operation: string, _input: { body: { requestKey: string } }) => answer);
      await openPlacement(call as never, body);
      return call.mock.calls[0]![1].body.requestKey;
    };
    const down = fail(503, "unavailable");
    const first = await send(OPEN, down);
    expect(await send(OPEN, down)).toBe(first);
    expect(await send(OPEN, fail(422, "invalid_input"))).toBe(first);
    const keys = [first, await send(OPEN, down)];
    for (const change of [{ mentorshipId: "m2" }, { organisationName: "Druga ogledna d.o.o." }, { startsOn: "2026-03-03" }, { endsOn: "2026-06-29" }]) keys.push(await send({ ...OPEN, ...change } as typeof OPEN, down));
    expect(new Set(keys).size).toBe(6);
  });
  it("keeps every refusal apart and never calls a refusal opened", async () => {
    // Its own content: an earlier test left the key of OPEN after an unknown answer.
    const open = { ...OPEN, organisationName: "Ogledna odbijanja d.o.o." };
    expect(await openPlacement(api(fail(401, "unauthorized")), open)).toEqual({ kind: "signedOut" });
    expect(await openPlacement(api(fail(404, "not_found")), open)).toEqual({ kind: "notFound" });
    expect(await openPlacement(api(fail(422, "invalid_input")), open)).toEqual({ kind: "invalid" });
    expect(await openPlacement(api(fail(503, "unavailable")), open)).toEqual({ kind: "unknown" });
    expect(await openPlacement(api(fail(403, "origin_mismatch")), { ...open, organisationName: "Ogledna podrijetla d.o.o." })).toEqual({ kind: "unknown" });
  });
  it.each([[422, "invalid_input", "other"], [403, "forbidden", "denied"]] as const)("a %i after a lost answer stays unknown: the first attempt may have opened the practice", async (status, code, why) => {
    const open = { ...OPEN, organisationName: `Ogledna ${status} d.o.o.` };
    expect(await openPlacement(api(fail(503, "unavailable")), open)).toEqual({ kind: "unknown" });
    expect(await openPlacement(api(fail(status, code)), open)).toEqual({ kind: "unknown", why });
  });
  it("a rejected transport is unknown, never an exception", async () => {
    expect(await openPlacement(vi.fn(async () => { throw new TypeError("network"); }) as never, OPEN)).toEqual({ kind: "unknown" });
  });
});

describe("signEntries", () => {
  it("asks for the practice by its id with the body as given", async () => {
    const call = vi.fn(async () => ({ ok: true as const, status: 201, body: { signoffId: "s1", entryCount: 3, entriesSha256: "0".repeat(64) } }));
    expect(await signEntries(call as never, "p1", { throughDate: "2026-04-05" })).toEqual({ kind: "signed", entryCount: 3, signoffId: "s1" });
    expect(call).toHaveBeenCalledWith("practice.signoffs.post", { params: { placementId: "p1" }, query: undefined, body: { throughDate: "2026-04-05" } });
  });
  it("reads another mentor's or an unknown practice as not found, and 409 as nothing to sign", async () => {
    expect(await signEntries(api(fail(404, "not_found")), "p9", { throughDate: "2026-04-05" })).toEqual({ kind: "notFound" });
    expect(await signEntries(api(fail(409, "nothing_to_sign")), "p1", { throughDate: "2026-04-05" })).toEqual({ kind: "nothingToSign" });
    expect(await signEntries(api(fail(401, "session_expired")), "p1", { throughDate: "2026-04-05" })).toEqual({ kind: "signedOut" });
    expect(await signEntries(api(fail(422, "invalid_input")), "p1", { throughDate: "2026-04-05" })).toEqual({ kind: "invalid" });
  });
  it("a lost answer is unknown: the signature may have been recorded", async () => {
    expect(await signEntries(api(fail(503, "unavailable")), "p1", { throughDate: "2026-04-05" })).toEqual({ kind: "unknown" });
    expect(await signEntries(vi.fn(async () => { throw new Error("x"); }) as never, "p1", { throughDate: "2026-04-05" })).toEqual({ kind: "unknown" });
  });
});
