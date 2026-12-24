import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { stubCall } from "../../shared/api-call-stub";
import { FacultyExamTermsView } from "./FacultyExamTerms";
import type { ExamTerm, ExamTerms } from "./faculty-exam-terms";
import { dayText, rangeText, readExamTerms, termLine, type ExamTermsCall } from "./faculty-exam-terms";

// Invented names and dates only (the periods are the spec's own examples, not a real faculty's data).
const SOURCE = "https://izmisljeni-fakultet.example.invalid/ispiti";
const term = (over: Record<string, unknown> = {}): ExamTerm => ({
  name: "Zimski ispitni predrok", startsOn: "2027-01-18", endsOn: "2027-01-22", kind: "preterm", state: "current",
  sourceUrl: SOURCE, scopeNote: "Vrijedi za zimski semestar.", writtenWindows: [], ...over,
} as ExamTerm);
const answering = (status: number, body: unknown): ExamTermsCall => stubCall(async () => ({ ok: true, status, body }));

describe("WEB-ROK-V2: ranges are written from the calendar day, in both languages", () => {
  it.each([
    ["2027-01-18", "2027-01-22", "18.–22. 1. 2027.", "18–22 Jan 2027"],
    ["2027-05-31", "2027-06-04", "31. 5.–4. 6. 2027.", "31 May – 4 Jun 2027"],
    ["2026-12-28", "2027-01-05", "28. 12. 2026.–5. 1. 2027.", "28 Dec 2026 – 5 Jan 2027"],
    ["2027-04-17", "2027-04-17", "17. 4. 2027.", "17 Apr 2027"],
    ["2027-02-01", "2027-02-26", "1.–26. 2. 2027.", "1–26 Feb 2027"],
  ])("%s to %s", (a, b, hr, en) => {
    expect(rangeText(a, b, "hr")).toBe(hr);
    expect(rangeText(a, b, "en")).toBe(en);
  });
  it("the day across the clock change of Zagreb does not move", () => {
    expect(dayText("2027-03-28", "hr")).toBe("28. 3. 2027.");
    expect(dayText("2027-10-31", "en")).toBe("31 Oct 2027");
  });
  it("a legacy period without an end says so and makes none up", () => {
    expect(termLine({ name: "Stari rok", startsOn: "2027-01-25", endsOn: null }, "hr")).toBe("Stari rok, od 25. 1. 2027.; završetak nije evidentiran");
    expect(termLine({ name: "Old period", startsOn: "2027-01-25", endsOn: null }, "en")).toBe("Old period, from 25 Jan 2027; end not recorded");
  });
});

describe("WEB-ROK-V2: the read", () => {
  it("a period and a window under it are read", async () => {
    const window = { name: "Pisani termin 1", startsOn: "2027-02-10", endsOn: "2027-02-10", state: "upcoming", sourceUrl: SOURCE, scopeNote: null };
    const read = await readExamTerms(answering(200, { primary: term({ writtenWindows: [window] }), alsoCurrent: [] }));
    expect(read).toMatchObject({ kind: "ready", primary: { name: "Zimski ispitni predrok" }, alsoCurrent: [] });
  });
  it("no period is none, not an error", async () => {
    expect(await readExamTerms(answering(200, { primary: null, alsoCurrent: [] }))).toEqual({ kind: "none" });
  });
  it("401 is signed out; any other refusal, a throw and a shape outside the contract are unavailable, never none", async () => {
    expect(await readExamTerms(async () => ({ ok: false, status: 401, code: "unauthorized" }))).toEqual({ kind: "signedOut" });
    expect(await readExamTerms(async () => ({ ok: false, status: 404, code: "not_found" }))).toEqual({ kind: "unavailable" });
    expect(await readExamTerms(async () => ({ ok: false, status: 503, code: "unavailable" }))).toEqual({ kind: "unavailable" });
    expect(await readExamTerms(async () => { throw new Error("x"); })).toEqual({ kind: "unavailable" });
    expect(await readExamTerms(answering(200, { primary: term({ state: "ended" }), alsoCurrent: [] }))).toEqual({ kind: "unavailable" });
    expect(await readExamTerms(answering(200, { primary: term({ sourceUrl: "http://nije-https.example.invalid" }), alsoCurrent: [] }))).toEqual({ kind: "unavailable" });
  });
});

describe("WEB-ROK-V2: the view", () => {
  const ready: ExamTerms = { kind: "ready", primary: term({ writtenWindows: [{ name: "Pisani termin 1", startsOn: "2027-01-20", endsOn: "2027-01-20", state: "current", sourceUrl: SOURCE, scopeNote: null }] }), alsoCurrent: [term({ name: "Drugi rok", kind: null, endsOn: null, scopeNote: null })] };
  it("shows range, state, kind, a link to the source and the window under the period (hr)", () => {
    const html = renderToStaticMarkup(createElement(FacultyExamTermsView, { terms: ready }));
    expect(html).toContain("Zimski ispitni predrok, 18.–22. 1. 2027.");
    expect(html).toContain("U tijeku");
    expect(html).toContain("Predrok");
    expect(html).toContain(`href="${SOURCE}"`);
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Pisani termin 1, 20. 1. 2027.");
    expect(html).toContain("Drugi rok, od 18. 1. 2027.; završetak nije evidentiran");
  });
  it("is set apart from the submission deadline and reads in English", () => {
    const hr = renderToStaticMarkup(createElement(FacultyExamTermsView, { terms: ready }));
    expect(hr).toContain("Ispitni rok fakulteta");
    expect(hr).toContain("Ispitni rok nije rok predaje rada.");
    const en = renderToStaticMarkup(createElement(FacultyExamTermsView, { terms: ready, lang: "en" }));
    expect(en).toContain("Zimski ispitni predrok, 18–22 Jan 2027");
    expect(en).toContain("Under way");
    expect(en).toContain("An exam period is not the submission deadline of a work.");
  });
  it("loading, none, signed out and unavailable each have their own words", () => {
    const text = (kind: "loading" | "none" | "signedOut" | "unavailable") => renderToStaticMarkup(createElement(FacultyExamTermsView, { terms: { kind } }));
    expect(new Set(["loading", "none", "signedOut", "unavailable"].map((k) => text(k as "loading")))).toHaveProperty("size", 4);
    expect(text("unavailable")).toContain("Ispitni rokovi nisu dostupni.");
    expect(text("none")).not.toContain("nisu dostupni");
  });
});

describe("WEB-ROK-V2: the component reads once", () => {
  it("the default read is a stable function, so the effect does not loop", async () => {
    const source = (await import("node:fs")).readFileSync(new URL("./FacultyExamTerms.tsx", import.meta.url), "utf8");
    expect(source).toContain("read = realRead");
    expect(source).not.toMatch(/read = \(\) =>/);
  });
});
