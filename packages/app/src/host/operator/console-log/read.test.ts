import { describe, expect, it } from "vitest";

import { entry } from "./fixtures";
import { readConsoleLog } from "./read";

const baseUrl = "https://ductura.example.invalid";
const period = { from: new Date("2026-12-01T00:00:00.000Z"), to: new Date("2026-12-08T00:00:00.000Z") };

describe("dnevnik radnji konzole: čitanje", () => {
  it("čita ops.action-log.get s razdobljem, a stranicu iza kursora s after", async () => {
    const urls: string[] = [];
    const fetchImpl = async (url: URL | RequestInfo, init?: RequestInit) => { urls.push(`${init?.method} ${new URL(String(url)).pathname}${new URL(String(url)).search}`); return Response.json({ entries: [entry(1)], next: null }); };
    await expect(readConsoleLog({ baseUrl, fetchImpl, period })).resolves.toEqual({ kind: "ready", data: { entries: [entry(1)], next: null } });
    await readConsoleLog({ baseUrl, fetchImpl, period, after: 77 });
    expect(urls[0]).toBe("GET /api/v1/ops/action-log?from=2026-12-01T00%3A00%3A00.000Z&to=2026-12-08T00%3A00%3A00.000Z");
    expect(urls[1]).toContain("after=77");
  });

  it.each([401, 403])("odgovor %s je 'nema ovlasti'", async (status) => {
    await expect(readConsoleLog({ baseUrl, period, fetchImpl: async () => Response.json({ error: "forbidden" }, { status }) })).resolves.toEqual({ kind: "denied" });
  });

  it("422, 503, mreža i zapis izvan ugovora su 'nedostupno', ne prazan popis", async () => {
    for (const fetchImpl of [
      async () => Response.json({ error: "invalid_input" }, { status: 422 }),
      async () => Response.json({ error: "unavailable" }, { status: 503 }),
      async () => { throw new Error("offline"); },
      async () => Response.json({ entries: [{ ...entry(1), studentName: "x" }], next: null }),
      async () => Response.json({}),
    ]) await expect(readConsoleLog({ baseUrl, period, fetchImpl: fetchImpl as typeof fetch })).resolves.toEqual({ kind: "unavailable" });
  });
});
