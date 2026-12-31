// FAK-20: the title page takes the values of the work and the layout of the faculty's Lekta template. Invented people and works.
import { describe, expect, it } from "vitest";

import { buildCover, type Cover } from "@/components/editor/pages/cover";
import { coverGroups } from "./FacultyCoverPage";
import * as lekta from "../export/local-lekta.mjs";
import type { TitlePageTemplate } from "../export/local-lekta.mjs";
import { facultyRulesOf } from "../format-check/format-rules-port";
import { facultyPlace } from "./faculty-places";
import { coverNoteOf, facultyCoverOf, readTitlePage, titlePageValuesOf, withTitlePageValues, type TitlePage } from "./title-page";

const VALUES = { university: "Ogledno sveučilište", faculty: "Ogledni fakultet", workType: "master_thesis", mentor: "Ogledna Mentorica", author: "Ogledni Student", place: null, year: 2027 };
const answer = (extra: object = {}) => async () => ({ ok: true as const, body: { titlePageValues: { ...VALUES, ...extra }, titlePageRequired: true } });
const load = async () => lekta;
const read = async (templateId: string | null, extra: object = {}) => (await readTitlePage("a", templateId, answer(extra), load))!;
const cover = (page: TitlePage, fields: object = {}): Cover =>
  withTitlePageValues(buildCover(fields, { title: "Ogledni naslov", kind: "Seminarski rad", unit: "Naziv fakulteta" }, new Date(2026, 10, 30)), page.values);
const DUE = "2027-06-15T21:59:00.000Z";
const text = (page: TitlePage, fields: { study?: string; place?: string; date?: string } = {}, course?: string, dueAt: string | undefined = DUE) =>
  facultyCoverOf(cover(page, fields), page, course, { typed: fields.date, dueAt })!.map((line) => line.text);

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
  it("lays out the faculty's order with its own wording, its seat and the date of the deadline", async () => {
    expect(text(await read("fpzg-graduate"))).toEqual(
      ["Sveučilište u Zagrebu", "Fakultet političkih znanosti", "Ogledni naslov", "DIPLOMSKI RAD", "Mentor: Ogledna Mentorica", "Ogledni Student", "Zagreb, lipanj 2027."]);
  });

  it("puts what the student wrote before what is known", async () => {
    const lines = text(await read("fpzg-graduate"), { study: "Ogledni studij", place: "Split", date: "lipanj 2028." });
    expect(lines).toContain("Ogledni studij");
    expect(lines.at(-1)).toBe("Split, lipanj 2028.");
  });

  it("adds the month only where the faculty asks for it, and none that is not known", async () => {
    expect(text(await read("mef-graduate")).at(-1)).toBe("Zagreb, 2027.");
    expect(text(await read("mef-graduate"), { date: "rujan 2028." }).at(-1)).toBe("Zagreb, 2028.");
    expect(text(await read("effectus-seminar", { workType: "seminar_paper" })).at(-1)).toBe("Zagreb, 2027.");
    const page = await read("ffzg-graduate");
    expect(text(page).at(-1)).toBe("Zagreb, lipanj 2027.");
    expect(text(page, { date: "rujan 2028." }).at(-1)).toBe("Zagreb, rujan 2028.");
    expect(facultyCoverOf(cover(page), page, undefined, {})!.at(-1)!.text).toBe("Zagreb, 2027.");
    // 30 June 22:30 UTC is already July in Croatia.
    expect(text(page, {}, undefined, "2027-06-30T22:30:00.000Z").at(-1)).toBe("Zagreb, srpanj 2027.");
  });

  it("never prints another kind of work: a seminar on a thesis template says seminar, with its course", async () => {
    const lines = text(await read("fpzg-graduate", { workType: "seminar_paper" }), {}, "Ogledni kolegij");
    expect(lines).toContain("Seminarski rad");
    expect(lines).toContain("Kolegij: Ogledni kolegij");
    expect(lines.join(" ")).not.toMatch(/diplomski/iu);
  });

  it("leaves out an unknown author instead of printing the placeholder", async () => {
    expect(text(await read("fpzg-graduate", { author: null }))).not.toContain("Ime i prezime studenta");
  });

  it("lays out every template of Lekta with the title it asks for and without an empty line", async () => {
    const untitled: string[] = [];
    const level = { seminar: "seminar_paper", final: "bachelor_thesis", graduate: "master_thesis", specialist: "specialist_thesis", doctoral: "doctoral_thesis" } as Record<string, string>;
    for (const { id, level: of } of lekta.TITLE_PAGE_TEMPLATES) {
      const page = await read(id, { workType: level[of ?? "seminar"] ?? "seminar_paper" });
      const lines = facultyCoverOf(cover(page), page, undefined, { dueAt: DUE })!;
      const asksForTitle = page.layout!.template.elements.some((el) => el.role === "title");
      if (!asksForTitle) untitled.push(id);
      expect(lines.some((line) => line.text === "Ogledni naslov"), id).toBe(asksForTitle);
      expect(lines.every((line) => line.text.trim() !== ""), id).toBe(true);
      expect(coverGroups(lines).flat(), id).toEqual(lines);
    }
    // PBF prints the title on the page after the cover (its 2026 template), so its cover has none.
    expect(untitled).toEqual(["pbf-graduate"]);
  });
});

