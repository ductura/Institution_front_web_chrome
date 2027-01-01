import { describe, expect, it } from "vitest";

import type { Facts } from "../../n06/model";
import {
  contextLine, gradeNote, headingOf, matchPart, matchShareLine, partOf, reviewPath, ruleLines, stateOf, tabOf, taskPath,
  type Header,
} from "./model";
import { reviewMessages as t } from "./messages.hr";

// Invented work, student and course only.
const FACTS: Facts = {
  studentName: "Student A", assignmentId: "00000000-0000-4000-8000-0000000000a1", state: "nije_predano",
  previousId: null, nextId: "rad-b", receipt: null,
};
const CONTEXT = { course: "Kolegij A", title: "Lokalni mediji", workType: "seminar_paper", dueAt: "2026-11-30T22:59:00.000Z" } as const;
const header = (over: Partial<Header> = {}): Header => ({ facts: FACTS, context: CONTEXT, grade: "eligible", ...over });

describe("WEB-NUZ-PG PG-1: header with the context of the work", () => {
  it("names course, assignment, kind of work and deadline", () => {
    expect(contextLine(header())).toBe("Kolegij A, zadatak „Lokalni mediji”");
    expect(headingOf(header())).toBe("Student A, Seminarski rad „Lokalni mediji”");
    expect(stateOf(header())).toBe("U pisanju, prikaz se osvježava dok student piše, rok 30. studenoga 2026. u 23:59");
  });

  it("says what the server did not give instead of guessing", () => {
    expect(contextLine(header({ context: null }))).toBe(`${t.courseUnavailable}, ${t.titleUnavailable}`);
    expect(headingOf(header({ context: null, facts: { ...FACTS, studentName: null } }))).toBe(`${t.noName}, Rad`);
    expect(stateOf(header({ context: null }))).toContain(t.dueUnavailable);
  });

  it("names the work alone and keeps only the deadline while names are not shown (ARH-S8c)", () => {
    const hidden = (over: Partial<Parameters<typeof header>[0]> = {}) => header({ withheld: true, facts: { ...FACTS, studentName: null, state: "predano" }, ...over });
    expect(headingOf(hidden())).toBe("Seminarski rad „Lokalni mediji”");
    expect(headingOf(hidden({ context: null }))).toBe(t.workKind);
    expect(stateOf(hidden())).toBe("Predano, rok 30. studenoga 2026. u 23:59. Vrijeme predaje vidi se kad se prikažu imena studenata.");
    expect(stateOf(hidden({ facts: { ...FACTS, studentName: null, state: "nakon_roka" } }))).toMatch(/^Predano nakon roka, rok /);
    expect(stateOf(hidden())).not.toContain("nisu dostupni");
  });

  it("marks a practice assignment and keeps the receipt line of a submitted work", () => {
    expect(contextLine(header({ grade: "practice" }))).toBe("Kolegij A, zadatak „Lokalni mediji”, probni zadatak");
    const receipt = { submittedAt: "2026-11-20T10:00:00.000Z", dueAt: "2026-11-30T22:59:00.000Z", afterDeadline: false, version: 2, record: "continuous" } as const;
    const line = stateOf(header({ facts: { ...FACTS, state: "predano", receipt } }));
    expect(line).toBe("Predano 20. studenoga 2026. u 11:00, rok 30. studenoga 2026. u 23:59, verzija 2, zapis je cjelovit");
  });

  it("keeps the open tab in the address for the previous and next work", () => {
    expect(tabOf("?kartica=izjava")).toBe("izjava");
    expect(tabOf("?kartica=nepoznato")).toBe("tekst");
    expect(tabOf("")).toBe("tekst");
    expect(reviewPath("/nastavnik/rad/rad-b", "sazetak")).toBe("/nastavnik/rad/rad-b/pregled?kartica=sazetak");
    expect(reviewPath("/nastavnik/rad/rad-b", "tekst")).toBe("/nastavnik/rad/rad-b/pregled");
    expect(taskPath(FACTS.assignmentId)).toBe(`/nastavnik/zadatak/${FACTS.assignmentId}/predaje`);
  });
});

