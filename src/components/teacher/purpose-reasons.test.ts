import { describe, expect, it } from "vitest";

import { AI_PURPOSES, assignmentBody, type AssignmentDraft } from "./assignment-create";
import { checkVersion, draftOf, type CurrentVersion } from "./assignment-version";
import { cleanReason, isReasonValid, reasonsBody, reasonsField } from "./purpose-reasons";

// Invented assignment and reasons only.
describe("ED-D-SVRHE purpose reasons: the server's rule (SRV#1317)", () => {
  it("accepts 1 to 300 characters after trimming and NFC; empty means no reason", () => {
    expect(isReasonValid("")).toBe(true);
    expect(isReasonValid("   ")).toBe(true);
    expect(isReasonValid("Vježbamo vlastiti izraz.")).toBe(true);
    expect(isReasonValid("a".repeat(300))).toBe(true);
    expect(isReasonValid("a".repeat(301))).toBe(false);
    // Code points, not UTF-16 units: 300 astral characters still fit.
    expect(isReasonValid("😀".repeat(300))).toBe(true);
    expect(cleanReason("  Cafe\u0301  ")).toBe("Café");
  });

  it("refuses control and format characters and a lone surrogate", () => {
    for (const bad of ["red\nnovi", "tab\tu", "nevidljivo\u200Bslovo", "smjer\u202Eobrnut", "pola\uD800"]) {
      expect(isReasonValid(bad)).toBe(false);
    }
  });

  it("sends only reasons of purposes that are not allowed, cleaned, and none as an absent field", () => {
    const body = reasonsBody({ formatting: " Ne ovdje. ", translation: "Prevodite sami.", proofreading: "   " }, AI_PURPOSES, ["formatting"]);
    expect(body).toEqual({ translation: "Prevodite sami." });
    expect(reasonsBody({ translation: "x".repeat(301) }, AI_PURPOSES, [])).toBeNull();
    expect(reasonsField({})).toEqual({});
    expect(reasonsField({ translation: "a" })).toEqual({ aiPurposeReasons: { translation: "a" } });
  });
});

describe("ED-D-SVRHE purpose reasons in the create body", () => {
  const draft: AssignmentDraft = {
    title: "Izmišljeni esej", instructions: "", workType: "essay",
    opensAt: "2026-12-10T08:00", dueAt: "2026-12-20T08:00",
    aiPurposes: ["literature_search"], wordMin: "", wordMax: "",
  };

  it("adds the reasons of the purposes left out, drops the rest, and refuses an invalid one", () => {
    const body = assignmentBody({ ...draft, aiPurposeReasons: { literature_search: "dopušteno", translation: " Prevodite sami. " } }, "partially_allowed");
    expect(body?.aiPurposeReasons).toEqual({ translation: "Prevodite sami." });
    expect(assignmentBody(draft, "partially_allowed")).not.toHaveProperty("aiPurposeReasons");
    expect(assignmentBody({ ...draft, aiPurposeReasons: { translation: "a\u0007" } }, "partially_allowed")).toBeNull();
  });

  it("allows a reason for every purpose when the course prohibits use", () => {
    const body = assignmentBody({ ...draft, aiPurposeReasons: { literature_search: "Kolegij ne dopušta." } }, "prohibited");
    expect(body?.aiPurposes).toEqual([]);
    expect(body?.aiPurposeReasons).toEqual({ literature_search: "Kolegij ne dopušta." });
  });
});

describe("ED-D-SVRHE purpose reasons in a new version", () => {
  const current: CurrentVersion = {
    assignmentId: "00000000-0000-4000-8000-0000000000b2", versionNo: 2,
    title: "Izmišljeni esej", instructions: "", workType: "essay", evidenceProfile: "basic", importAllowed: false,
    opensAt: "2026-11-01T08:00:00.000Z", dueAt: "2026-11-30T22:59:00.000Z",
    aiPolicy: "partially_allowed", aiPurposes: ["formatting", "proofreading"],
    aiPurposeReasons: { translation: "Prevodite sami." }, wordMin: null, wordMax: null,
  };

  it("carries the stored reasons into the next version", () => {
    const check = checkVersion(current, { ...draftOf(current), title: "Novi naslov" });
    expect(check.kind === "ready" && check.body.aiPurposeReasons).toEqual({ translation: "Prevodite sami." });
  });

  it("counts a changed reason as a change of the allowed use, and refuses an invalid one", () => {
    const edited = checkVersion(current, { ...draftOf(current), aiPurposeReasons: { translation: "Drugi razlog." } });
    expect(edited.kind === "ready" && edited.changes).toEqual(["aiPurposes"]);
    const removed = checkVersion(current, { ...draftOf(current), aiPurposeReasons: {} });
    expect(removed.kind === "ready" && removed.body).not.toHaveProperty("aiPurposeReasons");
    expect(checkVersion(current, { ...draftOf(current), aiPurposeReasons: { translation: "x".repeat(301) } })).toEqual({ kind: "invalid" });
  });

  it("lets a purpose switched off in the new version get a reason", () => {
    const check = checkVersion(current, { ...draftOf(current), aiPurposes: ["formatting"], aiPurposeReasons: { proofreading: "Lektorirajte sami." } });
    expect(check.kind === "ready" && check.body.aiPurposeReasons).toEqual({ proofreading: "Lektorirajte sami." });
  });
});
