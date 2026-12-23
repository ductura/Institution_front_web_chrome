// FAK-20: the title page takes the values of the work and the layout of the faculty's Lekta template. Invented people and works.
import { describe, expect, it } from "vitest";

import { buildCover, type Cover } from "@/components/editor/pages/cover";
import { coverGroups } from "@/components/editor/pages/FacultyCoverPage";
import * as lekta from "../export/local-lekta.mjs";
import { facultyRulesOf } from "../format-check/format-rules-port";
import { facultyCoverOf, readTitlePage, titlePageValuesOf, withTitlePageValues, type TitlePage } from "./title-page";

const VALUES = { university: "Ogledno sveučilište", faculty: "Ogledni fakultet", workType: "master_thesis", mentor: "Ogledna Mentorica", author: "Ogledni Student", place: null, year: 2027 };
const answer = (extra: object = {}) => async () => ({ ok: true as const, body: { titlePageValues: { ...VALUES, ...extra }, titlePageRequired: true } });
const load = async () => lekta;
const read = async (templateId: string | null, extra: object = {}) => (await readTitlePage("a", templateId, answer(extra), load))!;
const cover = (page: TitlePage, fields: object = {}): Cover =>
  withTitlePageValues(buildCover(fields, { title: "Ogledni naslov", kind: "Seminarski rad", unit: "Naziv fakulteta" }, new Date(2026, 10, 30)), page.values);
const text = (page: TitlePage, fields: { study?: string; place?: string; date?: string } = {}, course?: string) => {
  const made = facultyCoverOf(cover(page, fields), page, course, fields.date)!;
  return { lines: made.lines.map((line) => line.text), note: made.note };
};

describe("titlePageValuesOf", () => {
  it("reads the contract's values and refuses any other shape", () => {
    expect(titlePageValuesOf({ titlePageValues: VALUES })).toMatchObject({ faculty: "Ogledni fakultet", workType: "master_thesis", year: 2027 });
    for (const wrong of [{ faculty: "" }, { workType: "toString" }, { mentor: "" }, { year: "2027" }]) {
      expect(titlePageValuesOf({ titlePageValues: { ...VALUES, ...wrong } })).toBeNull();
    }
    expect(titlePageValuesOf(null)).toBeNull();
  });
});

describe("readTitlePage", () => {
  it("is null when the values cannot be read, and general without a template or with an unknown one", async () => {
    expect(await readTitlePage("a", "fer-graduate", async () => ({ ok: false }), load)).toBeNull();
    expect(await readTitlePage("a", "fer-graduate", async () => { throw new Error("offline"); }, load)).toBeNull();
    expect((await read(null)).layout).toBeNull();
    expect((await read("izmisljeni-predlozak")).layout).toBeNull();
    expect((await readTitlePage("a", "fer-graduate", answer(), async () => { throw new Error("chunk"); }))!.layout).toBeNull();
  });

  it("takes the faculty's template of the kind of this work, not the one the profile names", async () => {
    expect((await read("fpzg-graduate", { workType: "bachelor_thesis" })).layout).toMatchObject({ template: { id: "fpzg-final" }, reused: false });
    expect((await read("fpzg-graduate", { workType: "seminar_paper" })).layout).toMatchObject({ reused: true });
  });
});

describe("facultyCoverOf", () => {
  it("lays out the faculty's order with its own wording and says what is still missing", async () => {
    const page = await read("fpzg-graduate");
    const { lines, note } = text(page);
    expect(lines).toEqual(["Sveučilište u Zagrebu", "Fakultet političkih znanosti", "Ogledni naslov", "DIPLOMSKI RAD", "Mentor: Ogledna Mentorica", "Ogledni Student", "2027."]);
    expect(note).toBe("Složeno prema službenom predlošku fakulteta. Još nedostaje: studij, mjesto.");
  });

  it("puts in what the student typed and then misses nothing", async () => {
    const { lines, note } = text(await read("fpzg-graduate"), { study: "Ogledni studij", place: "Zagreb", date: "lipanj 2028." });
    expect(lines).toContain("Ogledni studij");
    expect(lines.at(-1)).toBe("Zagreb, 2028.");
    expect(note).toBe("Složeno prema službenom predlošku fakulteta.");
  });

  it("never prints another kind of work: a seminar on a thesis template says seminar, with its course", async () => {
    const { lines, note } = text(await read("fpzg-graduate", { workType: "seminar_paper" }), {}, "Ogledni kolegij");
    expect(lines).toContain("Seminarski rad");
    expect(lines).toContain("Kolegij: Ogledni kolegij");
    expect(lines.join(" ")).not.toMatch(/diplomski/iu);
    expect(note).toContain("Fakultet nema predložak za ovu vrstu rada");
  });

  it("asks for an unknown author instead of printing the placeholder", async () => {
    const { lines, note } = text(await read("fpzg-graduate", { author: null }));
    expect(lines).not.toContain("Ime i prezime studenta");
    expect(note).toContain("ime i prezime");
  });

  it("lays out every template of Lekta with the title and without an empty line", async () => {
    const level = { seminar: "seminar_paper", final: "bachelor_thesis", graduate: "master_thesis", specialist: "specialist_thesis", doctoral: "doctoral_thesis" } as Record<string, string>;
    for (const { id, level: of } of lekta.TITLE_PAGE_TEMPLATES) {
      const page = await read(id, { workType: level[of ?? "seminar"] ?? "seminar_paper" });
      const made = facultyCoverOf(cover(page), page, undefined, undefined)!;
      expect(made.lines.map((line) => line.text), id).toContain("Ogledni naslov");
      expect(made.lines.every((line) => line.text.trim() !== ""), id).toBe(true);
      expect(coverGroups(made.lines).flat(), id).toEqual(made.lines);
    }
  });
});

it("keeps the general title page, with the values of the work, when there is no template", async () => {
  const page = await read(null);
  expect(facultyCoverOf(cover(page), page, undefined, undefined)).toBeNull();
  expect(cover(page, { mentor: "Upisani Mentor" })).toMatchObject({ university: "Ogledno sveučilište", unit: "Ogledni fakultet", kind: "Diplomski rad", student: "Ogledni Student", mentor: "Upisani Mentor" });
});

it("reads the template id of the faculty's rules and drops one that is not an id", () => {
  const rules = { profileId: "fpzg-politologija-diplomski", packageVersion: "1.0.0", citationStyle: null, rules: [] };
  expect(facultyRulesOf({ facultyRules: { ...rules, titlePageTemplateId: "fpzg-graduate" } })?.titlePageTemplateId).toBe("fpzg-graduate");
  for (const id of [null, undefined, "../x"]) expect(facultyRulesOf({ facultyRules: { ...rules, titlePageTemplateId: id } })?.titlePageTemplateId).toBeUndefined();
});
