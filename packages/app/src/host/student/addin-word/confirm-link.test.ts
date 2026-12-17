// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { confirmationApi } from "./confirm-link";
import { endLink, readLink } from "./read";

const assignment = "6f1d2c3a-4b5e-4f60-8a7b-9c0d1e2f3a4b";
const linkId = "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c01";
const link = { linkId, state: "paired", source: "addin_word", createdAt: "2026-12-08T20:00:00.000Z",
  codeExpiresAt: "2026-12-08T20:10:00.000Z", pairedAt: "2026-12-08T20:01:05.000Z", revokedAt: null };
function setup(enabled: boolean) {
  const controller = new AbortController();
  const transport = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "DELETE") return Response.json({ link: { ...link, state: "revoked", revokedAt: "2026-12-08T20:11:00.000Z" } });
    return Response.json({ link, records: [], recordCount: 0 }, { headers: enabled ? { "Ductura-Link-Guard": "1" } : {} });
  });
  return { controller, transport, call: confirmationApi(linkId, controller.signal, transport) };
}

it("sends the confirmed ID only on the matching disconnect and never reuses confirmation", async () => {
  const { call, transport } = setup(true);
  expect((await readLink(call, assignment)).kind).toBe("ok");
  expect((await endLink(call, assignment)).kind).toBe("ok");
  expect(new Headers(transport.mock.calls[0]?.[1]?.headers).has("Ductura-Expected-Link-Id")).toBe(false);
  expect(new Headers(transport.mock.calls[1]?.[1]?.headers).get("Ductura-Expected-Link-Id")).toBe(linkId);
  expect((await endLink(call, assignment)).kind).toBe("failed");
  expect(transport).toHaveBeenCalledTimes(2);
});

it.each(["legacy", "cancelled", "other assignment"])("sends no disconnect for %s", async reason => {
  const { call, controller, transport } = setup(reason !== "legacy");
  await readLink(call, assignment);
  if (reason === "cancelled") controller.abort();
  expect((await endLink(call, reason === "other assignment" ? linkId : assignment)).kind).toBe("failed");
  expect(transport).toHaveBeenCalledTimes(1);
});
