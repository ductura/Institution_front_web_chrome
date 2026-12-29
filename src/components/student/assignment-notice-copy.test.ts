import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../scripts/forbidden-terms/terms";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { messagesEn } from "@/lib/i18n/messages.en";
import { hr } from "../../../locales/hr";
import { messagesEn as localeEn } from "../../../locales/en";
import { studentHostHr } from "../../../packages/app/src/host/student/i18n/messages.hr";
import { NOTICE_TEMPLATE_VERSION, NOTICE_TEMPLATE_VERSIONS } from "./obavijest/notice-fingerprint";
import { noticeTools } from "./obavijest/notice-tools";

// DAN-227, #476 row 1: the S3 notice text follows D-142 and D-143 and the
// contract on #476 (6264090492, amended by 6264107382 and 6264128457).
// AssignmentNotice renders recorded, notRecorded and teacher with
// Object.values, so the key order below is the order on screen.
const s = messagesHr.student;

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

const notice = () =>
  [s.step, s.recordedHeading, s.notRecordedHeading, s.teacherHeading, s.teacherExtended, s.retention, s.note, s.checkbox,
    s.notConsent, s.confirmed, ...strings(s.recorded), ...strings(s.notRecorded), ...strings(s.teacher)];

describe("S3 notice text (D-142, D-143)", () => {
  it("no longer says single inputs are not recorded", () => {
    for (const text of strings(s.notRecorded)) {
      expect(text).not.toContain("Pojedinačni unosi");
      expect(text).not.toContain("ritam pisanja");
    }
  });

  it("names the key and how long it is held as not recorded, and no measure from time", () => {
    expect(s.notRecorded.inputs).toContain("tipka");
    expect(s.notRecorded.inputs).toContain("držana");
    expect(s.notRecorded.inputs).toContain("ne računaju se brzina, ritam ni bilo kakva mjera, osim sesija");
  });

  it("names the P-01 sessions as the one measure from time (F-171)", () => {
    expect(s.notRecorded.inputs).toContain("sesije se određuju prekidom dužim od praga P-01");
    for (const text of notice()) expect(text).not.toMatch(/brzina, pauze|nikad se ne računaju/);
  });

  it("says the replay neither skips nor marks pauses (D-63, 31. 10. 2026., F-171)", () => {
    expect(s.notRecorded.inputs).toContain("Reprodukcija neće preskakati ni isticati stanke.");
    for (const text of notice()) expect(text).not.toMatch(/skočiti|skok/);
    // The removed D-63 (a): no skipped pauses and no mention of their length.
    for (const text of notice()) {
      expect(text).not.toMatch(/preskače duge stanke|preskočena stanka|koliko su trajale/);
    }
  });

  it("announces every change character by character, only for the live view and the replay", () => {
    expect(s.recorded.live.startsWith("U ovom zadatku bilježit će se")).toBe(true);
    expect(s.recorded.live).toContain("znak po znak");
    expect(s.recorded.live).toContain("prikazu uživo");
    expect(s.recorded.live).toContain("reprodukciji");
  });

  it("names the input mark the mentor sees (D-54, D-127, F-171)", () => {
    expect(s.recorded.live).toContain("bilježit će se i način unosa");
    expect(s.recorded.live).toContain("nastavnik (mentor) vidjeti oznaku kad uređivač uz unos nije vidio pritisak tipke ni lijepljenje");
  });

  it("describes the mark as what the editor saw, never as who typed or how (F-177)", () => {
    // A phone keyboard or an IME also leaves the mark, and a program can press keys without one.
    expect(s.recorded.live).toContain("nekih tipkovnica na mobitelu");
    expect(s.recorded.live).toContain("ne tko ga je napisao");
    for (const text of notice()) expect(text).not.toMatch(/nije unesen tipkovnicom|nije utipkan/);
  });

  it("tells the student the mentor sees the work live, deleted text included", () => {
    expect(s.teacherHeading).toBe("Što vidi nastavnik (mentor)");
    expect(s.teacher.state).toContain("uživo");
    expect(s.teacher.state).toContain("obrisati");
    // Live does not reach the mentor while the student is offline.
    expect(s.teacher.state).toContain("bez mreže vidjet će tek kad se veza vrati");
    expect(s.checkbox).toContain("što vidi nastavnik (mentor)");
  });

  it("gives the replay to the mentor and the same replay to the student (D-154)", () => {
    expect(s.teacher.replay.startsWith("Nastavnik (mentor) zadatka moći će")).toBe(true);
    expect(s.teacher.replay).toContain("znak po znak");
    expect(s.teacher.replay).toContain("Istu reprodukciju svog rada vidjet ćete i Vi.");
    for (const text of notice()) expect(text).not.toMatch(/reprodukciju ne vidiš|Samo nastavnik/);
  });

  it("states the purpose and never grading or ranking", () => {
    expect(s.teacher.purpose).toContain("služit će");
    expect(s.teacher.purpose).toContain("nikad ocjeni");
    expect(s.teacher.purpose).toContain("rangiranju");
  });

  it("keeps the on-screen order of the lists", () => {
    expect(Object.keys(s.recorded)).toEqual(["steps", "live", "chain", "versions"]);
    expect(Object.keys(s.notRecorded)).toEqual(["inputs", "outside", "device"]);
    expect(Object.keys(s.teacher)).toEqual(["state", "replay", "purpose", "history", "workingNotes", "rubric", "workingGrade", "noVerdict"]);
  });

  it("names the mentor's working records by kind and the student's right of access (D-130, DAN-235)", () => {
    const w = s.teacher.workingNotes;
    expect(w.startsWith("Mentor (nastavnik zadatka) moći će voditi")).toBe(true);
    for (const kind of ["oznaku zadnjeg pregleda s vremenom", "privatne bilješke", "predloške komentara"]) {
      expect(w).toContain(kind);
    }
    expect(w).toContain("nisu prikaz rada");
    expect(w).toContain("nećete ih vidjeti u aplikaciji");
    expect(w).toContain("zatražiti pravom pristupa");
  });

  it("keeps every D-130 limit for private working records and does not promise report drafts", () => {
    const w = s.teacher.workingNotes;
    expect(w).toContain("nema mjera ni zaključaka koje je izračunala Ductura");
    expect(w).toContain("Ne ulaze u sažetak, izvoz ni predaju");
    expect(w).toContain("brišu se kad i rad");
    expect(w).toContain("ne smiju utjecati na kašnjenje ni ocjenu");
    expect(w).toContain("Nacrt izvješća u Ducturi se zasad ne vodi");
    // Neither an access log nor publication of private working records is promised.
    expect(w).not.toMatch(/dnevnik pristupa|objavit će|bit će objavljen/);
  });

  it("claims nothing the contract leaves open", () => {
    for (const text of notice()) {
      expect(text).not.toMatch(/nitko drugi|odmah|svakih \d|minuta\b/i);
      expect(text).not.toMatch(/\d+\s*%/);
    }
  });

  it("describes the chain as a digital fingerprint linked to the previous one, without hash or chain", () => {
    expect(s.recorded.chain).toBe("Svaki korak spremanja dobiva digitalni otisak povezan s prethodnim, pa se svaka kasnija izmjena zapisa vidi.");
    expect(s.recorded.chain).not.toMatch(/hash|lanac/i);
    expect(findForbiddenTerms(s.recorded.chain)).toEqual([]);
  });

  it("passes the forbidden-terms check in every student string", () => {
    for (const text of strings(s)) expect({ text, found: findForbiddenTerms(text) }).toEqual({ text, found: [] });
  });
});

