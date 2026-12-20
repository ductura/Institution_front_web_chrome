// NF-N-IZVOZ-WEB: "Preuzmi CSV" and "Preuzmi Excel" in the overview (per task and per course) and on the
// submissions page, with the personal-data note. The institution server is the fake of the VIZ "puno" scenario;
// a download is the browser's own navigation, which page.route does not answer, so the links are checked by their
// contract paths and by the download event. axe finds nothing blocking. Invented data only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { BLOCKING, settle, WCAG_TAGS } from "./a11y/check";
import { ASSIGNMENT_ID } from "./a11y/fake-server";
import type { Screen } from "./a11y/screens";
import { otvori } from "./viz/otvori";

const OVERVIEW: Screen = { name: "nastavnik: zbirni pregled", path: "/nastavnik/zbirni-pregled", role: "teacher" };
const SUBMISSIONS: Screen = { name: "nastavnik: predaje zadatka", path: `/nastavnik/zadatak/${ASSIGNMENT_ID}/predaje`, role: "teacher" };
const NOTICE = "Datoteka sadrži osobne podatke studenata i čuva se po pravilima fakulteta.";

async function blocking(page: Page) {
  // The theme switch fades colours over 180 ms; measure the settled colours, not a frame mid-fade.
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations.filter((v) => BLOCKING.includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

test("the overview offers CSV and Excel for a task and for a course, and downloads from the contract's paths", async ({ page }) => {
  await otvori(page, OVERVIEW, "puno");
  const courses = page.getByTestId("n17-course-exports");
  await expect(courses).toBeVisible();
  await courses.locator("summary").click();
  await page.getByRole("button", { name: "Proširi sve" }).click();
  await expect(courses.getByText(NOTICE).first()).toBeVisible();
  const courseCsv = courses.getByRole("link", { name: /^Preuzmi CSV: / }).first();
  await expect(courseCsv).toHaveAttribute("href", /\/api\/v1\/teacher\/courses\/[^/]+\/status-export\?format=csv$/);

  const task = page.getByTestId("n17-card").first().getByTestId("n17-export");
  await expect(task.getByText(NOTICE)).toBeVisible();
  const [csv] = await Promise.all([page.waitForEvent("download"), task.getByRole("link", { name: /^Preuzmi CSV: / }).click()]);
  expect(csv.url()).toContain("/status-export?format=csv");
  const [xlsx] = await Promise.all([page.waitForEvent("download"), task.getByRole("link", { name: /^Preuzmi Excel: / }).click()]);
  expect(xlsx.url()).toContain("/status-export?format=xlsx");
  const [course] = await Promise.all([page.waitForEvent("download"), courseCsv.click()]);
  expect(course.url()).toMatch(/\/teacher\/courses\/[^/]+\/status-export\?format=csv$/);
  // Nothing on the page changes by the download: the same links, no new state or colour.
  await expect(task.getByRole("link")).toHaveCount(2);
});

test("the submissions page offers the export of its own assignment with the note", async ({ page }) => {
  await otvori(page, SUBMISSIONS, "puno");
  const group = page.getByRole("group", { name: /^Izvoz stanja predaja: / });
  await expect(group).toBeVisible();
  await expect(page.getByText(NOTICE)).toBeVisible();
  await expect(group.getByRole("link", { name: /^Preuzmi Excel/ })).toHaveAttribute("href", `/api/v1/teacher/assignments/${ASSIGNMENT_ID}/status-export?format=xlsx`);
  const [download] = await Promise.all([page.waitForEvent("download"), group.getByRole("link", { name: /^Preuzmi CSV/ }).click()]);
  expect(download.url()).toContain(`/teacher/assignments/${ASSIGNMENT_ID}/status-export?format=csv`);
});

test("the export links are reachable by keyboard and axe finds nothing blocking in either theme", async ({ page }) => {
  for (const screen of [OVERVIEW, SUBMISSIONS]) {
    await otvori(page, screen, "puno");
    if (screen === OVERVIEW) await page.getByRole("button", { name: "Proširi sve" }).click();
    const first = page.getByRole("link", { name: /^Preuzmi CSV/ }).first();
    await first.focus();
    await expect(first).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: /^Preuzmi Excel/ }).first()).toBeFocused();
    for (const theme of ["dark", "light"]) {
      await page.locator("html").evaluate((html, value) => html.setAttribute("data-theme", value), theme);
      expect(await blocking(page), `${screen.name} ${theme}`).toEqual([]);
    }
  }
});
