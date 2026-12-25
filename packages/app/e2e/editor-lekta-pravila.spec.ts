// WEB-LEKTA-PRAVILA: "Zahtjevi rada" shows the faculty's real rules from the extended format-rules route.
// Invented assignment, invented server. Without the server's answer the window says so and offers to ask again.
import { axe, hiddenFocus, setTheme } from "./a11y/check";

import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c61";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d61";
const SCOPE = "e".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

const BASE = { wordMin: null, wordMax: 3000, minSources: 3, requiredSections: ["Uvod"], citationStyle: "fpzg", font: "Times New Roman", size: 12, spacing: 1.5 };
const FACULTY = {
  profileId: "izmisljeni-fakultet", packageVersion: "1.2.0", citationStyle: "apa",
  rules: [
    { ruleId: "margins", label: "Margine", category: "layout", value: "2,5 cm", status: "verified" },
    { ruleId: "title-page", label: "Naslovnica", category: "layout", value: "obavezna", status: "unverified" },
  ],
};

const HOLDS = { mode: "unit", profileId: null, inForce: { profileId: "fsb-diplomski", source: "faculty", reason: null, confirmed: true, offered: [] }, mayChoose: true, submitted: null };

async function open(page: Page, formatRules: { status?: number; json?: unknown }, works: unknown[] = [HOLDS]) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] } }));
  await page.route(`**/api/v1/student/assignments/${ID}/format-rules/v3`, (route) =>
    formatRules.status ? route.fulfill({ status: formatRules.status, json: {} }) : route.fulfill({ json: formatRules.json }));
  let at = 0;
  await page.route(`**/api/v1/student/assignments/${ID}/work-rules`, (route) => {
    if (route.request().method() === "PUT") { at = Math.min(at + 1, works.length - 1); return route.fulfill({ json: { mode: "other", profileId: "effectus-seminarski" } }); }
    return route.fulfill({ json: works[at] });
  });
  await page.goto(PATH);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  await page.evaluate(() => document.dispatchEvent(new CustomEvent("ductura:editor-dialog", { detail: "rules", cancelable: true })));
  const dialog = page.getByRole("dialog", { name: "Zahtjevi rada" });
  await expect(dialog).toBeVisible();
  return dialog;
}

for (const width of [390, 1280]) {
  test.describe(`WEB-LEKTA-PRAVILA at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("shows font, size, spacing, citation style and marks the unverified rule as a recommendation", async ({ page }) => {
      const dialog = await open(page, { json: { ...BASE, facultyRules: FACULTY } });
      const section = dialog.locator("[data-faculty-rules='ready']");
      for (const [check, label, value] of [["font", "Font", "Times New Roman"], ["font-size", "Veličina slova", "12 pt"], ["line-spacing", "Prored", "1,5"], ["citation-style", "Stil citiranja", "autor-godina (APA)"]] as const) {
        const line = section.locator(`[data-rule-line='${check}']`);
        await expect(line).toContainText(label);
        await expect(line.locator("b")).toHaveText(value);
      }
      await expect(section.locator("[data-rule-status='verified']")).toContainText("Margine");
      await expect(section.locator("[data-recommended]")).toContainText("Preporuka, provjerite");
      await expect(section.locator("[data-recommended]")).toContainText("Naslovnica");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await axe(page, test.info(), `lekta-pravila-${width}-${theme}`);
      }
      expect(await hiddenFocus(page)).toEqual([]);
    });

    test("names no rule when the server gives no package for the rules that hold", async ({ page }) => {
      const dialog = await open(page, { json: BASE });
      await expect(dialog.locator("[data-rules-unavailable] [role=alert]")).toHaveText("Pravila trenutačno nisu dostupna.");
      await expect(dialog.locator("[data-rule-line]")).toHaveCount(0);
      await expect(dialog).not.toContainText("Primjer");
    });

    test("says so on a failed read, offers to ask again and then shows the rules", async ({ page }) => {
      const dialog = await open(page, { status: 503 });
      await expect(dialog).not.toContainText("Pravila potvrđena");
      await expect(dialog).not.toContainText("Nedostupno");
      await expect(dialog.locator("[data-rules-unavailable] [role=alert]")).toHaveText("Pravila trenutačno nisu dostupna.");
      await expect(dialog).not.toContainText("Primjer");
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await axe(page, test.info(), `pravila-nedostupna-${width}-${theme}`);
      }
      await page.route(`**/api/v1/student/assignments/${ID}/format-rules/v3`, (route) => route.fulfill({ json: { ...BASE, facultyRules: FACULTY } }));
      await dialog.getByRole("button", { name: "Pokušaj ponovno" }).click();
      await expect(dialog.locator("[data-rule-line='font']")).toContainText("Times New Roman");
      await expect(dialog.locator("[data-rules-unavailable] [role=alert]")).toHaveCount(0);
    });

    // FAK-3 (D-349): an essay has general rules until the student takes the offered ones; nothing invented is shown.
    test("offers an essay the rules for a seminar paper and shows them once taken", async ({ page }) => {
      const offered = ["effectus-seminarski"];
      const dialog = await open(page, { json: BASE }, [
        { mode: "unit", profileId: null, inForce: { profileId: null, source: "none", reason: "offered", confirmed: null, offered }, mayChoose: true, submitted: null },
        { mode: "other", profileId: offered[0], inForce: { profileId: offered[0], source: "student", reason: null, confirmed: false, offered }, mayChoose: true, submitted: null },
      ]);
      const work = dialog.locator("[data-work-rules]");
      await expect(work).toContainText("Opća pravila");
      await expect(work).toContainText("Možete uzeti ponuđena");
      await expect(dialog).not.toContainText("Primjer");
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await axe(page, test.info(), `pravila-rada-${width}-${theme}`);
      }
      // Once the rules are taken, the server sends their values too.
      await page.route(`**/api/v1/student/assignments/${ID}/format-rules/v3`, (route) => route.fulfill({ json: { ...BASE, facultyRules: { ...FACULTY, profileId: offered[0] } } }));
      await work.getByRole("button", { name: "Seminarski rad" }).click();
      await expect(work).toContainText("Pravila koja ste sami odabrali");
      await expect(work).toContainText("EFFECTUS");
      await expect(dialog.getByRole("status").last()).toContainText("Tekst rada ostaje isti");
      await work.getByRole("button", { name: "Pravila drugog fakulteta" }).click();
      const other = page.getByRole("dialog", { name: "Pravila drugog fakulteta" });
      await other.getByRole("searchbox", { name: "Traži fakultet" }).fill("politickih");
      await expect(other.getByRole("heading", { name: "Fakultet političkih znanosti" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(await hiddenFocus(page)).toEqual([]);
    });
  });
}
