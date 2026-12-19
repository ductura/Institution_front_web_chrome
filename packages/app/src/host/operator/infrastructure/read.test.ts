import { afterEach, describe, expect, it, vi } from "vitest";

import { readInfrastructure } from "./read";
import { sampleMetrics } from "./sample";

const baseUrl = "https://ductura.example.invalid";
const demo = sampleMetrics("5m", Date.UTC(2026, 11, 11));

afterEach(() => { vi.unstubAllEnvs(); });

describe("infrastruktura: čitanje mjerenja", () => {
  it("čita odgovor poslužitelja za traženo razdoblje jednim pozivom kroz zajednički klijent", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(demo));
    await expect(readInfrastructure("5m", { baseUrl, fetchImpl })).resolves.toEqual({ kind: "ready", data: demo });
    expect(fetchImpl).toHaveBeenCalledExactlyOnceWith(
      new URL("/api/v1/infrastructure/metrics?range=5m", baseUrl), expect.objectContaining({ method: "GET" }),
    );
  });

  it.each(["production", "development", "test"])("u gradnji %s čita isto, bez probnih brojki", async (mode) => {
    vi.stubEnv("NODE_ENV", mode);
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(demo));
    await expect(readInfrastructure("5m", { baseUrl, fetchImpl })).resolves.toEqual({ kind: "ready", data: demo });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it.each([401, 403])("uz odgovor %s kaže da pristup nije dopušten", async (status) => {
    const fetchImpl = async () => Response.json(demo, { status });
    await expect(readInfrastructure("15m", { baseUrl, fetchImpl })).resolves.toEqual({ kind: "denied" });
  });

  it.each([400, 500, 503])("uz odgovor %s ne pretpostavlja brojke", async (status) => {
    const fetchImpl = async () => Response.json({ error: { code: "unavailable" } }, { status });
    await expect(readInfrastructure("1h", { baseUrl, fetchImpl })).resolves.toEqual({ kind: "unavailable" });
  });

  it.each([
    { ...demo, hostname: "demo" },
    { ...demo, host: { ...demo.host, address: "demo" } },
    { ...demo, connections: { ...demo.connections, queue: "sporo" } },
  ])("odbija odgovor izvan ugovora, pa ime računala ni adresa ne mogu doći do ploče", async (body) => {
    const fetchImpl = async () => Response.json(body);
    await expect(readInfrastructure("5m", { baseUrl, fetchImpl })).resolves.toEqual({ kind: "unavailable" });
  });

  it("ne prikazuje zamjenske brojke kad poziv ne uspije", async () => {
    const fetchImpl = async () => { throw new Error("offline"); };
    await expect(readInfrastructure("5m", { baseUrl, fetchImpl })).resolves.toEqual({ kind: "unavailable" });
  });
});
