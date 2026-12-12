import assert from "node:assert/strict";
import { test } from "node:test";

import { pairScreens } from "./ekrani.ts";

const s = (name: string, path = `/${name}`) => ({ name, path });

test("a screen already on the a11y list is not taken again from EXTRA (ED-60)", () => {
  const out = pairScreens([s("a"), s("nastavnik: usporedba verzija", "/a11y")], [s("nastavnik: usporedba verzija", "/extra"), s("b")]);
  assert.deepEqual(out.map((x) => x.name), ["a", "nastavnik: usporedba verzija", "b"]);
  assert.equal(out[1]?.path, "/a11y");
});

test("every name of a pass is unique", () => {
  const out = pairScreens([s("a"), s("b")], [s("b"), s("c"), s("a")]);
  assert.equal(new Set(out.map((x) => x.name)).size, out.length);
});

import { citajEkrane, rucnaImenaEkrana, zahvaceniEkrani, type Zaslon } from "./ekrani.ts";

const Z = (name: string, path: string, role: string | null): Zaslon => ({ name, path, role });
const SVE = [
  Z("prijava", "/prijava", null), Z("o aplikaciji", "/o-aplikaciji", null),
  Z("student: moji kolegiji", "/student/moji-kolegiji", "student"), Z("student: upis kodom", "/student/upis-u-kolegij", "student"),
  Z("student: moji radovi", "/student/moji-radovi", "student"), Z("student: moji zadaci", "/student/moji-zadaci", "student"),
  Z("nastavnik: Merlin", "/nastavnik/zadatak/${A}/merlin", "teacher"), Z("nastavnik: kolegiji", "/nastavnik/moji-kolegiji", "teacher"),
  Z("administrator: ustanova", "/ustanova/pregled", "institution_admin"),
];
const imena = (o: { ekrani: readonly { name: string }[] }) => o.ekrani.map((e) => e.name);
const SVIM = new Set(SVE.map((e) => e.name));

test("PR-snimke: shared code (ui, shell, translations) touches every screen", () => {
  for (const f of [
    "packages/ui/src/Button/Button.module.css", "packages/app/src/host/shell/Nav.tsx", "locales/hr.ts",
    "packages/app/src/i18n/messages.hr.ts", "src/lib/i18n/messages.hr.ts",
  ]) {
    const o = zahvaceniEkrani([f], SVE, SVIM);
    assert.equal(o.razlog, "svi", f);
    assert.equal(o.ekrani.length, SVE.length);
  }
});

test("PR-snimke: an area narrows to the screens of its route, else to its role", () => {
  assert.deepEqual(imena(zahvaceniEkrani(["packages/app/src/host/teacher/merlin/Merlin.tsx"], SVE, SVIM)), ["nastavnik: Merlin"]);
  assert.deepEqual(imena(zahvaceniEkrani(["packages/app/src/host/student/courses/WorksPage.tsx"], SVE, SVIM)), ["student: moji kolegiji", "student: upis kodom", "student: moji radovi"]);
  // an unlisted folder: every screen of the role
  assert.deepEqual(imena(zahvaceniEkrani(["packages/app/src/host/student/home/Home.tsx"], SVE, SVIM)), ["student: moji kolegiji", "student: upis kodom", "student: moji radovi", "student: moji zadaci"]);
  assert.deepEqual(imena(zahvaceniEkrani(["packages/app/src/host/signin/SignIn.module.css"], SVE, SVIM)), ["prijava"]);
});

test("PR-snimke: tests, docs, e2e and workflows touch no screen", () => {
  const o = zahvaceniEkrani([
    "packages/app/src/host/student/home/Home.test.ts", "docs/alati/pr-snimke.md", "packages/app/e2e/viz/ekrani.ts",
    ".github/workflows/viz-usporedba.yml", "packages/app/test-fakes/viz-scenariji.ts",
  ], SVE, SVIM);
  assert.equal(o.razlog, "nema");
  assert.deepEqual(o.ekrani, []);
});

test("PR-snimke: a screen the base lacks is marked novo; the list keeps the order of screens.ts", () => {
  const o = zahvaceniEkrani(["packages/app/src/host/teacher/merlin/a.tsx", "packages/app/src/host/signin/b.tsx"], SVE, new Set(["prijava"]));
  assert.deepEqual(o.ekrani.map((e) => [e.name, e.novo]), [["prijava", false], ["nastavnik: Merlin", true]]);
});

test("PR-snimke: a JSON override preserves full screen names containing commas", () => {
  assert.deepEqual(rucnaImenaEkrana('["student: predaja, pregled","prijava"]'), ["student: predaja, pregled", "prijava"]);
  assert.deepEqual(rucnaImenaEkrana(" student: moji zadaci, prijava "), ["student: moji zadaci", "prijava"]);
  assert.deepEqual(rucnaImenaEkrana(""), []);
  assert.throws(() => rucnaImenaEkrana('["prijava",]'), /neispravan JSON/);
  assert.throws(() => rucnaImenaEkrana('["prijava",null]'), /popis nepraznih imena/);
});

test("PR-snimke: screens are read from the text of screens.ts", () => {
  const izvor = 'export const SCREENS = [\n  { name: "prijava", path: "/prijava", role: null },\n  { name: "student: zadatak", path: `/student/zadatak/${A}`, role: "student" },\n];';
  assert.deepEqual(citajEkrane(izvor), [Z("prijava", "/prijava", null), Z("student: zadatak", "/student/zadatak/${A}", "student")]);
});

import { stranicaHtml } from "./prijeposlije.ts";
import { slug } from "./slug.ts";

test("PR-snimke: the page lists every screen with its shots and marks a new one", () => {
  const html = stranicaHtml([
    { name: "student: predaja, pregled", slug: slug("student: predaja, pregled"), novo: false, mjerenja: [{ tema: "light", sirina: 390, prije: true, poslije: true, posto: 1.5 }] },
    { name: "novi <ekran>", slug: "novi-ekran", novo: true, mjerenja: [{ tema: "dark", sirina: 1280, prije: false, poslije: true, posto: null }] },
  ], { baza: "origin/main", grana: "g", razlog: "podrucje", datoteke: ["a/b.tsx"], vrijeme: "2026-11-29" });
  assert.match(html, /prije\/student-predaja-pregled\/light-390\.png/);
  assert.match(html, /razlika\/student-predaja-pregled\/light-390\.png/);
  assert.match(html, /1\.5 %/);
  assert.match(html, /novi &#60;ekran&#62;/);
  assert.match(html, /novi ekran<\/b>/);
  assert.doesNotMatch(html, /razlika\/novi-ekran/);
});
