// @vitest-environment jsdom
// WEB-LEKTA-PRAVILA: the "Zahtjevi rada" dialog shows the faculty's real rules from the extended format-rules
// route; an unverified rule is marked as a recommendation, and a null package stays "još nije dostupno".
// Invented profile and rules only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import type { RulesRead } from "../format-check/format-rules-port";
import { facultyViewOf, formatLinesOf } from "./faculty-rules-model";
import { rulesHr as t } from "./messages.hr";
import { preloadLazyParts } from "../../lazy-part";
import { RulesHost } from "./RulesHost";
import { valueText } from "./rule-values";
import type { WorkRulesRead } from "./work-rules/port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeAll(preloadLazyParts);

const BASE = { wordMin: null, wordMax: 3000, minSources: 3, requiredSections: ["Uvod"], citationStyle: "fpzg" as const, font: "Times New Roman", size: 12, spacing: 1.5 };
const FACULTY = {
  profileId: "izmisljeni-fakultet", packageVersion: "1.2.0", citationStyle: "apa",
  rules: [
    { ruleId: "margins", label: "Margine", category: "layout", value: "2,5 cm", status: "verified" as const },
    { ruleId: "title-page", label: "Naslovnica", category: "layout", value: { required: true }, status: "unverified" as const },
  ],
};
const WORK: WorkRulesRead = { kind: "ready", rules: { mode: "unit", mayChoose: true, submitted: null, inForce: { profileId: "fsb-diplomski", source: "faculty", reason: null, confirmed: true, offered: [] } } };
const ready = (faculty: RulesRead extends infer R ? (R extends { faculty: infer F } ? F : never) : never): RulesRead => ({ kind: "ready", rules: BASE, faculty });

describe("facultyViewOf", () => {
  it("splits confirmed rules from recommendations and takes the package's citation style", () => {
    const view = facultyViewOf(ready(FACULTY));
    expect(view).toMatchObject({ kind: "ready", citationStyle: "apa", font: "Times New Roman", size: 12, spacing: 1.5 });
    if (view?.kind !== "ready") throw new Error("ready expected");
    expect(view.verified.map((r) => r.ruleId)).toEqual(["margins"]);
    expect(view.recommended.map((r) => r.ruleId)).toEqual(["title-page"]);
  });
  it("is loading for null and unavailable for no package, a 404 and a failure, never an empty rule list", () => {
    expect(facultyViewOf(null)).toBeNull();
    expect(facultyViewOf(ready(null))).toEqual({ kind: "unavailable" });
    for (const kind of ["notFound", "signIn", "unavailable"] as const) expect(facultyViewOf({ kind })).toEqual({ kind: "unavailable" });
  });
  it("puts a rule in its row once and keeps the assignment's own format as something to check", () => {
    const view = facultyViewOf(ready(FACULTY));
    if (view?.kind !== "ready") throw new Error("ready expected");
    const { lines, verified, recommended } = formatLinesOf(view);
    expect(lines.map((l) => [l.check, l.value, l.status])).toEqual([
      ["font", "Times New Roman", "unverified"], ["font-size", "12 pt", "unverified"], ["line-spacing", "1,5", "unverified"],
      ["margins", "2,5 cm", "verified"], ["justify", null, "none"], ["paper-size", null, "none"],
      ["citation-style", "autor-godina (APA)", "unverified"],
    ]);
    expect(verified).toEqual([]);
    expect(recommended.map((r) => r.ruleId)).toEqual(["title-page"]);
  });
  it("lets a confirmed rule win over a recommendation for the same row and keeps the other one listed", () => {
    const rule = (ruleId: string, value: unknown, status: "verified" | "unverified") => ({ ruleId, label: ruleId, category: "layout", value, status });
    const view = facultyViewOf(ready({ ...FACULTY, rules: [rule("margins", "3 cm", "unverified"), rule("margins", "2,5 cm", "verified")] }));
    if (view?.kind !== "ready") throw new Error("ready expected");
    const { lines, recommended } = formatLinesOf(view);
    expect(lines.find((l) => l.check === "margins")).toMatchObject({ value: "2,5 cm", status: "verified" });
    expect(recommended.map((r) => r.value)).toEqual(["3 cm"]);
  });
  it("words a rule value without [object Object] and without raw JSON", () => {
    expect(valueText({ required: true })).toBe("Obavezno");
    expect(valueText({ unknownShape: [1] })).toBe("Pogledajte dokument fakulteta");
    expect(valueText(12)).toBe("12");
    expect(valueText(null)).toBe("");
  });
});

describe("RulesHost with the faculty rules", () => {
  // jsdom has no modal dialog: the stand-in only marks it open.
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  let root: Root | undefined;
// IDE-B6: the window's parts load when it opens; here they are loaded first, so that they render at once.
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const open = async (read: RulesRead | "pending") => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const readFormat = () => (read === "pending" ? new Promise<RulesRead>(() => undefined) : Promise.resolve(read));
    const readReal = async () => null;
    await act(async () => { root?.render(h(RulesHost, { assignmentId: "a-1", readFormat, readReal, readWork: async () => WORK, readTools: async () => ({ ok: false, reason: "unavailable" }) as const })); });
    await act(async () => { requestDialog("rules"); });
    // The head of the window comes in its own chunk.
    await vi.waitFor(async () => { await act(async () => undefined); expect(document.querySelector(read === "pending" ? "[data-rules=loading]" : "[data-rules=ready]")).not.toBeNull(); });
    return document.body;
  };

  it("shows font, size, spacing, citation style and the rule list, with unverified rules as recommendations", async () => {
    const body = await open(ready(FACULTY));
    const section = body.querySelector("[data-faculty-rules='ready']")!;
    const line = (check: string) => section.querySelector(`[data-rule-line='${check}']`)!;
    for (const [check, label, value] of [["font", "Font", "Times New Roman"], ["font-size", "Veličina slova", "12 pt"], ["line-spacing", "Prored", "1,5"], ["citation-style", "Stil citiranja", "autor-godina (APA)"]] as const) {
      expect(line(check).textContent).toBe(`${label}${t.lines.checkIt}${value}`);
    }
    expect(line("paper-size").querySelector("b")?.textContent).toBe(t.lines.notSet);
    const confirmed = section.querySelector("[data-rule-status='verified']")!;
    expect(confirmed.textContent).toBe(`Margine${t.lines.confirmed}2,5 cm`);
    const recommended = section.querySelector("[data-recommended]")!;
    expect(recommended.textContent).toContain(t.facultyRules.tag.unverified);
    expect(recommended.textContent).toContain("Naslovnica");
    expect(recommended.textContent).toContain(t.facultyRules.recommendedNote);
    expect(section.textContent).not.toContain("čeka Poslužitelja");
  });
  it("says the rules are not available when the server gives no package for the rules that hold", async () => {
    const body = await open(ready(null));
    expect(body.querySelector("[data-rules-unavailable]")!.textContent).toContain(t.facultyRules.unavailable);
    expect(body.querySelector("[data-recommended]")).toBeNull();
  });
  it("says loading, not 'nothing', while the read is pending", async () => {
    const body = await open("pending");
    expect(body.querySelector("[data-rules='loading']")?.textContent).toBe(t.facultyRules.loading);
  });
});
