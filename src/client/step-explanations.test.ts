import { describe, expect, it, vi } from "vitest";
import { createApi } from "./api";
import { createStepNotes, explainedSteps, stepInput, stepTrail } from "./step-explanations";

const reference = { segmentHash: "b".repeat(64), sequence: 17, step: 2 };
const key = `step-note/${reference.segmentHash}/17/2`;
const at = "2026-10-14T09:00:00.000Z";
const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa${String(n).padStart(2, "0")}`;
const row = (n: number, prev?: number, eventId = key) => ({
  id: id(n), eventId, context: "other" as const, text: "Tekst", at, supersedes: prev ? id(prev) : null,
});
const wire = ({ id: explanationId, at: createdAt, ...rest }: ReturnType<typeof row>) => ({ explanationId, createdAt, ...rest });
const port = (status: number, body: unknown) => {
  const fetchImpl = vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  return { notes: createStepNotes(createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl })), fetchImpl };
};
const first = stepInput([], reference, "Prva")!;

describe("explanations of a raw replay step", () => {
  it("uses the complete reference, never a neighbouring step, event or segment", () => {
    expect(first).toEqual({ eventId: key, context: "other", text: "Prva", supersedes: null });
    for (const delta of [{ sequence: 18 }, { step: 1 }, { segmentHash: "c".repeat(64) }]) {
      const other = { ...reference, ...delta };
      expect(stepTrail([row(1)], other)).toBeNull();
      expect(stepInput([row(1)], other, "Nova")?.supersedes).toBeNull();
    }
  });

  it("rejects partial, noncanonical and unsafe coordinates", () => {
    for (const delta of [{ segmentHash: "b".repeat(63) }, { segmentHash: "A".repeat(64) },
      { step: 0 }, { sequence: -1 }, { sequence: 1.5 }, { step: 2 ** 53 }, { step: NaN }]) {
      expect(stepInput([], { ...reference, ...delta }, "Nova")).toBeNull();
    }
  });

  it("normalizes typed text, checking both code points and the JSON byte limit", () => {
    expect(stepInput([], reference, " c\u030c\r\nA ")?.text).toBe("č\nA");
    expect(stepInput([], reference, "č".repeat(1000))).not.toBeNull();
    for (const text of [" ", "a".repeat(1001), "😀".repeat(1000), "a\tB", "a\u202eB", "a\ufeffB", "\ud800"]) {
      expect(stepInput([], reference, text)).toBeNull();
    }
  });

  it("keeps context without requiring prose and follows the entire chain when timestamps tie", async () => {
    const initial = { ...row(1), context: "dictated", text: null };
    const { notes } = port(200, { explanations: [
      wire(row(3, 2)), { ...wire(row(1)), context: initial.context, text: null }, wire(row(2, 1)),
      ...["paste-sign/block", "session-phase/0", "session-note/1", key + "/3", key + "x", key + "00000000000000000",
        key.replace("/17/", "/017/")].map((eventId, i) => wire(row(i + 4, undefined, eventId))),
    ] });
    const result = await notes.list("rad");
    if (result.kind !== "ok") throw new Error(result.kind);
    expect(result.rows).toHaveLength(3);
    expect(stepTrail(result.rows, reference)).toEqual({ head: row(3, 2), earlier: [row(2, 1), initial] });
    expect(stepInput(result.rows, reference, "Dopuna")).toEqual({ ...first, supersedes: id(3), text: "Dopuna" });
  });

  it("refuses partial, cyclic, ambiguous or cross-event trails instead of offering a fresh start", async () => {
    for (const rows of [[row(2, 1)], [row(1, 2), row(2, 1)], [row(1), row(2, 1), row(3, 1)],
      [row(1), row(1)], [row(1), row(2)], [row(1, undefined, key + "1"), row(2, 1)]]) {
      expect(stepTrail(rows, reference)).toBeNull();
      expect(stepInput(rows, reference, "Nova")).toBeNull();
      expect(await port(200, { explanations: rows.map(wire) }).notes.list("rad")).toEqual({ kind: "unavailable" });
    }
  });

  it("rejects a malformed explanation without presenting an empty list", async () => {
    for (const delta of [{ context: "unknown" }, { text: null }, { createdAt: "2026-02-31T12:00:00.000Z" }, { text: "a\u200eb" }]) {
      expect(await port(200, { explanations: [{ ...wire(row(1)), ...delta }] }).notes.list("rad")).toEqual({ kind: "unavailable" });
    }
  });

  it("posts only the new explanation and its exact predecessor on the live work", async () => {
    const { notes, fetchImpl } = port(201, { explanationId: id(2), createdAt: at });
    const next = stepInput([row(1)], reference, "Dopuna")!;
    expect(await notes.send("rad", next)).toEqual({ kind: "ok" });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toContain("/works/rad/event-explanations");
    expect(JSON.parse(String(init!.body))).toEqual({ eventId: key, context: "other", text: "Dopuna", supersedes: id(1) });
    for (const eventId of ["paste-sign/x", "session-note/0", key + "/3", key.replace("/17/", "/017/")]) {
      expect(await notes.send("rad", { ...next, eventId })).toEqual({ kind: "invalid" });
    }
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("keeps unavailable reads and lost writes distinct from empty and saved", async () => {
    const notes = createStepNotes(createApi({
      baseUrl: "https://ductura.example.invalid", fetchImpl: async () => { throw new TypeError("offline"); },
    }));
    expect(await notes.list("rad")).toEqual({ kind: "unavailable" });
    expect(await notes.send("rad", first)).toEqual({ kind: "unavailable" });
    expect(await port(200, { explanations: [] }).notes.list("rad")).toEqual({ kind: "ok", rows: [] });
  });

  it.each([[401, "unauthorized", "signedOut"], [403, "forbidden", "forbidden"], [404, "not_found", "forbidden"],
    [409, "conflict", "changed"], [422, "invalid_input", "invalid"], [503, "unavailable", "unavailable"]])
  ("reports %i and never retries a write", async (status, code, kind) => {
    const { notes, fetchImpl } = port(status, { error: code, code, messageKey: "errors.x", status, requestId: id(9) });
    expect(await notes.send("rad", first)).toEqual({ kind });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

it("keeps revision labels independent from prose on the same step, including corrections and withdrawal", async () => {
  const eventId = key.replace("step-note/", "revision-type/");
  const original = { ...row(2, undefined, eventId), text: "Sitna dorada" };
  const changed = { ...row(3, 2, eventId), text: "Promjena smisla cijelog rada" };
  const { notes } = port(200, { explanations: [row(1), original, changed].map(wire) });
  expect(await notes.list("rad")).toEqual({ kind: "ok", rows: [row(1)] });
  const result = await notes.list("rad", "withRevisionTypes");
  if (result.kind !== "ok") throw new Error(result.kind);
  expect(stepTrail(result.rows, reference, "revision-type")).toEqual({ head: changed, earlier: [original] });
  expect(stepInput(result.rows, reference, "Bez oznake", "revision-type")).toEqual({
    eventId, supersedes: changed.id, context: "other", text: "Bez oznake",
  });
  expect(stepInput(result.rows, reference, "Tekst")?.supersedes).toBe(id(1));
  expect(stepInput([], reference, "Bez oznake", "revision-type")).toBeNull();
  expect(stepInput([], reference, "Tekst", "revision-type")).toBeNull();
  expect(await notes.send("rad", { ...first, eventId })).toEqual({ kind: "invalid" });
  const crossed = port(200, { explanations: [wire(row(1)), wire({ ...changed, supersedes: id(1) })] });
  expect(await crossed.notes.list("rad", "withRevisionTypes")).toEqual({ kind: "unavailable" });
});


it("indexes confirmed explanations only at their exact step and excludes other fields or broken histories", () => {
  const present = explainedSteps([row(1), row(2, 1)]);
  expect(present(reference)).toBe(true);
  for (const patch of [{ segmentHash: "a".repeat(64) }, { sequence: 16 }, { step: 1 }]) {
    expect(present({ ...reference, ...patch })).toBe(false);
  }
  expect(explainedSteps([row(1, undefined, key.replace("step-note", "revision-type"))])(reference)).toBe(false);
  expect(explainedSteps([row(1), row(2, 1), row(3, 1)])(reference)).toBe(false);
  expect(explainedSteps([row(1), { ...row(2, 1), text: null }])(reference)).toBe(false);
  expect(explainedSteps([{ ...row(1), text: " " }])(reference)).toBe(false);
  expect(explainedSteps([{ ...row(1), text: null, context: "dictated" }])(reference)).toBe(true);
});
