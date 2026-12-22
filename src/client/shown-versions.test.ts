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
