import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import vectors from "./migration-contract-vectors.generated.json";
import { readUnconfirmedReceipt } from "./unconfirmed-receipt";

const body = receiptBody();

/** The signed answer among the server's own vectors. */
function receiptBody(): { receipt: { payload: { assignmentId: string; revision: number; requestedAt: string } } } {
  const found: unknown[] = [];
  const walk = (value: unknown): void => {
    if (typeof value !== "object" || value === null) return;
    const receipt = (value as { receipt?: { payload?: { receiptSchema?: string } } }).receipt;
    if (receipt?.payload?.receiptSchema === "ductus-submission-receipt-v4") found.push(value);
    Object.values(value).forEach(walk);
  };
  walk(vectors);
  return structuredClone(found[0]) as never;
}

const answering = (status: number, answer: unknown) => createApi({
  baseUrl: "https://ductura.invalid",
  fetchImpl: () => Promise.resolve(new Response(JSON.stringify(answer), { status, headers: { "content-type": "application/json" } })),
});

describe("the receipt of a submission with an unconfirmed record (R-203)", () => {
  const { assignmentId, revision } = body.receipt.payload;

  it("reads the server's own example", async () => {
    await expect(readUnconfirmedReceipt(assignmentId, revision, answering(200, body))).resolves.toEqual(body.receipt.payload);
  });

  it.each([
    ["none of this kind", 200, { receipt: null }],
    ["an answer outside the contract", 200, { receipt: { ...body.receipt, extra: 1 } }],
    ["a day that does not exist", 200, { receipt: { ...body.receipt, payload: { ...body.receipt.payload, requestedAt: "2026-13-41T20:15:00.000000Z" } } }],
    ["no session", 401, { error: { code: "unauthorized" } }],
    ["no service", 503, { error: { code: "unavailable" } }],
  ])("claims nothing on %s", async (_name, status, answer) => {
    await expect(readUnconfirmedReceipt(assignmentId, revision, answering(status, answer))).resolves.toBeNull();
  });

  it("requires the same attempt even for a receipt of the same assignment and revision", async () => {
    const id = "0493dfa8-630e-4501-a22c-ae73c24c3211";
    const header = "Ductura-Submission-Attempt";
    const seen: (string | null)[] = [];
    try {
      vi.stubGlobal("location", { origin: "https://ductura.invalid" });
      for (const echo of [undefined, "0493dfa8-630e-4501-a22c-ae73c24c3212", id]) {
        vi.stubGlobal("fetch", async (_input: unknown, init?: RequestInit) => {
          seen.push(new Headers(init?.headers).get(header));
          return Response.json(body, { headers: echo ? { [header]: echo } : {} });
        });
        expect(await readUnconfirmedReceipt(assignmentId, revision, undefined, id)).toEqual(echo === id ? body.receipt.payload : null);
      }
      expect(seen).toEqual([id, id, id]);
      expect(await readUnconfirmedReceipt(assignmentId, revision, answering(200, body), id)).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("is not the receipt of another assignment or revision", async () => {
    await expect(readUnconfirmedReceipt("00000000-0000-4000-8000-000000000000", revision, answering(200, body))).resolves.toBeNull();
    await expect(readUnconfirmedReceipt(assignmentId, revision + 1, answering(200, body))).resolves.toBeNull();
  });

  it("claims nothing when the request fails", async () => {
    const call = createApi({ baseUrl: "https://ductura.invalid", fetchImpl: () => Promise.reject(new TypeError("offline")) });
    await expect(readUnconfirmedReceipt(assignmentId, revision, call)).resolves.toBeNull();
  });
});
