import { describe, expect, it, vi } from "vitest";

import { usage } from "./fixtures";
import { readUsage } from "./read";

const baseUrl = "https://ductura.example.invalid";

describe("potrošnja po ustanovi: čitanje", () => {
  it("traži točnu ustanovu i mjesec i vraća odgovor", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(usage("2026-11")));
    await expect(readUsage("fakultet-a", "2026-11", { baseUrl, fetchImpl })).resolves.toEqual({ kind: "ready", data: usage("2026-11") });
    expect(fetchImpl).toHaveBeenCalledExactlyOnceWith(new URL("/api/v1/ops/institutions/fakultet-a/usage?month=2026-11", baseUrl), expect.objectContaining({ method: "GET" }));
  });

  it("odgovor za drugi mjesec ne prikazuje kao traženi", async () => {
    await expect(readUsage("fakultet-a", "2026-11", { baseUrl, fetchImpl: async () => Response.json(usage("2026-10")) })).resolves.toEqual({ kind: "unavailable" });
  });

  it.each([[401, "denied"], [403, "denied"], [404, "missing"], [503, "unavailable"]] as const)("status %s je %s", async (status, kind) => {
    await expect(readUsage("fakultet-a", "2026-11", { baseUrl, fetchImpl: async () => Response.json({}, { status }) })).resolves.toEqual({ kind });
  });

  it("odbija odgovor izvan ugovora i mrežnu grešku, bez zamjenskih brojeva", async () => {
    await expect(readUsage("fakultet-a", "2026-11", { baseUrl, fetchImpl: async () => Response.json({ ...usage("2026-11"), person: "x" }) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readUsage("fakultet-a", "2026-11", { baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unavailable" });
  });
});
