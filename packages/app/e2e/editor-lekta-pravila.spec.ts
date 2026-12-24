// WEB-LEKTA-PRAVILA: "Zahtjevi rada" shows the faculty's real rules from the extended format-rules route.
// Invented assignment, invented server; a null package stays "još nije dostupno".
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

async function open(page: Page, formatRules: { status?: number; json?: unknown }) {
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

    test("keeps the honest 'još nije dostupno' state when the server gives no package", async ({ page }) => {
      const dialog = await open(page, { json: BASE });
      await expect(dialog.locator("[data-faculty-rules='unavailable']")).toContainText("još nisu dostupna");
      await expect(dialog.locator("[data-recommended]")).toHaveCount(0);
    });

    test("says it is not available on a failed read, not that there are no rules", async ({ page }) => {
      const dialog = await open(page, { status: 503 });
      await expect(dialog.locator("[data-faculty-rules='unavailable']")).toBeVisible();
    });
  });
}
