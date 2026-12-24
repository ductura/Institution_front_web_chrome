// WEB-ROK-V2: the faculty's exam periods v2 in „Rokovi” (student) and the entry form (administrator), at 1440 and
// 400 px, in both themes. Invented server and data; the periods are the spec's own examples.
import AxeBuilder from "@axe-core/playwright";
import { setTheme } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c37";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d37";
const SCOPE = "d".repeat(64);
const TAG = "f".repeat(64);
const SOURCE = "https://izmisljeni-fakultet.example.invalid/ispiti";
const PROOF = process.env.ROK_PROOF_DIR;

const window = (name: string, startsOn: string, endsOn: string, state: "current" | "upcoming") => ({ name, startsOn, endsOn, state, sourceUrl: SOURCE, scopeNote: null });
const PRIMARY = {
  name: "Zimski ispitni predrok", startsOn: "2027-01-18", endsOn: "2027-01-22", kind: "preterm", state: "current", sourceUrl: SOURCE,
  scopeNote: "Vrijedi za zimski semestar.", writtenWindows: [window("Pisani termin 1", "2027-01-20", "2027-01-20", "current"), window("Pisani termin 2", "2027-01-22", "2027-01-22", "upcoming")],
};
const LEGACY = { name: "Stari zapis", startsOn: "2027-02-01", endsOn: null, kind: null, state: "upcoming", sourceUrl: SOURCE, scopeNote: null, writtenWindows: [] };

async function student(page: Page, terms: unknown | number) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }) }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [{ id: ID, title: "Ogledni seminar", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false }] }] } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] } }));
  await page.route("**/api/v1/institution/faculty-exam-terms-v2/student", (route) => typeof terms === "number" ? route.fulfill({ status: terms, json: { error: "x", code: "x" } }) : route.fulfill({ json: terms }));
}
const axe = async (page: Page, within: string) => {
  const results = await new AxeBuilder({ page }).include(within).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
};

async function openDeadlines(page: Page, width: number) {
  // The phone opens the rail as a drawer, and its row "Struktura rada" opens the structure window with the sections. On desktop they sit in the rail.
  if (width === 400) {
    await page.getByRole("button", { name: "Sadržaj i alati" }).click();
    await page.getByRole("dialog", { name: "Struktura rada" }).getByRole("button", { name: "Struktura rada", exact: true }).click();
    // The sample work's structure window holds the sections as disclosures; Rokovi is one of them.
    await page.locator('details[data-rail-section="deadlines"] > summary', { hasText: /^Rokovi/ }).click();
    return;
  }
  const structure = page.locator('details[data-rail-group="structure"]');
  await structure.locator("> summary").click();
  await structure.locator('details[data-rail-section="deadlines"] > summary', { hasText: /^Rokovi$/ }).click();
}

for (const width of [1440, 400]) for (const colorScheme of ["light", "dark"] as const) {
  test(`student: ispitni rok u Rokovima, ${width} px, ${colorScheme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await student(page, { primary: PRIMARY, alsoCurrent: [LEGACY] });
    await page.goto(`/aplikacija/student/radni-prostor/${ID}`);
    await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await openDeadlines(page, width);
    const block = page.locator("[data-faculty-exam-terms]");
    await expect(block).toContainText("Zimski ispitni predrok, 18.–22. 1. 2027.");
    await expect(block).toContainText("U tijeku");
    await setTheme(page, colorScheme);
    await expect(block).toContainText("Pisani termin 1, 20. 1. 2027.");
    await expect(block).toContainText("Stari zapis, od 1. 2. 2027.; završetak nije evidentiran");
    await expect(block.getByRole("link", { name: "Izvor: Zimski ispitni predrok" })).toHaveAttribute("href", SOURCE);
    // The exam period is set apart from the submission deadline, which stays as it was.
    await expect(block).toContainText("Ispitni rok nije rok predaje rada.");
    await expect(page.locator("p[data-due]").filter({ hasText: "Rok predaje" })).toContainText("15. 12. 2099., 23:59");
    await axe(page, "[data-faculty-exam-terms]");
    if (PROOF) await block.screenshot({ path: `${PROOF}/student-${width}-${colorScheme}.png` });
  });
}

test("student: nedostupan odgovor se kaže kao nedostupan, ne kao prazno", async ({ page }) => {
  // A computer's width with the rail as a column (ED-STUD-LIST-VELICINA: the rail is a drawer up to 1410 px).
  await page.setViewportSize({ width: 1440, height: 1000 });
  await student(page, 503);
  await page.goto(`/aplikacija/student/radni-prostor/${ID}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await openDeadlines(page, 1440);
  await expect(page.locator("[data-faculty-exam-terms]")).toContainText("Ispitni rokovi nisu dostupni.");
  await expect(page.locator("[data-faculty-exam-terms]")).not.toContainText("Nema ispitnog roka");
});

