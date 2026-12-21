import { afterEach, describe, expect, it, vi } from "vitest";
import { readPublishSession } from "./publish-recovery";

const BODY = {
  displayName: "Iva", roles: ["teacher"], institution: { slug: "izm", displayName: "Izmisljena ustanova" },
  journalScope: "a".repeat(64), sessionTag: "b".repeat(64),
};

function answer(body: unknown) {
  vi.stubGlobal("location", { origin: "https://ductura.example.invalid" });
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => Response.json(body)));
}

afterEach(() => vi.unstubAllGlobals());

describe("readPublishSession", () => {
  // SRV #1865: the server always sends both flags, also as false; publishing must not stop on them.
  it.each([
    ["the old server", BODY],
    ["the new server", { ...BODY, operator: false, appAdmin: false }],
  ])("reads the teacher's session from %s", async (_name, body) => {
    answer(body);
    expect(await readPublishSession()).toEqual({ scope: BODY.journalScope, mark: { tag: BODY.sessionTag, at: expect.any(Number) } });
  });

  it.each([
    ["an operator without a role", { ...BODY, roles: [], operator: true, appAdmin: false }],
    ["a student", { ...BODY, roles: ["student"], operator: false, appAdmin: false }],
    ["an undeclared field", { ...BODY, superuser: true }],
  ])("gives no session for %s", async (_name, body) => {
    answer(body);
    expect(await readPublishSession()).toBeNull();
  });
});
