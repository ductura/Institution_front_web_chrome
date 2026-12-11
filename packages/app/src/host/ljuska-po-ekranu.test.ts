import { describe, expect, it } from "vitest";

import { PAGES } from "../routes";
import { SCREEN_FRAMES, frameOf, isNarrow, keepsWindowScale, withoutShell } from "./ljuska-po-ekranu";

describe("frame per screen (prototype shell: side | none, narrow)", () => {
  it("names only routes the app has", () => {
    const known = new Set(PAGES.map((page) => page.path));
    for (const frame of SCREEN_FRAMES) expect(known.has(frame.path) || frame.path === "/nastavnik", frame.path).toBe(true);
  });

  it("leaves the shell out only where the prototype says none and the page draws its own frame", () => {
    expect(withoutShell("/rad/abc", "student")).toBe(true);
    expect(withoutShell("/rad/abc/nastavnik", "student")).toBe(true);
    expect(withoutShell("/rad/abc/nastavnik", "teacher")).toBe(false);
    // VIZ-S4b: the four steps of the submission (S-30, S-31, S-32) are the whole window, as in the prototype.
    for (const step of ["", "/izjava", "/pregled", "/slanje", "/potvrda"]) expect(withoutShell(`/rad/abc/predaja${step}`, "student"), step).toBe(true);
    expect(withoutShell("/rad/abc/predaja/pregled", "teacher")).toBe(false);
    expect(withoutShell("/zadaci", "student")).toBe(false);
    expect(withoutShell("/nastavnik/rad/5", "teacher")).toBe(false);
    expect(withoutShell("/rad/abc", null)).toBe(false);
  });

  it("marks the narrow screens of both prototypes", () => {
    expect(isNarrow("/upis", "student")).toBe(true);
    expect(isNarrow("/zadatak/7", "student")).toBe(true);
    expect(isNarrow("/nastavnik/zadatak/novi", "teacher")).toBe(true);
    expect(isNarrow("/nastavnik/zadatak/3/produljenje", "teacher")).toBe(true);
    expect(isNarrow("/zadaci", "student")).toBe(false);
    expect(frameOf("/zadaci/dnevnik-prakse", "student")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/zadaci/gradivo-kodiranja", "student")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/zadaci/upitnici", "student")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/zadaci/rokovi-kalendar", "student")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/zadaci/kodiranje-izvoz", "student")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/nastavnik/upitnici/[questionnaireId]/izvoz", "teacher")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/zadaci/kodiranje", "student")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/zadatak/a1/tim", "student")).toMatchObject({ shell: "side", narrow: true });
    expect(frameOf("/zadatak/a1/recenzija", "student")).toMatchObject({ shell: "side", narrow: true });
    expect(frameOf("/zadatak/a1/recenzija/primljene", "student")).toMatchObject({ shell: "side", narrow: true });
    expect(frameOf("/zadatak/a1/recenzija/rad/t1", "student")).toMatchObject({ shell: "side", narrow: true });
    expect(frameOf("/nastavnik/zadatak/a1/timovi", "teacher")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/nastavnik/zadatak/a1/recenzija", "teacher")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/nastavnik/zadatak/a1/testovi", "teacher")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/nastavnik/mentorstva/dnevnik-prakse", "teacher")).toMatchObject({ shell: "side", narrow: false });
    expect(frameOf("/nema", "student")).toBeNull();
  });
});

describe("routes that keep the window's scale (DIZ-TECNA-LJESTVICA)", () => {
  it("keeps every work route at scale 1 until the editor takes the scale (ED-TECNA-LJESTVICA)", () => {
    const work = PAGES.map((page) => page.path).filter((path) => path.split("/").includes("rad"));
    expect(work.length).toBeGreaterThan(10);
    for (const path of work) expect(keepsWindowScale(path.replace(/\[[^\]]+\]/g, "x1")), path).toBe(true);
    expect(keepsWindowScale("/nastavnik/rad/5/reprodukcija")).toBe(true);
    expect(keepsWindowScale("/zadatak/a1/recenzija/rad/t1")).toBe(true);
    expect(keepsWindowScale("/nastavnik/zadatak/a1/rad/d1/jezik")).toBe(true);
  });

  it("scales the other pages", () => {
    for (const path of ["/zadaci", "/zadaci/radovi", "/nastavnik", "/nastavnik/kolegiji/c1", "/profil", "/aktivne-sesije"]) expect(keepsWindowScale(path), path).toBe(false);
  });
});
