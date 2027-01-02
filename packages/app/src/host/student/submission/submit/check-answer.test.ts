import { describe, expect, it, vi } from "vitest";

import type { UnconfirmedReceipt } from "../../../../../../../src/client/unconfirmed-receipt";
import { checkAnswer } from "./check-answer";
import { nextOf } from "./model";

const A = "11111111-1111-4111-8111-111111111111";
const WAITING = { kind: "ceka", revision: 3, requestedAt: "2026-11-20T09:00:00.000000Z" } as const;

describe("the check of a submission's state (R-203)", () => {
  it("leads to the receipt of a submission whose record could not be confirmed", async () => {
    const read = vi.fn(async () => ({}) as UnconfirmedReceipt);
    expect(nextOf(await checkAnswer(A, WAITING, read))).toEqual({ go: "receipt" });
    expect(read).toHaveBeenCalledWith(A, 3);
  });

  it("keeps the waiting line while there is none, or when it cannot be read", async () => {
    for (const read of [async () => null, () => Promise.reject(new Error("offline"))]) {
      expect(nextOf(await checkAnswer(A, WAITING, read))).toMatchObject({ go: null, offer: "check", retry: false });
    }
  });

  it("asks nothing about any other state", async () => {
    const read = vi.fn(async () => null);
    for (const state of [{ kind: "none" }, { kind: "session-expired" }, { kind: "nepoznato" }] as const) await checkAnswer(A, state, read);
    expect(read).not.toHaveBeenCalled();
  });
});
