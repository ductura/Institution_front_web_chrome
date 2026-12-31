import { describe, expect, it } from "vitest";

import { DATA_SOURCES } from "./katalog";

// TEH-254: the catalogue's data. Every source says its licence, attribution, data date and limit, and where that was read.
describe("catalogue of Croatian public data sources", () => {
  it("holds the four sources of the card", () => {
    expect(DATA_SOURCES.map((s) => s.id)).toEqual(["dgu", "dhmz", "dzs", "hrvatske-vode"]);
  });
  it.each(DATA_SOURCES)("$name is complete and links to official https pages", (source) => {
    for (const text of [source.name, source.data, source.licence, source.attribution, source.dating, source.limits]) expect(text.trim()).not.toBe("");
    expect(source.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(source.links.length).toBeGreaterThan(0);
    for (const link of source.links) {
      const url = new URL(link.href);
      expect(url.protocol).toBe("https:");
      expect(url.hostname).toMatch(/\.hr$/);
    }
  });
  it("says so where no licence or attribution text was found", () => {
    const water = DATA_SOURCES.find((s) => s.id === "hrvatske-vode")!;
    expect(water.licence).toContain("nije pronađena");
    expect(water.attribution).toContain("nije pronađen");
  });
});