describe("facultyPlace", () => {
  it("knows the seat of every faculty with a template, except the one with two centres", () => {
    const unknown = new Set(lekta.TITLE_PAGE_TEMPLATES.map((one) => one.unitId).filter((unit) => facultyPlace(unit) === null));
    expect([...unknown]).toEqual(["unin"]);
  });

  it("agrees with the place the faculty's own template names", async () => {
    await lekta.ensureTemplatesHeavy();
    const places = /^(Zagreb|Rijeka|Osijek|Split|Čakovec|Knin|Krapina)\b/u;
    for (const one of lekta.TITLE_PAGE_TEMPLATES as readonly TitlePageTemplate[]) {
      const named = places.exec(one.elements.find((el) => el.role === "placeyear")?.label ?? "")?.[1];
      if (named) expect(facultyPlace(one.unitId), one.id).toBe(named);
    }
  });
});

it("keeps the general title page, with the values of the work, when there is no template", async () => {
  const page = await read(null);
  expect(facultyCoverOf(cover(page), page, undefined, {})).toBeNull();
  expect(cover(page, { mentor: "Upisani Mentor" })).toMatchObject({ university: "Ogledno sveučilište", unit: "Ogledni fakultet", kind: "Diplomski rad", student: "Ogledni Student", mentor: "Upisani Mentor", date: "2027." });
});

it("reads the template id of the faculty's rules and drops one that is not an id", () => {
  const rules = { profileId: "fpzg-politologija-diplomski", packageVersion: "1.0.0", citationStyle: null, rules: [] };
  expect(facultyRulesOf({ facultyRules: { ...rules, titlePageTemplateId: "fpzg-graduate" } })?.titlePageTemplateId).toBe("fpzg-graduate");
  for (const id of [null, undefined, "../x"]) expect(facultyRulesOf({ facultyRules: { ...rules, titlePageTemplateId: id } })?.titlePageTemplateId).toBeUndefined();
});

describe("coverNoteOf", () => {
  it("says where the layout comes from and names what is not on the page", async () => {
    const own = await read("fpzg-graduate");
    expect(coverNoteOf(own, cover(own))).toBe("Raspored je iz predloška fakulteta.");
    const bare = await read(null, { mentor: null, author: null });
    expect(coverNoteOf(bare, cover(bare))).toBe("Ovo je opća naslovnica jer predložak fakulteta nije dostupan. Na naslovnici nedostaje: ime i prezime, mentor.");
    const reused = await read("fpzg-graduate", { workType: "seminar_paper" });
    expect(coverNoteOf(reused, cover(reused))).toContain("Predložak je preuzet iz druge vrste rada istog fakulteta.");
  });
});
