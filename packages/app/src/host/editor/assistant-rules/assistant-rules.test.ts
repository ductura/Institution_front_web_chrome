import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { StudentNoticeRead } from "../../../../../../src/client/student-notice.ts";
import { AssistantRulesView } from "./AssistantRules";
import { declarationPath, forgetNotices, instructionTime, instructionsOf, writingHours, noticeOnce, noticePath, rulesViewOf, workPath } from "./assistant-rules";

const ID = "0f0e0d0c-0b0a-4908-8706-050403020100";
type NoticeView = Extract<StudentNoticeRead, { kind: "available" }>["view"];
const view = (over: Partial<NoticeView> = {}): NoticeView => ({
  assignmentId: ID, versionNo: 1, templateVersion: 2, title: "Esej o oglednom gradu", instructions: "Napišite esej.\nNavedite izvore.",
  workType: "essay", evidenceProfile: "basic", opensAt: "2026-11-01T08:00:00.000Z", dueAt: "2026-12-01T22:00:00.000Z",
  aiPolicy: "partially_allowed", aiPurposes: ["formatting", "proofreading", "literature_search", "translation"],
  wordMin: 1500, wordMax: 2000, acknowledgedAt: null, ...over,
});
const available = (over: Partial<NoticeView> = {}): StudentNoticeRead => ({ kind: "available", view: view(over), readAt: null });
const html = (read: StudentNoticeRead | null) =>
  renderToStaticMarkup(createElement(AssistantRulesView, { view: rulesViewOf(read), noticeHref: "/student/zadatak/x", declarationHref: "/student/radni-prostor/x/predaja/izjava" }));

afterEach(() => forgetNotices());

