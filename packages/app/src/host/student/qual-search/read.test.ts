import { describe, expect, it, vi } from "vitest";

import { searchMaterialsByCode } from "./read";

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const ok = (body: unknown): Answer => ({ ok: true, status: 200, body });
const fail = (status: number, code: string): Answer => ({ ok: false, status, code });
const CODES = ok({ codes: [{ id: "c1", name: "Motivacija", description: "", order: 0 }] });
const mat = (id: string) => ({ id, title: `T${id}`, kind: "note", createdOn: "2026-04-01", charCount: 10, segmentCount: 1, locked: false });
const seg = (id: string, codeId: string) => ({ id, codeId, paragraph: 0, start: 0, end: 4, quote: "Prvi", memo: null, createdOn: "2026-04-01" });

/** A fake client answering by operation, and by material id for the passages. */
function client(opts: { codes?: Answer; materials?: Answer; segments?: Record<string, Answer> }) {
  return vi.fn(async (op: string, req: { params?: { id: string } }) => {
    if (op === "student.qual-codes.get") return opts.codes ?? CODES;
    if (op === "student.qual-materials.get") return opts.materials ?? ok({ materials: [] });
    if (op === "student.qual-segments.get") return opts.segments?.[req.params?.id ?? ""] ?? ok({ segments: [] });
    throw new Error(op);
  }) as never;
}

describe("searchMaterialsByCode", () => {
  it("returns the materials that hold passages of the code", async () => {
    const r = await searchMaterialsByCode(client({
      materials: ok({ materials: [mat("m1"), mat("m2"), mat("m3")] }),
      segments: { m1: ok({ segments: [seg("s1", "c1")] }), m2: ok({ segments: [seg("s2", "c9")] }), m3: ok({ segments: [seg("s3", "c1")] }) },
    }), "c1");
    expect(r).toMatchObject({ kind: "ok", unreadable: 0 });
    expect(r.kind === "ok" && r.hits.map((h) => h.materialId)).toEqual(["m1", "m3"]);
  });
  it("says an unknown code is unknown, not an empty result", async () => {
    expect(await searchMaterialsByCode(client({}), "tuđi")).toEqual({ kind: "unknownCode" });
  });
  it("keeps signed out and unavailable apart from an empty result", async () => {
    expect(await searchMaterialsByCode(client({ codes: fail(401, "unauthorized") }), "c1")).toEqual({ kind: "signedOut" });
    expect(await searchMaterialsByCode(client({ codes: fail(503, "unavailable") }), "c1")).toEqual({ kind: "unavailable" });
    expect(await searchMaterialsByCode(client({ materials: fail(503, "unavailable") }), "c1")).toEqual({ kind: "unavailable" });
    expect(await searchMaterialsByCode(client({ materials: ok({ materials: [mat("m1")] }), segments: { m1: fail(401, "session_expired") } }), "c1")).toEqual({ kind: "signedOut" });
  });
  it("counts an unreadable material instead of dropping it silently; all unreadable is unavailable", async () => {
    const some = await searchMaterialsByCode(client({
      materials: ok({ materials: [mat("m1"), mat("m2")] }),
      segments: { m1: ok({ segments: [seg("s1", "c1")] }), m2: fail(503, "unavailable") },
    }), "c1");
    expect(some).toMatchObject({ kind: "ok", unreadable: 1 });
    const all = await searchMaterialsByCode(client({ materials: ok({ materials: [mat("m1")] }), segments: { m1: fail(503, "unavailable") } }), "c1");
    expect(all).toEqual({ kind: "unavailable" });
  });
  it("treats a material deleted meanwhile (404) as one without passages", async () => {
    const r = await searchMaterialsByCode(client({ materials: ok({ materials: [mat("m1")] }), segments: { m1: fail(404, "not_found") } }), "c1");
    expect(r).toEqual({ kind: "ok", hits: [], unreadable: 0 });
  });
  it("reads every material when there are more than the concurrency", async () => {
    const materials = Array.from({ length: 12 }, (_, i) => mat(`m${i}`));
    const call = client({ materials: ok({ materials }) });
    await searchMaterialsByCode(call, "c1");
    expect((call as unknown as { mock: { calls: string[][] } }).mock.calls.filter((c) => c[0] === "student.qual-segments.get")).toHaveLength(12);
  });
});