describe("WEB-NUZ-PG PG-10: the working grade and official entry in Merlin or ISVU are separate", () => {
  it("says so and that review marks do not affect a grade or export", () => {
    expect(gradeNote("eligible")).toEqual({ strong: "Za radove koji se ocjenjuju radnu ocjenu spremate u Ducturi. Službeni upis obavljate zasebno u Merlinu ili ISVU-u.", note: t.gradeExternalNote });
    expect(gradeNote("unknown").strong).toBe("Za radove koji se ocjenjuju radnu ocjenu spremate u Ducturi. Službeni upis obavljate zasebno u Merlinu ili ISVU-u.");
    expect(gradeNote("eligible").note).toContain("Ductura ne upisuje ocjenu u ISVU.");
    expect(gradeNote("practice").strong).toBe("Probni zadatak se ne ocjenjuje i ne izvozi.");
  });
});

describe("WEB-NUZ-PG PG-4: not available apart from an error", () => {
  it("maps a part: 404 is not given (no retry), 503 is an error", () => {
    expect(partOf({ kind: "ok", value: 3 })).toEqual({ kind: "ready", value: 3 });
    expect(partOf({ kind: "notFound" })).toEqual({ kind: "notGiven" });
    expect(partOf({ kind: "unavailable" })).toEqual({ kind: "error" });
    expect(partOf({ kind: "signedOut" })).toEqual({ kind: "signedOut" });
  });

  it("counts findings and distinct attached conversations of the match, never more", () => {
    const finding = (conversationId: string) => ({
      segmentRef: "s1", conversationId, messageId: "00000000-0000-4000-8000-0000000000f1", runWords: 12,
      recordedAt: "2026-11-01T10:00:00.000Z", attachedAt: "2026-11-02T10:00:00.000Z",
    });
    const c1 = "00000000-0000-4000-8000-0000000000c1";
    const c2 = "00000000-0000-4000-8000-0000000000c2";
    expect(matchPart({ kind: "ready", percent: 4, findings: [finding(c1), finding(c1), finding(c2)] }))
      .toEqual({ kind: "ready", value: { percent: 4, findings: 3, conversations: 2 } });
    expect(matchPart({ kind: "none" })).toEqual({ kind: "ready", value: { percent: 0, findings: 0, conversations: 0 } });
    expect(matchPart({ kind: "unavailable" })).toEqual({ kind: "error" });
    expect(matchPart({ kind: "notFound" })).toEqual({ kind: "notGiven" });
  });

  it("puts „nije dokaz autorstva” next to every share", () => {
    expect(matchShareLine(4)).toBe("Izvedeni udio teksta koji se podudara: 4 % svih zabilježenih unosa u radu, nije dokaz autorstva");
    expect(matchShareLine(4, { characters: 120, basis: { characters: 3000, changes: 30 } }))
      .toBe("Izvedeni udio teksta koji se podudara: 4 % svih zabilježenih unosa u radu, 120 od 3\u00a0000 znakova, nije dokaz autorstva");
    expect(matchShareLine(0)).toBeNull();
  });

  it("names faculty rules in words", () => {
    expect(ruleLines([{ origin: "imported_file", state: "for_review" }, { origin: "pasted_known", state: "in_line" }]))
      .toEqual(["Uvezeno iz datoteke: za pregled", "Zalijepljeno, podrijetlo poznato: u skladu"]);
  });

  it("R-113: explains a threshold once when the displayed percentages coincide", () => {
    const [line] = ruleLines([{ origin: "pasted_unknown", state: "exceeded", measuredPercent: 0.04, thresholdPercent: 0 }]);
    expect(line).toContain("prekoračeno, udio 0 % i prag 0 % (zaokruženo za prikaz)");
    expect(line!.split("Uspoređeni udio veći je od praga.")).toHaveLength(2);
    expect(line!.split("Granično područje.")).toHaveLength(2);
  });

  it("NF-NAS-6B: puts X and Y beside the label when the server sends them", () => {
    expect(ruleLines([
      { origin: "imported_file", state: "exceeded", measuredPercent: 24.5, thresholdPercent: 20 },
      { origin: "pasted_known", state: "in_line" },
    ])).toEqual([
      "Uvezeno iz datoteke: prekoračeno, izmjereno 24,5 % prema pravilu 20 %, nije dokaz autorstva",
      "Zalijepljeno, podrijetlo poznato: u skladu",
    ]);
  });
});
