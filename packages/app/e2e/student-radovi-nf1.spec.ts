// WEB-NF1-RADOVI (NF-1 P-5, P-6, P-7, P-13): the views by state, the submission time, the history of an
// extended deadline and the one primary button of the chosen work on "Moji radovi". Every person, course and
// identifier here is invented; the server is faked per test.
import AxeBuilder from "@axe-core/playwright";
import { setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d31";
const A_WORK = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e631";
const A_SENT = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e632";
const A_NOTICE = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e633";
const A_EXT = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e634";

async function axe(page: Page) {
  // The rows fade in after every opening; text half faded is not the colour the student reads.
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations).toEqual([]);
}

/** A student with a started work, a submitted one, a notice not yet confirmed and an extended deadline. */
let submissionCalls = 0;

async function student(page: Page, work: Record<string, unknown>[], history: { status: number; json?: unknown } = { status: 200, json: { extensions: [] } },
  submissions: Record<string, unknown>[] | null = [{ assignmentId: A_SENT, submittedAt: "2026-10-30T09:15:00.123456Z", afterDeadline: false }]) {
  const asked: string[] = [];
  submissionCalls = 0;
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij medija", academicYear: "2026/2027", assignments: [
      { id: A_WORK, title: "Esej o oglednom gradu", dueAt: "2099-12-30T10:00:00.000Z", noticeFirst: false },
      { id: A_SENT, title: "Sažetak oglednog članka", dueAt: "2026-11-01T10:00:00.000Z", noticeFirst: false },
      { id: A_NOTICE, title: "Izlaganje o oglednom selu", dueAt: "2099-12-31T10:00:00.000Z", noticeFirst: true },
      { id: A_EXT, title: "Osvrt na ogledni film", dueAt: "2026-11-02T10:00:00.000Z", noticeFirst: false, extendedDueAt: "2099-12-29T10:00:00.000Z" },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: work } }));
  await page.route("**/api/v1/student/assignment-submissions", (route) => { submissionCalls += 1; return submissions === null ? route.fulfill({ status: 503, json: { error: "unavailable" } }) : route.fulfill({ json: { assignments: submissions } }); });
  await page.route("**/api/v1/student/assignments/*/deadline-extensions", (route) => {
    asked.push(new URL(route.request().url()).pathname);
    return route.fulfill(history.json === undefined ? { status: history.status } : { status: history.status, json: history.json });
  });
  return asked;
}

const STATES = [
  { assignmentId: A_WORK, workState: "in_progress" },
  { assignmentId: A_SENT, workState: "submitted" },
  { assignmentId: A_NOTICE, workState: "not_started" },
  { assignmentId: A_EXT, workState: "not_started" },
];
const HISTORY = { extensions: [{ id: "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e6a1", scope: "one", previousDueAt: "2026-11-02T10:00:00.000Z",
  dueAt: "2099-12-29T10:00:00.000Z", reasonId: "technical", createdAt: "2026-11-01T10:00:00.000Z" }] };

const LISTS = /^(Za predati|Čeka potvrdu uputa|Predano|Rok prošao)$/;
const rowsOf = (page: Page) => page.getByRole("list", { name: LISTS }).getByRole("listitem");
/** The row in the list; on a phone the chosen work opens inside it, so its button is asked for. */
const rowOf = (page: Page, title: string) => rowsOf(page).locator(":scope > button[aria-expanded]").filter({ hasText: title });
/** Chooses the work and gives its panel. */
async function choose(page: Page, title: string) {
  const row = rowOf(page, title);
  if (await row.getAttribute("aria-expanded") !== "true") await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  return page.getByRole("region", { name: "Odabrani rad" });
}

