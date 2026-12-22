// NF-A-IZVJESCE-DEKANAT-WEB: /ustanova/izvjesce-za-dekanat over a fake institution server (page.route).
// The aggregate tables with the "<5" and "x" cells and their legend, the academic year filter, the server's CSV of
// the same filter, and a 503 that shows no table. Invented data only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = me({ roles: ["institution_admin"], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } });
const REPORT = {
  minimumGroup: 5,
  academicYears: [
    { academicYear: "2026/2027", works: 12, submitted: "<5", defended: null, courses: 7, activeAssignments: 5 },
    { academicYear: "2025/2026", works: 40, submitted: 30, defended: 22, courses: 9, activeAssignments: 6 },
  ],
  workTypes: [{ workType: "bachelor_thesis", works: 8, submitted: "<5", defended: null }],
  stages: [{ stage: "defended", works: 5 }],
  examTerms: [{ name: "Ogledni zimski rok", startsOn: "2027-02-01", works: "<5", defended: 6 }],
};
const UNAVAILABLE = { error: "unavailable", code: "unavailable", messageKey: "errors.unavailable", status: 503 };

async function fakeServer(page: Page, seen: string[], down = false) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/institution/thesis-overview/report/csv*", (route) => {
    seen.push(new URL(route.request().url()).search);
    return route.fulfill({ status: 200, contentType: "text/csv; charset=utf-8", body: "godina,radovi\n2025/2026,40\n" });
  });
  await page.route("**/api/v1/institution/thesis-overview/report?*", (route) => down ? route.fulfill({ status: 503, json: UNAVAILABLE }) : route.fulfill({ json: REPORT }));
  await page.route("**/api/v1/institution/thesis-overview/report", (route) => down ? route.fulfill({ status: 503, json: UNAVAILABLE }) : route.fulfill({ json: REPORT }));
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");

test("main flow: tables with the legend, filter by year, download the CSV of the same filter, no axe findings", async ({ page }) => {
  const csv: string[] = [];
  await fakeServer(page, csv);
  await page.goto("/aplikacija/ustanova/izvjesce-za-dekanat");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Izvješće za dekanat");
  const years = page.getByRole("table", { name: "Radovi po akademskoj godini" });
  await expect(years.getByRole("row", { name: /2026\/2027/ })).toContainText("<5");
  await expect(years.getByRole("row", { name: /2026\/2027/ })).toContainText("x");
  await expect(page.getByText("<5: u skupini je manje od 5 radova", { exact: false })).toBeVisible();
  expect(await serious(page)).toEqual([]);

  await page.getByLabel("Akademska godina").selectOption("2025/2026");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Izvješće za dekanat");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Preuzmi CSV" }).click();
  expect((await download).suggestedFilename()).toBe("izvjesce-za-dekanat-2025-2026.csv");
  expect(csv).toEqual(["?academicYear=2025%2F2026"]);
  await expect(page.getByText("Datoteka je preuzeta.")).toBeVisible();
});

test("a 503 shows no table and no download", async ({ page }) => {
  await fakeServer(page, [], true);
  await page.goto("/aplikacija/ustanova/izvjesce-za-dekanat");
  await expect(page.getByText("Izvješće trenutačno nije dostupno")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Preuzmi CSV" })).toHaveCount(0);
  expect(await serious(page)).toEqual([]);
});
