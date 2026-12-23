import { describe, expect, it, vi } from "vitest";
import { createApi } from "./api";

// ARH-C1: the decision on a milestone names the version the teacher was shown. The published package does not know the
// field, so these go through the real client: a fake one would hide a request refused before it was sent.
const params = { documentId: "doc-a", milestoneId: "00000000-0000-4000-8000-000000000103" };
const conflict = { error: "conflict", code: "conflict", messageKey: "errors.conflict", status: 409, requestId: "00000000-0000-4000-8000-000000000001" };

function client() {
  const fetchImpl = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(conflict), { status: 409, headers: { "content-type": "application/json" } }));
  return { fetchImpl, call: createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl }) };
}
const sent = (fetchImpl: ReturnType<typeof client>["fetchImpl"]) => JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body)) as unknown;

describe("a milestone decision bound to the version shown", () => {
  it.each([0, 12])("sends an approval with version %d and reports the 409", async (expectedSubmittedRevisionId) => {
    const { fetchImpl, call } = client();
    const body = { message: "Dobro.", expectedSubmittedRevisionId };
    expect(await call("work.milestones.approve.post", { params, query: undefined, body })).toMatchObject({ ok: false, status: 409 });
    expect(sent(fetchImpl)).toEqual(body);
  });

  it("sends a request for revision with the version and reports the 409", async () => {
    const { fetchImpl, call } = client();
    const body = { comment: "Dopuni uvod.", expectedSubmittedRevisionId: 12 };
    expect(await call("work.milestones.request-revision.post", { params, query: undefined, body })).toMatchObject({ ok: false, status: 409 });
    expect(sent(fetchImpl)).toEqual(body);
  });

  it.each([-1, 1.5, "12", null])("refuses the version %j before sending", async (value) => {
    const { fetchImpl, call } = client();
    const expectedSubmittedRevisionId = value as number;
    expect(await call("work.milestones.approve.post", { params, query: undefined, body: { expectedSubmittedRevisionId } }))
      .toEqual({ ok: false, status: 0, code: "client_rejected" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
