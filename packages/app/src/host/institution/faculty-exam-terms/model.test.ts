import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FacultyExamTermForm } from "./FacultyExamTermForm";
import { isDay, readAdminTerms, saveTerm, validateDraft, withdrawTerm, type TermDraft, type TermsCall } from "./model";
import { stubCall } from "../../shared/api-call-stub";

// Invented data only.
const draft = (over: Partial<TermDraft> = {}): TermDraft => ({
  name: "Zimski ispitni predrok", startsOn: "2027-01-18", endsOn: "2027-01-22", kind: "preterm", sourceUrl: "https://izmisljeni-fakultet.example.invalid/ispiti", scopeNote: "", ...over,
});

describe("WEB-ROK-V2: the entry of an exam period", () => {
  it("takes a complete draft and sends end, kind and period granularity", () => {
    expect(validateDraft(draft())).toEqual({ ok: true, body: { name: "Zimski ispitni predrok", startsOn: "2027-01-18", endsOn: "2027-01-22", kind: "preterm", sourceUrl: "https://izmisljeni-fakultet.example.invalid/ispiti", granularity: "period" } });
    expect(validateDraft(draft({ scopeNote: " Zimski semestar " }))).toMatchObject({ ok: true, body: { scopeNote: "Zimski semestar" } });
  });
  it.each([
    [{ endsOn: "2027-01-17" }, "order"], [{ startsOn: "2027-02-29" }, "startsOn"], [{ endsOn: "1999-12-31" }, "endsOn"], [{ endsOn: "" }, "endsOn"],
    [{ kind: "" }, "kind"], [{ name: "  " }, "name"], [{ sourceUrl: "http://nije-https.example.invalid" }, "sourceUrl"], [{ scopeNote: "x".repeat(501) }, "scopeNote"],
  ] as const)("refuses %j", (over, problem) => {
    const out = validateDraft(draft(over));
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.problems).toContain(problem);
  });
  it("knows leap days and a one-day period", () => {
    expect(isDay("2000-02-29")).toBe(true);
    expect(isDay("2027-02-29")).toBe(false);
    expect(validateDraft(draft({ startsOn: "2027-04-17", endsOn: "2027-04-17" })).ok).toBe(true);
  });
});

describe("WEB-ROK-V2: the calls", () => {
  const answer = (status: number, ok = status < 400, body: unknown = {}): TermsCall => stubCall<TermsCall>(async () => (ok ? { ok: true, status, body } : { ok: false, status, code: "x" }));
  it("a period is saved only on 201; 409 and 422 are named refusals, an error is not a save", async () => {
    const body = (validateDraft(draft()) as unknown as { body: never }).body;
    expect(await saveTerm(answer(201), body)).toMatchObject({ kind: "done" });
    expect(await saveTerm(answer(409), body)).toMatchObject({ kind: "refused", status: 409 });
    expect(await saveTerm(answer(422), body)).toMatchObject({ kind: "refused", status: 422 });
    expect(await saveTerm(answer(503), body)).toEqual({ kind: "unconfirmed" });
    expect(await saveTerm(async () => { throw new Error("x"); }, body)).toEqual({ kind: "unconfirmed" });
  });
  it("the list tells denied, signed out and unavailable apart and never turns an error into an empty list", async () => {
    expect(await readAdminTerms(answer(403))).toEqual({ kind: "denied" });
    expect(await readAdminTerms(answer(401))).toEqual({ kind: "signedOut" });
    expect(await readAdminTerms(answer(503))).toEqual({ kind: "unavailable" });
    expect(await readAdminTerms(answer(200, true, { nope: 1 }))).toEqual({ kind: "unavailable" });
    expect(await readAdminTerms(answer(200, true, { terms: [] }))).toEqual({ kind: "ok", value: [] });
  });
  it("a withdrawal counts only on 204", async () => {
    expect(await withdrawTerm(answer(204), "00000000-0000-4000-8000-000000000001")).toMatchObject({ kind: "done" });
    expect(await withdrawTerm(answer(200), "00000000-0000-4000-8000-000000000001")).toEqual({ kind: "unconfirmed" });
    expect(await withdrawTerm(answer(404), "00000000-0000-4000-8000-000000000001")).toMatchObject({ kind: "refused", status: 404 });
    expect(await withdrawTerm(answer(503), "00000000-0000-4000-8000-000000000001")).toEqual({ kind: "unconfirmed" });
  });
  it("the form renders its fields with the end and the kind", () => {
    const html = renderToStaticMarkup(createElement(FacultyExamTermForm, { call: () => answer(200, true, { terms: [] }) }));
    expect(html).toContain("Završetak (uključen)");
    expect(html).toContain("Vrsta");
    expect(html).toContain("Nije rok predaje rada.");
  });
});
