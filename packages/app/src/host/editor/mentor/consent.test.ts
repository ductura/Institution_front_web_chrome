import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MentorCard } from "./MentorCard";
import { consentLine } from "./mentor-model";

const base = { now: new Date("2026-11-22T10:00:00"), seenAt: null, words: null, state: null, milestones: null, messages: null, slots: null, howText: null, prep: null } as const;

describe("consentLine", () => {
  it("waits for the server when the consent is unreadable", () => {
    expect(consentLine("student", null)).toEqual({ ok: false, text: "čeka Poslužitelja: suglasnost se ne može pročitati" });
  });
  it("says who has not given it yet, per role", () => {
    expect(consentLine("student", { state: "none", changedAt: null })).toEqual({ ok: false, text: "mentor je još nije dao" });
    expect(consentLine("teacher", { state: "none", changedAt: null })).toEqual({ ok: false, text: "još je niste dali" });
  });
  it("says withdrawn, and given with or without a date", () => {
    expect(consentLine("student", { state: "withdrawn", changedAt: "2026-11-01T10:00:00.000Z" }).ok).toBe(false);
    expect(consentLine("student", { state: "given", changedAt: null })).toEqual({ ok: true, text: "dana" });
    const dated = consentLine("student", { state: "given", changedAt: "2026-11-01T10:00:00.000Z" });
    expect(dated.ok).toBe(true);
    expect(dated.text).toMatch(/^dana .*2026/);
  });
});

describe("MentorCard consent row", () => {
  it("draws no row while the caller does not pass the consent", () => {
    expect(renderToStaticMarkup(createElement(MentorCard, { ...base, role: "student" }))).not.toContain("Suglasnost mentora");
  });
  it("draws the row with a tick when given and a mark when not", () => {
    const given = renderToStaticMarkup(createElement(MentorCard, { ...base, role: "student", consent: { state: "given", changedAt: null } }));
    expect(given).toContain("\u2713 Suglasnost mentora: dana");
    const none = renderToStaticMarkup(createElement(MentorCard, { ...base, role: "student", consent: { state: "none", changedAt: null } }));
    expect(none).toContain("! Suglasnost mentora: mentor je još nije dao");
    const unreadable = renderToStaticMarkup(createElement(MentorCard, { ...base, role: "student", consent: null }));
    expect(unreadable).toContain("čeka Poslužitelja");
  });
});