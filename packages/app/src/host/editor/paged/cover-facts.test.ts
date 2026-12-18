// NASLOVNICA-PODACI: the title page reads student, institution, course and mentor from the session and the notice. Invented data.
import { describe, expect, it } from "vitest";

import { buildCover } from "@/components/editor/pages/cover";

import type { StudentNoticeRead } from "../../../../../../src/client/student-notice.ts";
import { coverFactsOf, withCoverFacts } from "./cover-facts";

const notice = (extra: Record<string, unknown>) => ({ kind: "available", readAt: null, view: { title: "Ogledni zadatak", ...extra } }) as unknown as StudentNoticeRead;
const SESSION = { displayName: "Ogledna Studentica", institution: "Ogledna ustanova" };
const NOW = new Date(2026, 10, 30);
const base = buildCover({}, { title: "Ogledni naslov", kind: "Seminarski rad", unit: "Ogledni fakultet" }, NOW);

describe("coverFactsOf", () => {
  it("takes the student and institution from the session and the course and mentor from the notice", () => {
    expect(coverFactsOf(SESSION, notice({ courseName: "Ogledni kolegij", mentorName: "Ogledni Mentor" })))
      .toEqual({ student: "Ogledna Studentica", university: "Ogledna ustanova", course: "Ogledni kolegij", mentor: "Ogledni Mentor" });
  });

  it("leaves out what is not known: no session, a loading notice, an unreadable one, blank or null fields", () => {
    expect(coverFactsOf(null, null)).toEqual({});
    expect(coverFactsOf({ displayName: "  ", institution: null }, { kind: "unavailable" })).toEqual({});
    expect(coverFactsOf(null, notice({ courseName: null, mentorName: " " }))).toEqual({});
  });
});

describe("withCoverFacts", () => {
  it("puts the known facts on the cover and keeps the placeholder for an unknown student", () => {
    const c = withCoverFacts(base, coverFactsOf(SESSION, notice({ courseName: "Ogledni kolegij", mentorName: "Ogledni Mentor" })));
    expect(c).toMatchObject({ student: "Ogledna Studentica", university: "Ogledna ustanova", unit: "Ogledni fakultet", mentor: "Ogledni Mentor", kind: "Seminarski rad, kolegij: Ogledni kolegij" });
    expect(withCoverFacts(base, {})).toEqual(base);
    expect(withCoverFacts(base, {}).student).toBe("Ime i prezime studenta");
  });

  it("does not repeat an institution the faculty rule already names, and does not overwrite a kept mentor", () => {
    expect(withCoverFacts(base, { university: "Ogledni fakultet" }).university).toBe("");
    expect(withCoverFacts({ ...base, mentor: "Upisani Mentor" }, { mentor: "Ogledni Mentor" }).mentor).toBe("Upisani Mentor");
  });
});