const gradingCopy = (teacher: typeof messagesEn.student.teacher) => ({
  workingNotes: teacher.workingNotes, rubric: teacher.rubric, workingGrade: teacher.workingGrade,
});

// Updating the text requires a new template version on both client and server.
// These hashes bind all three paragraphs, in both languages, to template 2.
const GRADING_COPY_PINS = {
  2: { hr: "2c40f483bff0f2b7a8c87429112ee3e905fe43d4ab2b2ea23e18373e875922c0", en: "22ba5768a870adc277ae4d3c9026a3eaac24c83a74a170ddfc13cf283f405cb1" },
};

describe("current rubric and working-grade notice", () => {
  it.each([
    ["shared HR", messagesHr.student.teacher, "hr"], ["locale HR", hr.student.teacher, "hr"],
    ["host HR", studentHostHr.student.teacher, "hr"], ["shared EN", messagesEn.student.teacher, "en"],
    ["locale EN", localeEn.student.teacher, "en"],
  ] as const)("keeps %s on the same versioned copy", (_, teacher, locale) => {
    const copy = gradingCopy(teacher);
    const hash = createHash("sha256").update(JSON.stringify(copy)).digest("hex");
    expect(hash).toBe(GRADING_COPY_PINS[NOTICE_TEMPLATE_VERSION][locale]);
    for (const text of Object.values(copy)) {
      expect(findForbiddenTerms(text)).toEqual([]);
      expect(text).not.toMatch(/Ni objava ocjene u Ducturi zasad nije dostupna|Publishing grades in Ductura is not available|Rubrika i nacrt izvješća također bi bili|A rubric and a report draft would/);
    }
  });

  it("distinguishes visible criteria, published assessment and private notes in both languages", () => {
    expect(s.teacher.rubric).toContain("vidite kriterije i opise razina");
    expect(s.teacher.rubric).toContain("Odabrane razine za Vaš rad i obrazloženje vidite tek kada ih nastavnik objavi");
    expect(s.teacher.rubric).toContain("Privatne bilješke uz kriterije ne objavljuju se");
    expect(messagesEn.student.teacher.rubric).toContain("view its criteria and level descriptions");
    expect(messagesEn.student.teacher.rubric).toContain("only after the teacher publishes them");
    expect(messagesEn.student.teacher.rubric).toContain("Private notes attached to the criteria are not published");
  });

  it("keeps the latest published working grade through a new draft and distinguishes ISVU", () => {
    const { workingGrade } = s.teacher;
    expect(workingGrade).toContain("Za predani rad koji se ocjenjuje");
    expect(workingGrade).toContain("posljednju objavljenu radnu ocjenu");
    expect(workingGrade).toContain("nova neobjavljena izmjena ne mijenja taj prikaz");
    expect(workingGrade).toContain("Radna ocjena nije konačna. Službena ocjena vodi se u ISVU-u");
    const en = messagesEn.student.teacher.workingGrade;
    expect(en).toContain("For submitted work that is graded");
    expect(en).toContain("latest published working grade");
    expect(en).toContain("a new unpublished change does not change what is shown");
    expect(en).toContain("The working grade is not final. The official grade is recorded in ISVU");
  });

  it("keeps the active prototype's three paragraphs equal to the Croatian notice", () => {
    const html = readFileSync(new URL("../../../docs/prototip/Ductura_student.html", import.meta.url), "utf8");
    for (const text of Object.values(gradingCopy(s.teacher))) expect(html).toContain(`<li>${text}</li>`);
    expect(html).toContain("Potvrda nije privola.");
    expect(html).toContain('id="up-ack"');
    expect(html).toContain('id="up-potvrdi"');
  });
});

