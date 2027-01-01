// R-152: the withheld items of a legal hold over a stub transport, with the contract's vectors and invented data.
import { describe, expect, it, vi } from "vitest";
import contractVectors from "./migration-contract-vectors.generated.json" with { type: "json" };
import { fetchWithheldItems, recordWithheldItem } from "./withheld-items";

const BASE = "https://ductura.example.invalid";
const HOLD = "b1520000-0000-4000-8000-000000000001";
const ITEM = "e1520000-0000-4000-8000-000000000001";
const ITEM2 = "e1520000-0000-4000-8000-000000000002";
const INPUT = { itemType: "private_note", itemDate: "2026-11-20", basis: "student_privacy" } as const;
const NONE: ReadonlySet<string> = new Set();
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const refusal = (status: number, code: string) => json(status, { error: code, code, messageKey: `errors.${code}`, status });
const server = (...answers: (() => Response)[]) => {
  let at = 0;
  return vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) => answers[Math.min(at++, answers.length - 1)]!());
};
const sent = (fetchImpl: ReturnType<typeof server>) => fetchImpl.mock.calls.map(([, init]) => JSON.parse(String(init?.body)) as Record<string, string>);

describe("fetchWithheldItems", () => {
  it("reads the contract's vector without who recorded the items", async () => {
    const vector = contractVectors.find((v) => v.route === "institution.withheld-items.get" && v.name === "list")!;
    const fetchImpl = server(() => json(200, vector.response.body));
    const out = await fetchWithheldItems(HOLD, { baseUrl: BASE, fetchImpl });
    expect(out.kind === "ok" && out.value.map((i) => [i.itemType, i.basis, i.itemDate])).toEqual([
      ["private_note", "student_privacy", "2026-11-20"], ["other_student_material", "other_person_rights", "2026-11-02"],
    ]);
    expect(JSON.stringify(out)).not.toContain("recordedBy");
    expect(String(fetchImpl.mock.calls[0]![0])).toBe(`${BASE}/api/v1/institution/legal-holds/${HOLD}/withheld-items`);
  });

  it("does not trust an item twice or an item that carries text", async () => {
    const item = { itemId: ITEM, ...INPUT, recordedBy: HOLD, recordedAt: "2026-11-21T09:15:00.000Z" };
    for (const items of [[item, item], [{ ...item, text: "Rečenica rada." }]])
      expect(await fetchWithheldItems(HOLD, { baseUrl: BASE, fetchImpl: server(() => json(200, { items })) })).toEqual({ kind: "unavailable" });
  });

  it.each([[401, "unauthorized", "signedOut"], [403, "forbidden", "denied"], [404, "not_found", "unavailable"], [503, "unavailable", "unavailable"]] as const)(
    "%i is %s", async (status, code, kind) => {
      expect(await fetchWithheldItems(HOLD, { baseUrl: BASE, fetchImpl: server(() => refusal(status, code)) })).toEqual({ kind });
    });
});

describe("recordWithheldItem", () => {
  it("sends exactly the kind, the date, the basis and a key", async () => {
    const fetchImpl = server(() => json(201, { itemId: ITEM }));
    expect(await recordWithheldItem(HOLD, INPUT, NONE, { baseUrl: BASE, fetchImpl })).toMatchObject({ kind: "done" });
    expect(sent(fetchImpl)).toEqual([{ ...INPUT, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
  });

  it("refuses text of a work before anything is sent", async () => {
    const fetchImpl = server(() => json(201, { itemId: ITEM }));
    const out = await recordWithheldItem(HOLD, { ...INPUT, text: "Rečenica rada." } as typeof INPUT, NONE, { baseUrl: BASE, fetchImpl });
    expect(out).toMatchObject({ kind: "refused" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("repeats a lost attempt with its key, and takes the same values again as a second item", async () => {
    const input = { ...INPUT, itemDate: "2026-11-19" };
    const fetchImpl = server(() => refusal(503, "unavailable"), () => json(201, { itemId: ITEM }), () => json(201, { itemId: ITEM2 }));
    const options = { baseUrl: BASE, fetchImpl };
    expect((await recordWithheldItem(HOLD, input, NONE, options)).kind).toBe("unconfirmed");
    expect((await recordWithheldItem(HOLD, input, NONE, options)).kind).toBe("done");
    expect((await recordWithheldItem(HOLD, input, new Set([ITEM]), options)).kind).toBe("done");
    const keys = sent(fetchImpl).map((body) => body.requestKey);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it("a released hold is a refusal with its status", async () => {
    expect(await recordWithheldItem(HOLD, INPUT, NONE, { baseUrl: BASE, fetchImpl: server(() => refusal(409, "conflict")) })).toMatchObject({ kind: "refused", status: 409 });
  });
});
