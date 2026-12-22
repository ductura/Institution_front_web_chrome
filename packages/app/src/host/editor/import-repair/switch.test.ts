import { describe, expect, it } from "vitest";

import { readRepairSwitch } from "./switch";

const answering = (body: unknown, status = 200, seen: string[] = []) => ({
  baseUrl: "http://localhost",
  fetchImpl: (async (input: RequestInfo | URL) => {
    seen.push(new URL(String(input instanceof Request ? input.url : input)).pathname);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch,
});

describe("readRepairSwitch (lekta.editor-repair.get)", () => {
  it("reads the faculty's switch", async () => {
    const seen: string[] = [];
    expect(await readRepairSwitch(answering({ enabled: true, changedAt: null }, 200, seen))).toBe("on");
    expect(seen).toEqual(["/api/v1/lekta/editor-repair"]);
    expect(await readRepairSwitch(answering({ enabled: false, changedAt: null }))).toBe("off");
  });
  it("never reads a refusal, a wrong shape or a failure as on", async () => {
    expect(await readRepairSwitch(answering({ error: "unauthorized" }, 401))).toBe("signedOut");
    expect(await readRepairSwitch(answering({ error: "forbidden" }, 403))).toBe("off");
    expect(await readRepairSwitch(answering({ error: "unavailable" }, 503))).toBe("unavailable");
    expect(await readRepairSwitch(answering({ enabled: "true", changedAt: null }))).toBe("unavailable");
    expect(await readRepairSwitch(answering({}))).toBe("unavailable");
    const offline = { baseUrl: "http://localhost", fetchImpl: (async () => { throw new Error("offline"); }) as unknown as typeof fetch };
    expect(await readRepairSwitch(offline)).toBe("unavailable");
  });
});
