import { describe, expect, it, vi } from "vitest";

import { readActionLog } from "./read";

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const NOW = new Date("2026-12-11T10:00:00.000Z");
const entry = (seq: number, over: Record<string, unknown> = {}) => ({
  seq, at: `2026-12-10T10:0${seq}:00.000Z`, actorKind: "account", actorId: null, actorRole: "teacher", actorName: { givenName: "Ana", familyName: "Izmišljena" },
  systemJob: null, action: "work_read", subjectKind: "work", subjectId: null, requestId: null, sessionId: null, deviceLabel: null, ...over,
});
const api = (answer: Answer) => vi.fn(async () => answer) as never;

describe("readActionLog", () => {
  it("asks the contract operation for the last 30 days, with the cursor only after the first page", async () => {
    const call = vi.fn(async () => ({ ok: true, status: 200, body: { entries: [], next: null } }));
    await readActionLog(call as never, NOW, null);
    await readActionLog(call as never, NOW, 7);
    expect(call.mock.calls[0]).toEqual(["student.action-log.get", { params: undefined, query: { from: "2026-11-11T10:00:00.000Z", to: "2026-12-11T10:00:00.000Z" }, body: undefined }]);
    expect((call.mock.calls[1] as unknown as [string, { query: unknown }])[1].query).toEqual({ from: "2026-11-11T10:00:00.000Z", to: "2026-12-11T10:00:00.000Z", after: "7" });
  });
  it("gives rows newest first and the next cursor", async () => {
    const r = await readActionLog(api({ ok: true, status: 200, body: { entries: [entry(1), entry(2, { action: "grade_changed" })], next: 1 } }), NOW, null);
    expect(r).toMatchObject({ kind: "ok", next: 1, rows: [{ seq: 2, action: "Ocjena promijenjena", actor: "Ana Izmišljena (nastavnik)" }, { seq: 1, action: "Otvoren vaš rad" }] });
  });
  it("an empty page is ok with no rows, not an error", async () => {
    expect(await readActionLog(api({ ok: true, status: 200, body: { entries: [], next: null } }), NOW, null)).toMatchObject({ kind: "ok", rows: [], next: null });
  });
  it("keeps signed out and unavailable apart; neither is an empty log", async () => {
    expect(await readActionLog(api({ ok: false, status: 401, code: "unauthorized" }), NOW, null)).toEqual({ kind: "signedOut" });
    expect(await readActionLog(api({ ok: false, status: 503, code: "unavailable" }), NOW, null)).toEqual({ kind: "unavailable" });
    expect(await readActionLog(api({ ok: false, status: 422, code: "invalid_input" }), NOW, null)).toEqual({ kind: "unavailable" });
    expect(await readActionLog(vi.fn(async () => { throw new TypeError("network"); }) as never, NOW, null)).toEqual({ kind: "unavailable" });
  });
});
