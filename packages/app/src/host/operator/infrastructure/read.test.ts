import { afterEach, describe, expect, it, vi } from "vitest";

import { readInfrastructure } from "./read";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("infrastruktura: čitanje mjerenja", () => {
  it.each(["production", "test"])("izvan razvojne gradnje (%s) ne izmišlja brojke", async (mode) => {
    vi.stubEnv("NODE_ENV", mode);
    await expect(readInfrastructure("15m")).resolves.toEqual({ kind: "unavailable" });
  });

  it("u razvojnoj gradnji daje probna mjerenja za traženo razdoblje", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const result = await readInfrastructure("5m", Date.UTC(2026, 11, 11));
    expect(result).toMatchObject({ kind: "ready", data: { permission: "infrastructure", range: "5m" } });
  });

  it.each([["odbijeno", "denied"], ["nedostupno", "unavailable"]])("u razvojnoj gradnji ?infra=%s pokazuje stanje %s", async (value, kind) => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubGlobal("location", { search: `?infra=${value}` });
    await expect(readInfrastructure("15m")).resolves.toEqual({ kind });
  });
});
