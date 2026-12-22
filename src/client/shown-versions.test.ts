import { expect, it } from "vitest";
import { readShownVersions } from "./shown-versions";

const hash = "a".repeat(64);
const baseUrl = "https://ductura.example.invalid";
const version = (revision: number) => ({ kind: "checkpoint", revision, savedMinute: "2026-11-18T08:30:00.000Z" });
const body = { versions: [version(3), version(2)], nextBeforeRevision: null };
it.each(["unknown", "2", "03", "4", "3, 3", ""])("rejects ambiguous binding %s", async (binding) => {
  const page = await readShownVersions("d", hash, false, { baseUrl,
    fetchImpl: async () => Response.json(body, { headers: { "ductus-shown-revision": binding } }) });
  expect(page.confirmedRevision).toBeNull();
});
it("confirms only the current checkpoint when the same text is published again", async () => {
  const page = await readShownVersions("d", hash, false, { baseUrl, fetchImpl: async (_, init) => {
    expect(new Headers(init?.headers).get("ductus-shown-state")).toBe("live:" + hash);
    return Response.json(body, { headers: { "ductus-shown-revision": "3" } });
  } });
  expect(page.confirmedRevision).toBe(3);
});
it("does not mistake the current checkpoint for a submission", async () => {
  const page = await readShownVersions("d", hash, true, { baseUrl,
    fetchImpl: async () => Response.json(body, { headers: { "ductus-shown-revision": "3" } }) });
  expect(page.confirmedRevision).toBeNull();
});
it("keeps the previous revalidation path available on older servers", async () => {
  const page = await readShownVersions("d", hash, false, { baseUrl, fetchImpl: async () => Response.json(body) });
  expect(page.kind).toBe("ready");
  expect(page.confirmedRevision).toBeUndefined();
});

it.each(["", "0", "1, 1", "unknown", "2"])("rejects ambiguous comment capability %s", async (capability) => {
  const page = await readShownVersions("d", hash, false, { baseUrl,
    fetchImpl: async () => Response.json(body, { headers: { "ductus-shown-revision": "3", "ductus-comment-state": capability } }) });
  expect(page.confirmedRevision).toBeNull();
  expect(page.commentState).toBeUndefined();
});

it("never guesses a revision when a capable server drops the binding", async () => {
  const page = await readShownVersions("d", hash, false, { baseUrl,
    fetchImpl: async () => Response.json(body, { headers: { "ductus-comment-state": "1" } }) });
  expect(page.confirmedRevision).toBeNull();
  expect(page.commentState).toBeUndefined();
});

it.each([true, false])("binds a comment to the confirmed document, revision and visible bytes, submitted %s", async submitted => {
  const first = submitted ? { ...version(3), kind: "submission", afterDeadline: false } : version(3);
  const page = await readShownVersions("d", hash, submitted, { baseUrl,
    fetchImpl: async () => Response.json({ ...body, versions: [first] }, {
      headers: { "ductus-shown-revision": "3", "ductus-comment-state": "1" },
    }) });
  expect(page.commentState).toEqual({ documentId: "d", revision: 3, hash, submitted });
});
