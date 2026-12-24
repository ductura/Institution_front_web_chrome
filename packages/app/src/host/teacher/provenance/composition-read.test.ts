// NF-NAS-6B: the teacher's read of work.origin-composition-second.get keeps the counts and the basis of API 1.252.0
// (NF-NAS-6-SRV) and refuses numbers that contradict each other. Invented work and figures only.
import { describe, expect, it, vi } from "vitest";

import { compositionOfAnswer, percentOf, teacherCompositionReader, type CountedPart } from "./composition-read";
import { ORIGIN_KINDS } from "./origin";

const ORIGIN = "https://ductura.example.invalid";
const DOCUMENT = "izmisljeni-rad-6b";

/** 1 240 of 6 900 characters pasted (18 %), the rest typed; every other kind has nothing. */
function counted(over: Partial<Record<string, Partial<CountedPart>>> = {}): CountedPart[] {
  const base: Record<string, CountedPart> = {
    typed: { kind: "typed", percent: 82, characters: 5660, changes: 30 },
    pasted_unknown: { kind: "pasted_unknown", percent: 18, characters: 1240, changes: 3 },
  };
  return ORIGIN_KINDS.map((kind) => ({ ...(base[kind] ?? { kind, percent: 0, characters: 0, changes: 0 }), ...over[kind] }));
}
const BASIS = { characters: 6900, changes: 33 };

function reader(response: Response | Error) {
  const transport = vi.fn<typeof fetch>();
  if (response instanceof Error) transport.mockRejectedValue(response);
  else transport.mockResolvedValue(response);
  return { transport, read: () => teacherCompositionReader({ baseUrl: ORIGIN, fetchImpl: transport })(DOCUMENT) };
}

describe("NF-NAS-6B composition with counts", () => {
  it("keeps the characters of every kind and the server's basis", () => {
    const read = compositionOfAnswer({ parts: counted(), basis: BASIS });
    expect(read.kind).toBe("ready");
    if (read.kind !== "ready") return;
    expect(read.composition.basis).toEqual(BASIS);
    expect(read.composition.totalCodePoints).toBe(6900);
    expect(read.composition.shares.map((s) => [s.kind, s.codePoints, s.percent])).toEqual([
      ["typed", 5660, 82], ["assistant_inserted", 0, 0], ["assistant_match", 0, 0],
      ["imported_file", 0, 0], ["pasted_known", 0, 0], ["pasted_unknown", 1240, 18], ["unknown_input", 0, 0],
    ]);
  });

  it("reads an answer without counts as before: percents only, no basis", () => {
    const read = compositionOfAnswer({ parts: ORIGIN_KINDS.map((kind) => ({ kind, percent: kind === "typed" ? 100 : 0 })) });
    expect(read.kind).toBe("ready");
    if (read.kind === "ready") expect(read.composition.basis).toBeUndefined();
  });

  it("is empty while the basis is 0", () => {
    const zero = ORIGIN_KINDS.map((kind) => ({ kind, percent: 0, characters: 0, changes: 0 }));
    expect(compositionOfAnswer({ parts: zero, basis: { characters: 0, changes: 0 } })).toEqual({ kind: "empty" });
  });

  it("refuses numbers that contradict each other, so no percent stands beside counts that do not give it", () => {
    for (const parts of [
      counted({ pasted_unknown: { percent: 25 } }),
      counted({ pasted_unknown: { characters: 7000 } }),
      counted({ pasted_unknown: { changes: 0 } }),
      counted({ pasted_unknown: { characters: 0, percent: 0 } }),
      counted({ typed: { characters: undefined } }),
      counted({ typed: { changes: undefined } }),
      [...counted(), { kind: "typed", percent: 0, characters: 0, changes: 0 }],
      counted({ typed: { kind: "keystrokes" } }),
    ]) expect(compositionOfAnswer({ parts, basis: BASIS })).toEqual({ kind: "unavailable" });
    expect(compositionOfAnswer({ parts: counted() })).toEqual({ kind: "unavailable" });
    expect(compositionOfAnswer({ parts: counted({ pasted_unknown: { changes: 40 } }), basis: BASIS })).toEqual({ kind: "unavailable" });
  });

  it("accepts the server's rounding to one decimal", () => {
    expect(percentOf(1240, 6900)).toBe(18);
    expect(percentOf(1270, 6900)).toBe(18.4);
    expect(percentOf(5, 0)).toBe(0);
    const parts = counted({ typed: { percent: 81.6, characters: 5630 }, pasted_unknown: { percent: 18.4, characters: 1270 } });
    expect(compositionOfAnswer({ parts, basis: BASIS }).kind).toBe("ready");
  });
});

describe("NF-NAS-6B composition: read", () => {
  it("asks work.origin-composition-second.get for the work and keeps the basis", async () => {
    const { transport, read } = reader(Response.json({ parts: counted(), basis: BASIS }));
    const answer = await read();
    expect(answer.kind === "ready" ? answer.composition.basis : null).toEqual(BASIS);
    const [url, init] = transport.mock.calls[0] ?? [];
    expect(String(url)).toBe(`${ORIGIN}/api/v1/works/${DOCUMENT}/origin-composition/v2`);
    expect(init?.method).toBe("GET");
  });

  it("maps 401, 404 (someone else's work), 503, a network failure and an answer outside the contract", async () => {
    const json = (status: number, code: string) => Response.json({ code }, { status });
    expect(await reader(json(401, "unauthorized")).read()).toEqual({ kind: "signedOut" });
    expect(await reader(json(404, "not_found")).read()).toEqual({ kind: "notFound" });
    expect(await reader(json(503, "unavailable")).read()).toEqual({ kind: "unavailable" });
    expect(await reader(new Error("offline")).read()).toEqual({ kind: "unavailable" });
    expect(await reader(Response.json({ parts: counted(), basis: BASIS, total: 1 })).read()).toEqual({ kind: "unavailable" });
    expect(await reader(Response.json({ parts: counted({ typed: { characters: -1 } }), basis: BASIS })).read()).toEqual({ kind: "unavailable" });
  });

  it("sends nothing for an empty document id", async () => {
    const { transport } = reader(Response.json({ parts: counted(), basis: BASIS }));
    expect(await teacherCompositionReader({ baseUrl: ORIGIN, fetchImpl: transport })("")).toEqual({ kind: "notFound" });
    expect(transport).not.toHaveBeenCalled();
  });
});