// FAK-10 (D-340): the text on the use of tools is confirmed with the rest, so each template keeps its own words.
const TOOLS_PINS = {
  2: "4d45b565885d7cb84489225a6f06f90d91260367b6c9814cc34c5d5aae7cd44a",
  3: "b3b79b82533127bb2314aad63d142e0a2a1e9059832bbf8fd6f5defbdd8a8ffc",
  4: "b3b79b82533127bb2314aad63d142e0a2a1e9059832bbf8fd6f5defbdd8a8ffc",
};

describe("the text on the use of tools by template version", () => {
  it.each(NOTICE_TEMPLATE_VERSIONS)("template %s is pinned and free of forbidden terms", (version) => {
    expect(createHash("sha256").update(JSON.stringify(noticeTools(version))).digest("hex")).toBe(TOOLS_PINS[version]);
    for (const text of strings(noticeTools(version))) expect({ text, found: findForbiddenTerms(text) }).toEqual({ text, found: [] });
  });

  it("template 2 is the server catalogue's text and template 3 names no faculty", () => {
    const { tools } = hr.teacher;
    // The ten uses of paragraph 4 are no longer in the catalogue: their exact text is held by the pin above.
    const { purposes, conditions, alwaysBanned, source, heading } = noticeTools(2);
    expect(alwaysBanned).toHaveLength(10);
    expect(alwaysBanned).toContain("prikazivanje sadržaja generiranog GenUI-jem u pisanim radovima, usmenim izlaganjima i drugim oblicima radova i njihovo iznošenje kao svojih radova;");
    expect({ purposes, conditions, source, heading }).toEqual({
      purposes: tools.purposes, conditions: Object.values(tools.conditions),
      source: tools.source, heading: hr.student.toolsHeading,
    });
    expect(JSON.stringify(noticeTools(3))).not.toMatch(/FPZG|čl\.|članak|stavak/);
  });
});