for (const width of [1440, 400]) for (const colorScheme of ["light", "dark"] as const) {
  test(`administrator: unos ispitnog roka s krajem i vrstom, ${width} px, ${colorScheme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1200 });
    const posts: unknown[] = [];
    await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({ roles: ["institution_admin"], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }) }));
    await page.route("**/api/v1/institution/faculty-rules", (route) => route.fulfill({ json: { rules: [] } }));
    await page.route("**/api/v1/institution/origin-thresholds-v2", (route) => route.fulfill({ json: { thresholds: [] } }));
    await page.route("**/api/v1/institution/retention", (route) => route.fulfill({ json: { classes: [] } }));
    await page.route("**/api/v1/institution/thesis-forms", (route) => route.fulfill({ json: { forms: [] } }));
    await page.route("**/api/v1/institution/thesis-settings", (route) => route.fulfill({ json: { mentorConsentRequired: true, changedAt: "2026-10-03T10:00:00.000Z" } }));
    await page.route("**/api/v1/institution/faculty-exam-terms-v2", (route) => {
      if (route.request().method() === "POST") { posts.push(JSON.parse(route.request().postData() ?? "{}")); return route.fulfill({ status: 201, json: { termId: "00000000-0000-4000-8000-000000000001" } }); }
      return route.fulfill({ json: { terms: [{ termId: "00000000-0000-4000-8000-000000000002", parentTermId: null, name: "Zimski ispitni rok", startsOn: "2027-02-01", endsOn: "2027-02-26", kind: "regular", granularity: "period", sourceUrl: SOURCE, scopeNote: null, addedAt: "2026-12-01T10:00:00.000Z" }] } });
    });
    await page.goto("/aplikacija/ustanova/postavke-fakulteta");
    const card = page.locator("[data-faculty-exam-term-form]");
    await expect(card).toContainText("Zimski ispitni rok, 1.–26. 2. 2027., Redovni rok");
    await setTheme(page, colorScheme);
    // An inverted range is refused on the page and nothing is sent.
    await card.getByLabel("Naziv").fill("Zimski ispitni predrok");
    await card.getByLabel("Početak").fill("22. 1. 2027.");
    await card.getByLabel("Završetak (uključen)").fill("18. 1. 2027.");
    await card.getByLabel("Vrsta").selectOption("preterm");
    await card.getByLabel("Izvor (https)").fill(SOURCE);
    await card.getByRole("button", { name: "Dodaj ispitni rok" }).click();
    await expect(card).toContainText("Završetak ne smije biti prije početka.");
    expect(posts).toEqual([]);
    await axe(page, "[data-faculty-exam-term-form]");
    if (PROOF) await card.screenshot({ path: `${PROOF}/admin-${width}-${colorScheme}.png` });
    await card.getByLabel("Završetak (uključen)").fill("22. 1. 2027.");
    await card.getByLabel("Početak").fill("18. 1. 2027.");
    await card.getByRole("button", { name: "Dodaj ispitni rok" }).click();
    await expect(card).toContainText("Ispitni rok je upisan.");
    expect(posts).toEqual([{ name: "Zimski ispitni predrok", startsOn: "2027-01-18", endsOn: "2027-01-22", kind: "preterm", sourceUrl: SOURCE, granularity: "period" }]);
  });
}
