// @vitest-environment jsdom
// WEB-LEKTA-JEZGRA: the panel "Provjera prema pravilima fakulteta" in the "Zahtjevi rada" dialog. Invented works only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { DOCUMENT_SCHEMA_VERSION, textNode, type CanonicalDocument, type NodeId } from "../../../../../editor-core/src/document/document/schema.ts";
import { canonicalToTiptap } from "../../../../../editor-core/src/editor/interop.ts";
import type { RulesRead } from "../format-check/format-rules-port";
import { linesOf, summaryOf } from "../lekta-core/lines";
import { lektaCoreText as t } from "../lekta-core/messages.hr";
import { checkAgainstRules } from "../lekta-core/report";
import { RulesHost } from "../rules/RulesHost";
import { coreRulesOf, readCoreCheck, RequirementsCheckView } from "./RequirementsCheck";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as NodeId;
const doc: CanonicalDocument = {
  schemaVersion: DOCUMENT_SCHEMA_VERSION,
  nodes: [
    { type: "heading", id: id(1), level: 1, children: [textNode("Uvod")] },
    { type: "paragraph", id: id(2), children: [textNode("Izmišljeni tekst uvoda.")] },
    { type: "heading", id: id(3), level: 3, children: [textNode("Detalj")] },
  ],
};
const tiptapJson = () => canonicalToTiptap(doc);
const RULES: RulesRead = { kind: "ready", faculty: null, rules: { wordMin: 100, wordMax: null, minSources: 0, requiredSections: ["Uvod", "Zaključak"], citationStyle: "fpzg", font: null, size: null, spacing: null } };

describe("readCoreCheck", () => {
  it("analyses the document the editor holds and says what differs", () => {
    const read = readCoreCheck({ toJSON: tiptapJson }, coreRulesOf(RULES));
    if (read.kind !== "ready") throw new Error("ready expected");
    const lines = linesOf(read.report);
    expect(lines.find((l) => l.id === "sections")).toMatchObject({ state: t.deviation, detail: "Nedostaje: Zaključak." });
    expect(lines.find((l) => l.id === "scope")?.detail).toBe("3 riječi, najmanje 100.");
    expect(summaryOf(read.report)).toBe(`Odstupanja: ${read.report.deviations}.`);
  });

  it("keeps checking the structure while the rules are loading, and never reads a failure as all fine", () => {
    expect(coreRulesOf(null)).toBeNull();
    expect(coreRulesOf({ kind: "unavailable" })).toBeNull();
    const read = readCoreCheck({ toJSON: tiptapJson }, null);
    expect(read.kind).toBe("ready");
    expect(readCoreCheck(null, null)).toEqual({ kind: "unavailable" });
    expect(readCoreCheck({ toJSON: () => { throw new Error("x"); } }, null)).toEqual({ kind: "unavailable" });
    expect(readCoreCheck({ toJSON: () => ({ type: "nothing" }) }, null)).toEqual({ kind: "unavailable" });
  });

  it("says a work with no text has nothing to check", () => {
    const blank = { ...doc, nodes: [{ type: "paragraph" as const, id: id(9), children: [textNode(" ")] }] };
    expect(readCoreCheck({ toJSON: () => canonicalToTiptap(blank) }, null)).toEqual({ kind: "empty" });
  });
});

describe("RequirementsCheckView", () => {
  it("draws every state in words, and always the advisory line", () => {
    const report = checkAgainstRules(doc, null);
    const ready = renderToStaticMarkup(h(RequirementsCheckView, { read: { kind: "ready", report } }));
    expect(ready).toContain(t.title);
    expect(ready).toContain("Numeriranje naslova");
    expect(ready).toContain(t.advisory);
    expect(renderToStaticMarkup(h(RequirementsCheckView, { read: { kind: "empty" } }))).toContain(t.empty);
    expect(renderToStaticMarkup(h(RequirementsCheckView, { read: { kind: "unavailable" } }))).toContain(t.unavailable);
  });
});

describe("in the Zahtjevi rada dialog", () => {
  let root: Root | null = null;
  afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

  it("draws nothing under a page without an editor, and the dialog still opens", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => { root!.render(h(RulesHost, { role: "student" })); });
    act(() => { requestDialog("rules"); });
    expect(document.body.querySelector("[data-rules]")).not.toBeNull();
    expect(document.body.querySelector("[data-lekta-core]")).toBeNull();
  });
});
