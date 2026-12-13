import { describe, expect, it } from "vitest";

import { PAGES } from "../routes";
import { SCREEN_FRAMES, frameOf, isNarrow, keepsWindowScale, withoutShell } from "./ljuska-po-ekranu";

describe("frame per screen (prototype shell: side | none, narrow)", () => {
  it("names only routes the app has", () => {
    const known = new Set(PAGES.map((page) => page.path));
    for (const frame of SCREEN_FRAMES) expect(known.has(frame.path) || frame.path === "/nastavnik/moji-kolegiji", frame.path).toBe(true);
  });

  it("leaves the shell out only where the prototype says none and the page draws its own frame", () => {
    expect(withoutShell("/student/radni-prostor/abc", "student")).toBe(true);
    expect(withoutShell("/student/radni-prostor/abc/kako-vidi-nastavnik", "student")).toBe(true);
    expect(withoutShell("/student/radni-prostor/abc/kako-vidi-nastavnik", "teacher")).toBe(false);
    // VIZ-S4b: the four steps of the submission (S-30, S-31, S-32) are the whole window, as in the prototype.
    for (const step of ["", "/izjava", "/pregled", "/slanje", "/potvrda"]) expect(withoutShell(`/student/radni-prostor/abc/predaja${step}`, "student"), step).toBe(true);
    expect(withoutShell("/student/radni-prostor/abc/predaja/pregled", "teacher")).toBe(false);
    expect(withoutShell("/student/moji-zadaci", "student")).toBe(false);
    // NAST-1: only the teacher's live view of a work is the whole window; its other pages keep the shell.
expect(withoutShell("/nastavnik/rad/5", "teacher")).toBe(true);
expect(withoutShell("/nastavnik/rad/5", "student")).toBe(false);
for (const rest of ["predaja", "sazetak", "reprodukcija", "usporedba", "konzultacije", "pregled"]) expect(withoutShell(`/nastavnik/rad/5/${rest}`, "teacher"), rest).toBe(false);
expect(withoutShell("/nastavnik/radovi-uz-mentora", "teacher")).toBe(false);
    expect(withoutShell("/student/radni-prostor/abc", null)).toBe(false);
  });

  it("marks the narrow screens of both prototypes", () => {
    expect(isNarrow("/student/upis-u-kolegij", "student")).toBe(true);
    expect(isNarrow("/student/zadatak/7", "student")).toBe(true);
    expect(isNarrow("/nastavnik/zadatak/novi", "teacher")).toBe(true);
    expect(isNarrow("/nastavnik/zadatak/3/produljenje", "teacher")).toBe(true);
    expect(isNarrow("/student/moji-zadaci", "student")).toBe(false);
    expect(frameOf("/student/dnevnik-prakse", "student")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/student/gradivo-za-kodiranje", "student")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/student/upitnici", "student")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/student/rokovi-u-kalendar", "student")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/student/izvoz-kodiranja", "student")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/nastavnik/upitnici/[questionnaireId]/izvoz", "teacher")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/student/kodiranje", "student")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/student/zadatak/a1/moj-tim", "student")).toMatchObject({ shell: "side", narrow: true });
    expect(frameOf("/student/zadatak/a1/recenzija-radova", "student")).toMatchObject({ shell: "side", narrow: true });
    expect(frameOf("/student/zadatak/a1/recenzija-radova/primljene", "student")).toMatchObject({ shell: "side", narrow: true });
    expect(frameOf("/student/zadatak/a1/recenzija-radova/rad/t1", "student")).toMatchObject({ shell: "side", narrow: true });
    expect(frameOf("/nastavnik/zadatak/a1/timovi", "teacher")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/nastavnik/zadatak/a1/recenzija", "teacher")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/nastavnik/zadatak/a1/testovi", "teacher")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/nastavnik/radovi-uz-mentora/dnevnik-prakse", "teacher")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/nema", "student")).toBeNull();
  });
});

describe("routes that keep the window's scale (DIZ-TECNA-LJESTVICA)", () => {
  it("keeps every work route at scale 1 until the editor takes the scale (ED-TECNA-LJESTVICA)", () => {
    const work = PAGES.map((page) => page.path).filter((path) => path.split("/").some((s) => s === "rad" || s === "radni-prostor"));
    expect(work.length).toBeGreaterThan(10);
    for (const path of work) expect(keepsWindowScale(path.replace(/\[[^\]]+\]/g, "x1")), path).toBe(true);
    expect(keepsWindowScale("/nastavnik/rad/5/reprodukcija")).toBe(true);
    expect(keepsWindowScale("/student/zadatak/a1/recenzija-radova/rad/t1")).toBe(true);
    expect(keepsWindowScale("/nastavnik/zadatak/a1/rad/d1/jezik")).toBe(true);
  });

  it("keeps the student's editor and its pages at scale 1 under their new addresses (NAZ-ULOGE-ADRESE)", () => {
    for (const path of ["/student/radni-prostor/a1", "/student/radni-prostor/a1/reprodukcija", "/student/radni-prostor/a1/predaja/potvrda"]) {
      expect(keepsWindowScale(path), path).toBe(true);
    }
    expect(PAGES.some((page) => page.path === "/student/radni-prostor/[assignmentId]")).toBe(true);
    // A segment that only begins like a work's is not one.
    expect(keepsWindowScale("/student/moji-radovi")).toBe(false);
    expect(keepsWindowScale("/student/zadatak/a1/recenzija-radova")).toBe(false);
  });

  it("scales the other pages", () => {
    for (const path of ["/student/moji-zadaci", "/student/moji-radovi", "/nastavnik/moji-kolegiji", "/nastavnik/moji-kolegiji/c1", "/profil", "/aktivne-sesije"]) expect(keepsWindowScale(path), path).toBe(false);
  });
});
