import { describe, expect, it, vi } from "vitest";

import type { RevisionCall } from "../submission/revision/contract";
import { readReturns } from "./contract";

const A = "a0000000-0000-4000-8000-000000000001";
const B = "b0000000-0000-4000-8000-000000000001";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const note = (n: number, target = A) => ({ id: id(n), targetId: target, documentId: "rad-1", comment: `komentar ${n}`, revisionDueAt: null, createdAt: `2027-01-${String(10 + n).padStart(2, "0")}T10:00:00.000Z`, readAt: null, archivedAt: null, snoozedUntil: null });
const page = (notifications: unknown[], nextBefore: string | null) => ({ ok: true as const, status: 200, body: { notifications, nextBefore } });

describe("every return of one assignment", () => {
  it("reads all pages, keeps only this assignment's returns and passes the last id as before", async () => {
    const call = vi.fn().mockResolvedValueOnce(page([note(2), note(9, B)], id(9))).mockResolvedValueOnce(page([note(1)], null));
    const r = await readReturns(call as unknown as RevisionCall, A.toUpperCase());
    expect(r).toEqual({ kind: "ready", returns: [
      { id: id(2), documentId: "rad-1", comment: "komentar 2", dueAt: null, at: "2027-01-12T10:00:00.000Z" },
      { id: id(1), documentId: "rad-1", comment: "komentar 1", dueAt: null, at: "2027-01-11T10:00:00.000Z" },
    ] });
    expect(call.mock.calls[1]?.[1]).toEqual({ params: undefined, query: { before: id(9) }, body: undefined });
  });

  it("is signed out on 401 and unavailable on any other refusal, a wrong shape or a repeated id", async () => {
    expect(await readReturns((async () => ({ ok: false, status: 401, code: "unauthorized" })) as RevisionCall, A)).toEqual({ kind: "signedOut" });
    expect(await readReturns((async () => ({ ok: false, status: 503, code: "unavailable" })) as RevisionCall, A)).toEqual({ kind: "unavailable" });
    expect(await readReturns((async () => page([{ id: "x" }], null)) as RevisionCall, A)).toEqual({ kind: "unavailable" });
    expect(await readReturns((async () => page([note(1), note(1)], null)) as RevisionCall, A)).toEqual({ kind: "unavailable" });
    expect(await readReturns((async () => { throw new Error("mreža"); }) as RevisionCall, A)).toEqual({ kind: "unavailable" });
  });

  it("does not show a list that never ends as a shorter one", async () => {
    const call = vi.fn(async () => page([note(1)], id(99)));
    expect(await readReturns(call as unknown as RevisionCall, A)).toEqual({ kind: "unavailable" });
    expect(call).toHaveBeenCalledTimes(20);
  });
});
