import { describe, expect, it } from "vitest";

import { createApi } from "./api";
import { REVIEW_ROUTE, REVIEWED_REVISION_BODY, withReviewedRevision } from "./reviewed-revision";

const BASE = "https://ustanova.example.test";
const params = { documentId: "00000000-0000-4000-8000-000000000001" };
const answer = { reviewedRevision: 5, reviewedAt: "2026-11-21T10:00:00.000Z" };

function client(sent: (string | undefined)[], response: () => Response = () => Response.json(answer)) {
  return createApi({ baseUrl: BASE, fetchImpl: async (_input, init) => { sent.push(init?.body as string | undefined); return response(); } });
}

describe("the reviewed revision in work.review.post", () => {
  it("sends the revision, and still sends a review without one with no body", async () => {
    const sent: (string | undefined)[] = [];
    expect(await client(sent)(REVIEW_ROUTE, { params, query: undefined, body: { reviewedRevision: 5 } })).toMatchObject({ ok: true, body: answer });
    expect(await client(sent)(REVIEW_ROUTE, { params, query: undefined, body: undefined })).toMatchObject({ ok: true, body: answer });
    expect(sent).toEqual(['{"reviewedRevision":5}', undefined]);
  });

  it("refuses a body that is not exactly a revision before sending it", async () => {
    const sent: (string | undefined)[] = [];
    for (const body of [{ reviewedRevision: 0 }, { reviewedRevision: 1.5 }, { reviewedRevision: "5" }, { reviewedRevision: 5, note: "x" }]) {
      expect(await client(sent)(REVIEW_ROUTE, { params, query: undefined, body: body as never })).toEqual({ ok: false, status: 0, code: "client_rejected" });
    }
    expect(sent).toEqual([]);
  });

  it("keeps the status of a server that does not take the field and sends nothing again", async () => {
    const sent: (string | undefined)[] = [];
    const refused = client(sent, () => Response.json({ error: "invalid_body" }, { status: 400 }));
    expect(await refused(REVIEW_ROUTE, { params, query: undefined, body: { reviewedRevision: 5 } })).toMatchObject({ ok: false, status: 400 });
    expect(sent).toHaveLength(1);
  });

  it("gives way to a body the extract describes itself", () => {
    const own = new Map([[REVIEW_ROUTE, { body: { type: "object" } }]]);
    expect(withReviewedRevision(own)).toBe(own);
    expect(withReviewedRevision(new Map([[REVIEW_ROUTE, {}]])).get(REVIEW_ROUTE)).toEqual({ body: REVIEWED_REVISION_BODY });
  });
});
