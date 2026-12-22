import { describe, expect, it } from "vitest";

import { readRelease, type ReleaseData } from "./read";
import { releaseView } from "./release";

const baseUrl = "https://ductura.example.invalid";
const full: ReleaseData = {
  apiVersion: "1.154.0",
  serverVersion: "1.154.0",
  minClientVersion: "0.1.0",
  release: { tag: "v1.154.0", commit: "3114d6703c71aabbccdd", builtAt: "2026-12-18T10:30:00.000Z" },
};
const nothing: ReleaseData = { ...full, release: { tag: null, commit: null, builtAt: null } };

describe("što je novo, model", () => {
  it("izdanje s oznakom, skraćenim zapisom i vremenom izrade", () => {
    const view = releaseView(full);
    expect(view.empty).toBe(false);
    expect(view.rows.find((r) => r.id === "tag")?.value).toBe("v1.154.0");
    expect(view.rows.find((r) => r.id === "commit")?.value).toBe("3114d67");
    expect(view.rows.find((r) => r.id === "builtAt")?.value).toContain("2026");
  });
  it("ne ponavlja inačice: njih pokazuje ploča stanja (DS c.7858841786)", () => {
    expect(releaseView(full).rows.map((r) => r.id)).toEqual(["tag", "commit", "builtAt"]);
  });
  it("poslužitelj ne javlja ništa: prazno stanje i riječ, ne prazna ćelija", () => {
    const view = releaseView(nothing);
    expect(view.empty).toBe(true);
    expect(view.rows.every((r) => r.value === "Poslužitelj to ne javlja")).toBe(true);
  });
  it("djelomični podaci nisu prazni", () => {
    expect(releaseView({ ...nothing, release: { tag: "v1", commit: null, builtAt: null } }).empty).toBe(false);
  });
});

describe("što je novo, čitanje", () => {
  const read = (response: () => Response) => readRelease({ baseUrl, fetchImpl: async () => response() });
  it("čita ispravan odgovor", async () => {
    expect(await read(() => Response.json(full))).toEqual({ kind: "ready", data: full });
  });
  it("401 i 403 su odbijeno; 500, neispravno tijelo i mrežna greška su nedostupno", async () => {
    expect(await read(() => Response.json({ code: "forbidden" }, { status: 403 }))).toEqual({ kind: "denied" });
    expect(await read(() => Response.json({ code: "unauthenticated" }, { status: 401 }))).toEqual({ kind: "denied" });
    expect(await read(() => Response.json({}, { status: 500 }))).toEqual({ kind: "unavailable" });
    expect(await read(() => Response.json({ release: "v1" }))).toEqual({ kind: "unavailable" });
    expect(await readRelease({ baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).toEqual({ kind: "unavailable" });
  });
});
