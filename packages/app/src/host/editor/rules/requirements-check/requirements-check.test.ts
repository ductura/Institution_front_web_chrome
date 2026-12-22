import { getSchema } from "@tiptap/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import type { RulesRead } from "../../format-check/format-rules-port";
import { RequirementsCheck } from "./RequirementsCheck";
import { coreRulesOf, groupsOf, snapshotReport } from "./model";
import { requirementsHr as t } from "./messages.hr";

const schema = getSchema(createEditorExtensionsV2());
const text = (s: string) => ({ type: "text", text: s });
const doc = schema.nodeFromJSON({ type: "doc", attrs: { sources: [] }, content: [
  { type: "heading", attrs: { level: 1 }, content: [text("Uvod")] },
  { type: "heading", attrs: { level: 3 }, content: [text("Preskočeno")] },
  { type: "paragraph", content: [text("Kratak tekst.")] },
] });
const ready: RulesRead = { kind: "ready", faculty: null, rules: { wordMin: 50, wordMax: null, minSources: 0, requiredSections: ["Uvod", "Zaključak"], citationStyle: "fpzg", font: null, size: null, spacing: null } };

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
});

describe("RequirementsCheck", () => {
  it("shows nothing outside the editor", () => {
    expect(renderToStaticMarkup(createElement(RequirementsCheck, { format: ready }))).toBe("");
  });
});
