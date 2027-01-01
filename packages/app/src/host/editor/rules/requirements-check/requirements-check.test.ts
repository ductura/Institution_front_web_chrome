import { getSchema } from "@tiptap/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import type { RulesRead } from "../../format-check/format-rules-port";
import { RequirementsCheck } from "./RequirementsCheck";
import { compareDeviations, deviationSnapshot, coreRulesOf, rowRulesOf, groupsOf, lineOf, snapshotReport } from "./model";
import { requirementsHr as t } from "./messages.hr";

const schema = getSchema(createEditorExtensionsV2());
const text = (s: string) => ({ type: "text", text: s });
const doc = schema.nodeFromJSON({ type: "doc", attrs: { sources: [] }, content: [
  { type: "heading", attrs: { level: 1 }, content: [text("Uvod")] },
  { type: "heading", attrs: { level: 3 }, content: [text("Preskočeno")] },
  { type: "paragraph", content: [text("Kratak tekst.")] },
] });
const ready: RulesRead = { kind: "ready", faculty: null, rules: { wordMin: 50, wordMax: null, minSources: 0, requiredSections: ["Uvod", "Zaključak"], citationStyle: "fpzg", font: null, size: null, spacing: null } };

describe("rowRulesOf", () => {
  it("gives the panel row no rules without a faculty package, since its window has no list then", () => {
    expect(rowRulesOf(ready)).toBeNull();
    const faculty = { profileId: "test-profile", packageVersion: "1", citationStyle: null, rules: [] } as NonNullable<Extract<RulesRead, { kind: "ready" }>["faculty"]>;
    expect(rowRulesOf({ ...ready, faculty })).toEqual(coreRulesOf(ready));
  });
});

describe("coreRulesOf", () => {
  it("takes the faculty's range and parts, and is null until the rules are here", () => {
    expect(coreRulesOf(ready)).toEqual({ wordMin: 50, wordMax: null, requiredSections: ["Uvod", "Zaključak"] });
    for (const read of [null, { kind: "unavailable" }, { kind: "notFound" }, { kind: "signIn" }] as const) expect(coreRulesOf(read)).toBeNull();
  });
});

describe("the lines of the check", () => {
  const groups = groupsOf(snapshotReport(doc, coreRulesOf(ready)!));
  const lines = groups.flatMap((g) => g.lines.map((l) => `${g.area}: ${l.state}: ${l.text}`));
  it("names each deviation in Croatian, grouped by area", () => {
    expect(groups.map((g) => g.title)).toEqual(expect.arrayContaining([t.area.headings, t.area.sections, t.area.scope]));
    expect(lines).toContain("sections: deviation: Nedostaje: Zaključak.");
    expect(lines.some((l) => l.startsWith("headings: deviation: Naslov „Preskočeno” preskače razinu"))).toBe(true);
    expect(lines.some((l) => l.startsWith("scope: deviation: Tekst ima 2 riječi, a traži se najmanje 50"))).toBe(true);
  });
  it("leaves no finding without a sentence", () => {
    expect(lines.every((l) => !/: [a-z]+-[a-z-]+$/.test(l))).toBe(true);
  });
  it("says in Croatian what the introduction announces and the conclusion adds", () => {
    const say = (id: string, values: Record<string, string | number>) => lineOf({ area: "announcements", id, status: "info", values }, 0).text;
    expect(t.area.announcements).toBe("Najave u uvodu");
    expect(say("announced-count", { claimed: 5, found: 4 })).toBe("Uvod navodi broj poglavlja: 5. U radu ih je prepoznato, s uvodom: 4. Provjerite najavu ili naslove.");
    expect(say("announced-missing", { number: 6, found: 4 })).toMatch(/^Uvod najavljuje 6\. poglavlje\./);
    expect(say("announced-topic", { topic: "rasprava", number: 3, actual: 4 })).toBe("Uvod najavljuje raspravu u 3. poglavlju, a u radu je to 4. poglavlje.");
    expect(say("conclusion-new-source", { source: "(Horvat, 2020)" })).toBe("Izvor (Horvat, 2020) prvi se put navodi u zaključku. Provjerite pripada li ranije u rad.");
  });
  it("shows an announced chapter the work does not have", () => {
    const p = (s: string) => ({ type: "paragraph", content: [text(s)] });
    const h = (s: string) => ({ type: "heading", attrs: { level: 1 }, content: [text(s)] });
    const work = schema.nodeFromJSON({ type: "doc", attrs: { sources: [] }, content: [
      h("Uvod"), p("Rad je podijeljen na sedam poglavlja. U šestom poglavlju iznosi se rasprava."), h("Metodologija"), p("Tekst."), h("Zaključak"), p("Tekst."),
    ] });
    expect(groupsOf(snapshotReport(work, coreRulesOf(ready)!)).find((g) => g.area === "announcements")?.lines.length).toBeGreaterThan(0);
  });
});

describe("RequirementsCheck", () => {
  it("shows nothing outside the editor", () => {
    expect(renderToStaticMarkup(createElement(RequirementsCheck, { format: ready }))).toBe("");
  });
});

describe("progress since the previous check", () => {
  const snapshot = (ids: string[], blocks: number[]) => {
    const value = schema.nodeFromJSON({ type: "doc", content: ids.map(nodeId => ({
      type: "heading", attrs: { level: 2, nodeId }, content: [text("Privatan naslov")],
    })) });
    return deviationSnapshot(value, {
      deviations: blocks.length,
      findings: blocks.map(block => ({
        area: "headings", id: "skipped-level", status: "deviation", values: { text: "Privatan naslov" }, block,
      })),
    });
  };

  it("tracks repeated rules by block after insertions, without keeping the text", () => {
    const before = snapshot(["a", "b"], [0, 1]);
    const after = snapshot(["c", "d", "b"], [2, 0]);
    expect(JSON.stringify([...before])).not.toContain("Privatan naslov");
    expect(compareDeviations(before, after)).toEqual({ resolved: 1, remaining: 1, added: 1 });
  });

  it("distinguishes a newly missing section from the previous one and skips ambiguous groups", () => {
    const check = (...titles: string[]) => {
      const work = schema.nodeFromJSON({ type: "doc", attrs: { sources: [] }, content: [
        ...titles.map(title => ({ type: "heading", attrs: { level: 1 }, content: [text(title)] })),
        { type: "paragraph", content: [text("Primjer teksta.")] },
      ] });
      return deviationSnapshot(work, snapshotReport(work, { ...coreRulesOf(ready)!, wordMin: null }));
    };
    const missingIntro = check("Zaključak");
    const missingConclusion = check("Uvod");
    expect(compareDeviations(missingIntro, missingConclusion)).toEqual({ resolved: 1, remaining: 0, added: 1 });
    expect(compareDeviations(missingIntro, missingIntro)).toEqual({ resolved: 0, remaining: 1, added: 0 });
    expect(compareDeviations(check(), missingConclusion)).toBeNull();
  });

  it("does not guess when matching blocks lack unique ids", () => {
    const before = snapshot(["a", "a"], [0]);
    expect(compareDeviations(before, snapshot(["a"], [0]))).toBeNull();
    expect(compareDeviations(snapshot([""], [0]), snapshot([""], [0]))).toBeNull();
    expect(compareDeviations(before, new Map())).toEqual({ resolved: 1, remaining: 0, added: 0 });
  });
});