describe("ED-09 Pravila za ovaj zadatak", () => {
  it("lists every purpose with ✓ or × and a spoken word for each", () => {
    const out = html(available());
    expect(out).toContain("Pravila za ovaj zadatak");
    expect(out).toContain("<b>Alati su djelomično dopušteni.</b>");
    expect(out.match(/aria-hidden="true">✓</g)).toHaveLength(4);
    expect(out.match(/aria-hidden="true">×</g)).toHaveLength(1);
    expect(out).toContain("transkripcija<span");
    expect(out).toContain(", nije dopušteno");
    expect(out).toContain(", dopušteno");
    expect(out).not.toContain(" · ");
  });

  it("says that no purpose is allowed when tools are prohibited", () => {
    const out = html(available({ aiPolicy: "prohibited", aiPurposes: [] }));
    expect(out).toContain("Alati nisu dopušteni.");
    expect(out).toContain("Nijedna svrha nije dopuštena.");
    expect(out).not.toContain("✓");
  });

  it("shows the teacher's reason only under a purpose that is not allowed (ED-D-SVRHE)", () => {
    const read = available({ aiPurposeReasons: { transcription: "Transkribirajte sami.", formatting: "ne prikazuje se" } });
    const rules = rulesViewOf(read);
    expect(rules.kind === "rules" && rules.purposes?.filter((p) => p.why).map((p) => [p.key, p.why])).toEqual(
      [["transcription", "Transkribirajte sami."]]);
    const out = html(read);
    expect(out).toContain("Transkribirajte sami.");
    expect(out).not.toContain("ne prikazuje se");
    expect(html(available())).not.toContain("Transkribirajte");
  });

  it.each([
    ["formatting", "oblikovanje naslova"],
    ["proofreading", "provjeru pravopisa"],
    ["literature_search", "traženje literature"],
    ["transcription", "prijepis snimke"],
    ["translation", "prijevod sažetka"],
  ] as const)("uses only the published purpose %s in both permitted levels", (purpose, use) => {
    const example = (aiPolicy: string) => html(available({ aiPolicy, aiPurposes: [purpose] }));
    expect(example("partially_allowed")).toContain(`koristim samo za ${use}`);
    expect(example("encouraged")).toContain(`koristim alat [naziv alata] za ${use}`);
  });

  it("illustrates non-use for a prohibition and never guesses missing permissions", () => {
    const prohibited = html(available({ aiPolicy: "prohibited", aiPurposes: [] }));
    expect(prohibited).toContain("Primjer izjave");
    expect(prohibited).toContain("bez uporabe alata generativne umjetne inteligencije");
    expect(prohibited).not.toContain("[naziv alata]");
    for (const read of [null, { kind: "unavailable" } as const, available({ aiPolicy: "constructor" }), available({ aiPurposes: [] })]) {
      expect(html(read)).not.toContain("Primjer izjave");
    }
  });

  it("encouraged reads its own line", () => {
    expect(html(available({ aiPolicy: "encouraged" }))).toContain("Alati su dopušteni.");
  });

  it("keeps the outside-tools line and both ways out in every state", () => {
    for (const read of [null, { kind: "unavailable" } as const, available()]) {
      const out = html(read);
      expect(out).toContain("Alate koje koristite izvan Ducture navedite u izjavi pri predaji.");
      expect(out).toContain('href="/student/zadatak/x">Ponovno otvori obavijest zadatka</a>');
      expect(out).toContain('href="/student/radni-prostor/x/predaja/izjava">Izjava o korištenju alata</a>');
    }
  });

  it("shows loading, then an honest line when the notice cannot be read or has an unknown policy", () => {
    expect(html(null)).toContain("Učitavam pravila zadatka…");
    expect(rulesViewOf({ kind: "signedOut" })).toEqual({ kind: "unavailable" });
    expect(rulesViewOf(available({ aiPolicy: "something_else" }))).toEqual({ kind: "unavailable" });
    expect(html({ kind: "notFound" })).toContain("Pravila zadatka trenutačno se ne mogu učitati.");
  });

  it("gives the instructions to Prvi redak only when the notice has them", () => {
    expect(instructionsOf(available())).toBe("Napišite esej.\nNavedite izvore.");
    expect(instructionsOf(available({ instructions: "   " }))).toBeNull();
    expect(instructionsOf(null)).toBeNull();
    expect(instructionsOf({ kind: "unavailable" })).toBeNull();
  });

  it("estimates only the instructions, ignoring the assignment's word range and empty notices", () => {
    expect(instructionTime(null)).toBeNull();
    expect(instructionTime("  \n ")).toBeNull();
    expect(instructionTime("… — !")).toBeNull();
    expect(instructionTime(instructionsOf(available({ wordMin: 4000, wordMax: 6000 })))).toBe("Procijenjeno vrijeme čitanja uputa – 1 minuta");
  });

  it.each([
    [210, "1 minuta"], [211, "2 minute"], [840, "4 minute"], [841, "5 minuta"],
    [2311, "12 minuta"], [4201, "21 minuta"], [4411, "22 minute"],
  ] as const)("uses the editor's estimate and Croatian plural for %i words", (words, expected) => {
    expect(instructionTime("čitanje-pisanje\n".repeat(words))).toBe(`Procijenjeno vrijeme čitanja uputa – ${expected}`);
  });

  it("builds the routes of the notice and the declaration", () => {
    expect(noticePath(ID)).toBe(`/student/zadatak/${ID}`);
    expect(declarationPath(ID)).toBe(`/student/radni-prostor/${ID}/predaja/izjava`);
    expect(workPath(ID)).toBe(`/student/radni-prostor/${ID}`);
  });

  it("ED-12: in the editor the declaration opens its dialog and filling it in stays a link", () => {
    const out = renderToStaticMarkup(createElement(AssistantRulesView, {
      view: rulesViewOf(available()), noticeHref: "/student/zadatak/x", declarationHref: "/student/radni-prostor/x/predaja/izjava", onDeclaration: () => undefined,
    }));
    expect(out).toMatch(/<button type="button"[^>]*aria-haspopup="dialog"[^>]*>Izjava o korištenju alata<\/button>/);
    expect(out).not.toContain(">Izjava o korištenju alata</a>");
    expect(out).toContain('href="/student/radni-prostor/x/predaja/izjava">Uredi izjavu</a>');
    expect(out).toContain('href="/student/zadatak/x">Ponovno otvori obavijest zadatka</a>');
  });

  it("reads the notice once per assignment and asks again after a failure", async () => {
    const read = vi.fn<(id: string) => Promise<StudentNoticeRead>>()
      .mockResolvedValueOnce({ kind: "unavailable" })
      .mockResolvedValue(available());
    expect((await noticeOnce(ID, read)).kind).toBe("unavailable");
    expect((await noticeOnce(ID, read)).kind).toBe("available");
    expect((await noticeOnce(ID, read)).kind).toBe("available");
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("names no provider and no model", () => {
    expect(html(available())).not.toMatch(/OpenAI|Anthropic|Claude|GPT|Gemini|Mistral/u);
  });
});

describe("OC-302 writing hours", () => {
  it("gives a range from the published scope and assignment type", () => {
    expect(writingHours(available({ workType: "essay", wordMin: 1000, wordMax: 2000 }))).toEqual({ from: 2, to: 8 });
    expect(writingHours(available({ workType: "doctoral_thesis", wordMin: 1000, wordMax: 2000 }))).toEqual({ from: 3, to: 20 });
    expect(writingHours(available({ workType: "essay", wordMin: null, wordMax: 2000 }))).toEqual({ from: 4, to: 8 });
  });
  it("says nothing without a scope or a known type", () => {
    expect(writingHours(null)).toBeNull();
    expect(writingHours(available({ workType: "essay", wordMin: null, wordMax: null }))).toBeNull();
    expect(writingHours(available({ workType: "other", wordMin: 1000, wordMax: 2000 }))).toBeNull();
  });
});
