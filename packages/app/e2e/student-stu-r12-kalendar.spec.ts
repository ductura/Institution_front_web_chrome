// F4-STU-R12 (NF-1 P-14, INVENTAR E-2f, R-49): "Dodaj rokove u kalendar" saves ductura-rokovi.ics
// made in the browser, with the open deadlines only; with every task submitted the button says there is nothing
// to export. No request leaves for the file. Since Daniel 4. 12. it is its own page in the rail's "Ostalo"
// (/zadaci/rokovi-kalendar), no longer under the home's list. Invented people, courses and ids.
import { readFile } from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d41";
const OPEN = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e541";
const STARTED = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e542";
const DONE = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e543";

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
}

async function session(page: Page, assignments: unknown[], states: Array<{ assignmentId: string; workState: string }>) {
  const seen: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/api/")) seen.push(new URL(request.url()).pathname); });
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses: [{ id: COURSE, name: "Ogledni kolegij, medija", assignments }] } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: states } }));
  await page.route("**/api/v1/notifications/questionnaires", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/digest", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/mentorship-opened", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/muted-kinds", (route) => route.fulfill({ json: { kinds: [] } }));
  await page.route("**/api/v1/notifications", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  return seen;
}

const task = (id: string, title: string, dueAt: string) => ({ id, title, dueAt, noticeFirst: false });

test("P-14: the open deadlines go to a calendar file made in the browser", async ({ page }) => {
  const seen = await session(page, [
    task(OPEN, "Esej o oglednom vrtu", "2099-12-15T22:59:00.000Z"),
    task(STARTED, "Sažetak; drugi dio", "2099-12-20T10:00:00.000Z"),
    task(DONE, "Predani ogledni rad", "2099-12-01T22:59:00.000Z"),
  ], [{ assignmentId: STARTED, workState: "in_progress" }, { assignmentId: DONE, workState: "submitted" }]);
  await page.goto("/aplikacija/student/rokovi-u-kalendar");
  await expect(page.getByRole("heading", { level: 1, name: "Rokovi u kalendar" })).toBeVisible();
  const button = page.getByRole("button", { name: "Dodaj rokove u kalendar" });
  await expect(button).toBeVisible();
  await expect(button).toHaveAccessibleDescription(/2 roka.*nastaje u Vašem pregledniku i ne šalje se poslužitelju/);
  await axe(page);
  const before = seen.length;
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  expect(download.suggestedFilename()).toBe("ductura-rokovi.ics");
  await expect(page.getByRole("status").filter({ hasText: "Datoteka za preuzimanje je pripremljena (2)." })).toBeVisible();
  expect(seen.slice(before)).toEqual([]);
  const text = await readFile(await download.path(), "utf8");
  expect(text).toContain("BEGIN:VCALENDAR\r\n");
  expect(text).toContain("DTSTART:20991215T225900Z");
  expect(text).toContain("SUMMARY:Rok: Esej o oglednom vrtu (Ogledni kolegij\\, medija)");
  expect(text).toContain("SUMMARY:Rok: Sažetak\\; drugi dio (Ogledni kolegij\\, medija)");
  expect(text).not.toContain("Predani ogledni rad");
  expect(text).not.toContain("Iva");
  await axe(page);
});

test("P-14: with every task submitted the button says there is nothing to export", async ({ page }) => {
  await session(page, [task(DONE, "Predani ogledni rad", "2099-12-01T22:59:00.000Z")], [{ assignmentId: DONE, workState: "submitted" }]);
  await page.goto("/aplikacija/student/rokovi-u-kalendar");
  const button = page.getByRole("button", { name: "Dodaj rokove u kalendar" });
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(button).toHaveAccessibleDescription("Nema rokova za izvoz: svi zadaci su predani.");
  let downloaded = false;
  page.on("download", () => { downloaded = true; });
  // aria-disabled keeps the button focusable, so Playwright's click would wait for it to be enabled; a keyboard
  // user reaches it and presses Enter, which is what this checks.
  await button.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Nema rokova za izvoz." })).toBeVisible();
  expect(downloaded).toBe(false);
  await axe(page);
});

test("P-14: skip empty weeks from calendar export on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.clock.setFixedTime(new Date("2026-11-02T10:00:00Z"));
  await session(page, [task(OPEN, "Ogledni esej", "2027-01-03T23:15:00.000Z")], [{ assignmentId: OPEN, workState: "in_progress" }]);
  await page.goto("/aplikacija/student/rokovi-u-kalendar");
  await page.getByRole("main").getByRole("link", { name: "Otvori Moj tjedan" }).click();
  const jump = page.getByRole("button", { name: "Preskoči na 4. siječnja 2027." });
  await expect(jump).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await jump.click();
  await expect(page.getByRole("link", { name: "Ogledni esej", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Kalendar", exact: true }).click();
  await expect(page.locator('button[aria-controls="month-agenda"][aria-pressed="true"]')).toHaveAccessibleName(/4\. siječnja 2027/);
});
