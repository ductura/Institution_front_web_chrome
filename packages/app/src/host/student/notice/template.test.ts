// RIT-1 (D-338): each template version keeps its own words, pinned here; a changed text is a new version on both sides.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms";
import { NOTICE_TEMPLATE_VERSIONS } from "../../../../../../src/components/student/obavijest/notice-fingerprint";
import { studentHostHr } from "../i18n/messages.hr";
import { noticeTemplate } from "./template";

const PINS = {
  2: "d4de75fd52c76676a86afa1bd05f9d565b193e673a11841f91fa19bdb09b900e",
  3: "a11711793f0586e69fedbdf939a2d0299878385bd1a1fbd4ce50af4164090631",
  4: "04dc29d2b088a6073d0a1466a95137bc45ce5b566fe9022ec892ce8f29f61fb2",
};
const all = (version: 2 | 3 | 4) => { const { recorded, notRecorded, teacher, noVerdict, retention } = noticeTemplate(version); return [...recorded, ...notRecorded, ...teacher, noVerdict, retention]; };

describe("the notice's text by template version", () => {
  it.each(NOTICE_TEMPLATE_VERSIONS)("template %s is pinned and free of forbidden terms", (version) => {
    expect(createHash("sha256").update(JSON.stringify(noticeTemplate(version))).digest("hex")).toBe(PINS[version]);
    for (const text of all(version)) expect({ text, found: findForbiddenTerms(text) }).toEqual({ text, found: [] });
  });

  it("explains the entire shared record before work without promising unavailable features", () => {
    const text = all(4).join(" ");
    for (const phrase of ["svi sadašnji članovi tima", "obrisani tekst", "ritam pisanja kad se bilježi",
      "prije svojeg ulaska", "tko ih je poslao", "ne dokazuje tko je osmislio tekst"]) expect(text).toContain(phrase);
    expect(text).not.toMatch(/pokazivač|prisutnost|tko je što napisao/i);
  });

  it("template 2 is the catalogue's text, every line of it", () => {
    const s = studentHostHr.student;
    expect(all(2)).toEqual([...Object.values(s.recorded), ...Object.values(s.notRecorded), ...Object.values(s.teacher), s.retention]);
  });

  it("template 3 says what is computed, who sees it, who switches it off and how long it is kept", () => {
    const text = all(3).join("\n");
    for (const said of ["Razmaci između unosa u milisekundama", "brzina i ritam pisanja", "Vi i nastavnik vidite iste brojke.",
      "ne govore ništa o autorstvu ni o trudu", "može isključiti nastavnik ili fakultet", "Ritam se čuva uz rad i briše zajedno s njim.",
      // D-342: said before the work, also for the rhythm and the deleted text, and for a member who joins later.
      "Ako je rad zajednički, svi članovi tima vide cijelu njegovu reprodukciju", "ritam pisanja i obrisani tekst", "član koji se timu pridruži kasnije"]) expect(text).toContain(said);
    // Neither the old denial, nor a period, nor a deletion by the student (D-338).
    expect(text).not.toMatch(/ne računaju se|samo prikazu uživo|30 dana|možete obrisati|obrišete/);
  });
});
