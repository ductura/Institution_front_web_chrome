import { describe, expect, it } from "vitest";

import { readSubmittedRound, roundIsConsistent } from "./submitted-round";

const block = (change: "unchanged" | "removed" | "added") => ({ kind: "paragraph", text: "Izmišljeni odlomak.", change });
const answering = (status: number, body: unknown = {}) => ((input: string) => {
  void input;
  return Promise.resolve(status === 200 ? { ok: true, status, body } : { ok: false, status, code: "x" });
}) as never;

describe("roundIsConsistent", () => {
  it("accepts an ordered range whose flag agrees with its blocks", () => {
    expect(roundIsConsistent({ fromRevision: 1, toRevision: 3, changed: true, blocks: [block("added")] })).toBe(true);
    expect(roundIsConsistent({ fromRevision: 1, toRevision: 3, changed: false, blocks: [block("unchanged")] })).toBe(true);
    expect(roundIsConsistent({ fromRevision: null, toRevision: 2, changed: false, blocks: [] })).toBe(true);
    expect(roundIsConsistent({ fromRevision: null, toRevision: null, changed: false, blocks: [] })).toBe(true);
  });
  it("refuses a contradiction", () => {
    expect(roundIsConsistent({ fromRevision: 3, toRevision: 3, changed: false, blocks: [] })).toBe(false);
    expect(roundIsConsistent({ fromRevision: 1, toRevision: 3, changed: true, blocks: [block("unchanged")] })).toBe(false);
    expect(roundIsConsistent({ fromRevision: null, toRevision: 2, changed: true, blocks: [block("added")] })).toBe(false);
    expect(roundIsConsistent({ fromRevision: 1, toRevision: 0, changed: false, blocks: [] })).toBe(false);
  });
});

describe("readSubmittedRound", () => {
  const body = { fromRevision: 1, toRevision: 2, changed: true, blocks: [block("added")] };
  it("is ready for a consistent body", async () => {
    expect(await readSubmittedRound("d", answering(200, body))).toEqual({ kind: "ready", snapshot: body });
  });
  it("names each refusal", async () => {
    expect(await readSubmittedRound("d", answering(401))).toEqual({ kind: "signedOut" });
    expect(await readSubmittedRound("d", answering(403))).toEqual({ kind: "forbidden" });
    expect(await readSubmittedRound("d", answering(404))).toEqual({ kind: "notFound" });
    expect(await readSubmittedRound("d", answering(503))).toEqual({ kind: "unavailable" });
  });
  it("is unavailable for a contradicting body or a throw", async () => {
    expect(await readSubmittedRound("d", answering(200, { ...body, changed: false }))).toEqual({ kind: "unavailable" });
    expect(await readSubmittedRound("d", (() => Promise.reject(new Error("off"))) as never)).toEqual({ kind: "unavailable" });
  });
});
