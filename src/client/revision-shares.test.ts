import { expect, it, vi } from "vitest";
import { createApi } from "./api";
import { readRevisionShares, revokeRevisionShare, shareRevision } from "./revision-shares";

const documentId = "ogledni-rad";
const teacherId = "f5dd3cd0-0799-478f-932c-c2da338553c7";
const shareId = "ffdc185a-6fd5-4f34-814f-a16e9812ac81";
const share = { shareId, teacherId, revision: 3 };
const teachers = [{ teacherId, name: "Ogledni nastavnik" }];

it("lists eligible recipients, shares only the selected revision, and revokes its exact grant", async () => {
  const fetchImpl = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ teachers, shares: [] }))
    .mockResolvedValueOnce(Response.json(share, { status: 201 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const api = createApi({ baseUrl: "https://ductura.test", fetchImpl });
  expect(await readRevisionShares(api, documentId)).toEqual({ kind: "ready", teachers, shares: [] });
  expect(await shareRevision(api, documentId, { revision: 3, teacherId })).toEqual({ kind: "shared", share });
  expect(await revokeRevisionShare(api, documentId, shareId)).toEqual({ kind: "revoked" });
  expect(fetchImpl.mock.calls.map(([url, request]) => [String(url), request?.method])).toEqual([
    [`https://ductura.test/api/v1/student/works/${documentId}/revision-shares`, "GET"],
    [`https://ductura.test/api/v1/student/works/${documentId}/revision-shares`, "POST"],
    [`https://ductura.test/api/v1/student/works/${documentId}/revision-shares/${shareId}`, "DELETE"],
  ]);
  expect(JSON.parse(String(fetchImpl.mock.calls[1]![1]?.body))).toEqual({ revision: 3, teacherId });
});

it("does not confirm a share when the answer names a different revision", async () => {
  const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ ...share, revision: 4 }, { status: 201 }));
  const api = createApi({ baseUrl: "https://ductura.test", fetchImpl });
  expect(await shareRevision(api, documentId, { revision: 3, teacherId })).toEqual({ kind: "unavailable" });
});
