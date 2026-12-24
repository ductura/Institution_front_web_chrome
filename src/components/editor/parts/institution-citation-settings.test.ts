import { expect, it, vi } from "vitest";

import { readInstitutionCitationSettings } from "./institution-citation-settings";

const baseUrl = "https://demo.invalid";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json" },
});

it("reads institution settings through the contract and prefers explicit values", async () => {
  const fetchImpl = vi.fn<typeof fetch>(async () => json({
    level: "institution",
    course: null,
    values: [{ key: "citation.style", value: "apa", bound: null, updatedAt: "2026-11-20T10:00:00.000Z" }],
    inherited: [
      { key: "citation.style", value: "fpzg", source: "default", bound: null },
      { key: "lekta.profile", value: "demo-profile", source: "default", bound: null },
    ],
  }));
  expect(await readInstitutionCitationSettings({ baseUrl, fetchImpl })).toEqual({
    kind: "settings", styleId: "apa", profileId: "demo-profile", formattingStyle: null,
  });
  expect(String(fetchImpl.mock.calls[0]?.[0])).toBe(`${baseUrl}/api/v1/settings/values?level=institution`);
  expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("GET");
});

const answer = (inherited: unknown[]) => ({ level: "institution", course: null, values: [], inherited });

it("keeps the default style the server names as inherited", async () => {
  const fetchImpl = vi.fn<typeof fetch>(async () => json(answer([
    { key: "citation.style", value: "fpzg", source: "default", bound: null },
  ])));
  expect(await readInstitutionCitationSettings({ baseUrl, fetchImpl })).toMatchObject({
    kind: "settings", styleId: "fpzg", profileId: null, formattingStyle: { faculty: "fpzg", style: "author-date" },
  });
});

it.each<[string, () => Promise<Response>]>([
  ["the route is not there", async () => json({ code: "not_found" }, 404)],
  ["the server fails", async () => json({ code: "internal" }, 500)],
  ["the network fails", async () => { throw new TypeError("offline"); }],
  ["the answer is for another level", async () => json({ ...answer([]), level: "personal" })],
  ["the answer names no style", async () => json(answer([]))],
])("says the settings are unavailable, and names no style, when %s", async (_name, respond) => {
  expect(await readInstitutionCitationSettings({ baseUrl, fetchImpl: vi.fn<typeof fetch>(respond) }))
    .toEqual({ kind: "unavailable" });
});