for (const width of [390, 1280]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`P-5, P-6, P-7, P-13: views, time, history and one button for the chosen work (${width} px, ${colorScheme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const asked = await student(page, STATES, { status: 200, json: HISTORY });
      await page.goto("/aplikacija/student/moji-radovi");
      // The works sit in groups by state.
      const rows = rowsOf(page);
      await expect(rows).toHaveCount(4);
      await setTheme(page, colorScheme);

      // P-7: only the extended assignment is asked for; the chosen work tells the previous deadline, reason and scope.
      const ext = await choose(page, "Osvrt na ogledni film");
      await expect(ext.getByText("Produljeni rok", { exact: true })).toBeVisible();
      await expect(ext.getByText("Prethodni rok: 2. studenoga 2026. u 11:00. Razlog: tehnički razlog. Vrijedi za samo Vas.")).toBeVisible();
      expect(asked).toEqual([`/api/v1/student/assignments/${A_EXT}/deadline-extensions`]);

      // P-13: one primary button for the chosen work, named with its title and described by its deadline.
      const open = ext.getByRole("link", { name: "Započni rad: Osvrt na ogledni film" });
      await expect(open).toHaveCount(1);
      await expect(open).toHaveAccessibleDescription(/29\. 12\./);
      await settle(page);
      const box = await open.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);

      // P-6: the time comes from student.assignment-submissions.get (one call for the list), not guessed.
      const sent = await choose(page, "Sažetak oglednog članka");
      await expect(sent.locator("dd").filter({ hasText: "30. listopada 2026. u 10:15" })).toBeVisible();
      await expect(sent.getByText("nakon roka")).toHaveCount(0);
      expect(submissionCalls).toBe(1);

      // P-5: the views narrow the list; the display choices wait behind one button.
      await expect(page.getByRole("searchbox", { name: "Traži radove" })).toBeVisible();
      const display = page.locator('[aria-controls="radovi-prikaz"]');
      const choices = page.getByRole("group", { name: "Prikaz popisa" });
      await expect(choices).toBeHidden();
      await display.click();
      await expect(choices).toBeVisible();
      await expect(choices.getByLabel("Akademska godina")).toBeVisible();
      await axe(page);
      await display.click();
      await expect(choices).toBeHidden();
      const views = page.getByRole("group", { name: "Radovi po stanju" });
      await views.getByRole("button", { name: /^Predano/ }).click();
      await expect(views.getByRole("button", { name: /^Predano/ })).toHaveAttribute("aria-pressed", "true");
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText("Sažetak oglednog članka");
      await axe(page);

      await page.goto("/aplikacija/student/moji-radovi?stanje=zapredati");
      await expect(rows).toHaveCount(2);
      await page.goto("/aplikacija/student/moji-radovi?stanje=obavijest");
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText("Izlaganje o oglednom selu");
      await page.goto("/aplikacija/student/moji-radovi?stanje=nesto");
      await expect(rows).toHaveCount(4);
      await setTheme(page, colorScheme);
      await axe(page);
    });
  }
}

test("P-5: no match in a view says so, and the reset clears it", async ({ page }) => {
  await student(page, STATES.map((s) => (s.assignmentId === A_SENT ? { ...s, workState: "in_progress" } : s)));
  await page.goto("/aplikacija/student/moji-radovi?stanje=predano");
  await expect(page.getByText("Nijedan rad ne odgovara odabiru.")).toBeVisible();
  await page.getByRole("button", { name: /^Poništi odabir/ }).click();
  await expect(rowsOf(page)).toHaveCount(4);
});

test("P-7: a history that cannot be read leaves the work with 'Produljeni rok' alone", async ({ page }) => {
  await student(page, STATES, { status: 503 });
  await page.goto("/aplikacija/student/moji-radovi");
  const ext = await choose(page, "Osvrt na ogledni film");
  await expect(ext.getByText("Produljeni rok", { exact: true })).toBeVisible();
  await expect(ext.getByText(/Prethodni rok/)).toHaveCount(0);
});

test("P-6: a submission after the deadline says so, and an unreadable answer leaves Predano alone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await student(page, STATES, undefined, [{ assignmentId: A_SENT, submittedAt: "2026-11-02T09:15:00.000000Z", afterDeadline: true }]);
  await page.goto("/aplikacija/student/moji-radovi");
  const sent = await choose(page, "Sažetak oglednog članka");
  await expect(sent.locator("dd").filter({ hasText: "2. studenoga 2026. u 10:15, nakon roka" })).toBeVisible();
  await axe(page);

  await student(page, STATES, undefined, null);
  await page.goto("/aplikacija/student/moji-radovi");
  await expect(rowOf(page, "Sažetak oglednog članka")).toContainText("Predano");
  const alone = await choose(page, "Sažetak oglednog članka");
  await expect(alone.getByRole("link", { name: "Otvori potvrdu: Sažetak oglednog članka" })).toBeVisible();
  await expect(alone.getByText(/2\. studenoga 2026\. u 10:15/)).toHaveCount(0);
});
