import { readFileSync, readdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PROFILES, UNITS, AREA_ORDER, profileById, profilesOf } from "./profiles";
import { RulesHost } from "./RulesHost";
import { setupOf } from "./rules-model";
import { rulesHr } from "./messages.hr";

const full = profileById("df-diplomski")!;

describe("profiles", () => {
  it("every profile names a known unit and every unit has a profile", () => {
    for (const p of PROFILES) expect(UNITS.some((u) => u.id === p.unitId), p.id).toBe(true);
    for (const u of UNITS) expect(profilesOf(u.id).length, u.id).toBeGreaterThan(0);
    expect(new Set(PROFILES.map((p) => p.id)).size).toBe(PROFILES.length);
  });
  it("has a unit in each of the seven areas", () => {
    for (const area of AREA_ORDER) expect(UNITS.some((u) => u.area === area), area).toBe(true);
  });
});

describe("setupOf", () => {
  it("takes style from the rule, else the study exception, else the area", () => {
    expect(setupOf(full)).toMatchObject({ area: "dru", style: "apa", source: "rule" });
    expect(setupOf(profileById("df-opci")!)).toMatchObject({ style: "apa", source: "area" });
    expect(setupOf(profileById("pr-diplomski")!).source).toBe("own");
  });
  it("adds tools by area, unit and study", () => {
    expect(setupOf(profileById("rf-informatika")!).tools).toEqual(expect.arrayContaining(["formula", "code"]));
    expect(setupOf(profileById("pf-kemija")!).tools).toContain("chem");
    expect(setupOf(profileById("df-opci")!).tools).toEqual([]);
  });
});

describe("RulesHost", () => {
  it("draws nothing until the view menu opens it (ED-60: no button under the shell)", () => {
    const html = renderToStaticMarkup(createElement(RulesHost, { assignmentId: "a-1" }));
    expect(html).not.toContain("Zahtjevi i fakultet");
    expect(html).not.toContain("Lekta");
    // The menu entry keeps the words of the old button.
    expect(rulesHr.open).toBe("Zahtjevi i fakultet");
  });
  it("keeps the interface text free of real people and of forbidden words", () => {
    const text = JSON.stringify(rulesHr).toLowerCase() + JSON.stringify(PROFILES).toLowerCase();
    for (const word of ["plagijat", "izvornost", "detektor", "varanje"]) expect(text, word).not.toContain(word);
  });
  it("leaves requests to the shared client", () => {
    const files = readdirSync(import.meta.dirname).filter((n) => /\.tsx?$/.test(n) && !/\.test\./.test(n));
    for (const file of files) {
      const code = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(code, file).not.toMatch(/\b(?:fetch|browserTransport|createApi|XMLHttpRequest|WebSocket|EventSource|sendBeacon|axios)\b|\/api\/v\d/);
    }
  });
});
