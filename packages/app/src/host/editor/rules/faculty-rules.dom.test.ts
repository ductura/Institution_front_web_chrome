// @vitest-environment jsdom
// WEB-LEKTA-PRAVILA: the "Zahtjevi rada" dialog shows the faculty's real rules from the extended format-rules
// route; an unverified rule is marked as a recommendation, and a null package stays "još nije dostupno".
// Invented profile and rules only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import type { RulesRead } from "../format-check/format-rules-port";
import { facultyViewOf, valueText } from "./faculty-rules-model";
import { rulesHr as t } from "./messages.hr";
import { RulesHost } from "./RulesHost";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const BASE = { wordMin: null, wordMax: 3000, minSources: 3, requiredSections: ["Uvod"], citationStyle: "fpzg" as const, font: "Times New Roman", size: 12, spacing: 1.5 };
const FACULTY = {
  profileId: "izmisljeni-fakultet", packageVersion: "1.2.0", citationStyle: "apa",
  rules: [
    { ruleId: "margins", label: "Margine", category: "layout", value: "2,5 cm", status: "verified" as const },
    { ruleId: "title-page", label: "Naslovnica", category: "layout", value: { required: true }, status: "unverified" as const },
  ],
};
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
  it("words a rule value without [object Object]", () => {
    expect(valueText({ required: true })).toBe('{"required":true}');
    expect(valueText(12)).toBe("12");
    expect(valueText(null)).toBe("");
  });
});

describe("RulesHost with the faculty rules", () => {
  // jsdom has no modal dialog: the stand-in only marks it open.
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const open = async (read: RulesRead | "pending") => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const readFormat = () => (read === "pending" ? new Promise<RulesRead>(() => undefined) : Promise.resolve(read));
    const readReal = async () => null;
    await act(async () => { root?.render(h(RulesHost, { role: "student", assignmentId: "a-1", readFormat, readReal })); });
    await act(async () => { requestDialog("rules"); });
    return document.body;
  };

  it("shows font, size, spacing, citation style and the rule list, with unverified rules as recommendations", async () => {
    const body = await open(ready(FACULTY));
    const section = body.querySelector("[data-faculty-rules='ready']")!;
    expect(section.textContent).toContain("Font: Times New Roman");
    expect(section.textContent).toContain("Veličina slova: 12 pt");
    expect(section.textContent).toContain("Prored: 1.5");
    expect(section.textContent).toContain("Stil citiranja: apa");
    const confirmed = section.querySelector("[data-rule-status='verified']")!;
    expect(confirmed.textContent).toContain(t.facultyRules.tag.verified);
    const recommended = section.querySelector("[data-recommended]")!;
    expect(recommended.textContent).toContain(t.facultyRules.tag.unverified);
    expect(recommended.textContent).toContain("Naslovnica");
    expect(recommended.textContent).toContain(t.facultyRules.recommendedNote);
    expect(section.textContent).not.toContain("čeka Poslužitelja");
  });
  it("says the rules are not available yet when the server gives no package", async () => {
    const body = await open(ready(null));
    const note = body.querySelector("[data-faculty-rules='unavailable']")!;
    expect(note.textContent).toContain(t.facultyRules.unavailable);
    expect(body.querySelector("[data-recommended]")).toBeNull();
  });
  it("says loading, not 'nothing', while the read is pending", async () => {
    const body = await open("pending");
    expect(body.querySelector("[data-faculty-rules='loading']")?.textContent).toBe(t.facultyRules.loading);
  });
});
