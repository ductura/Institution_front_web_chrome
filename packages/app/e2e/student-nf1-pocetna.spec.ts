// WEB-NF1-POCETNA (NF-1 P-2, P-4, P-12): the reminder in the bell names its assignment,
// the home page offers the nearest started work and lists by deadline, and a student
// with several courses and no task sees all of them. Invented people, courses and ids.
import AxeBuilder from "@axe-core/playwright";
import { setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const COURSE_A = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d31";
const COURSE_B = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d32";
const FAR = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e531";
const NEAR = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e532";
const LATER = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e533";
const DONE = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e534";
const REMINDER = "00000000-0000-4000-8000-00000000f201";

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
}

async function session(page: Page, courses: unknown[], states: Array<{ assignmentId: string; workState: string }> = [], notifications: unknown[] = []) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: states } }));
  await page.route("**/api/v1/notifications/questionnaires", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/digest", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/mentorship-opened", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/muted-kinds", (route) => route.fulfill({ json: { kinds: [] } }));
  await page.route("**/api/v1/notifications", (route) => route.fulfill({ json: { notifications, nextBefore: null } }));
}

const task = (id: string, title: string, dueAt: string) => ({ id, title, dueAt, noticeFirst: false });
const NEAR_DUE = new Date(Date.now() + 3 * 86_400_000).toISOString();
const FAR_DUE = new Date(Date.now() + 60 * 86_400_000).toISOString();
const LATER_DUE = new Date(Date.now() + 90 * 86_400_000).toISOString();

for (const width of [390, 1280]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`P-4: continues the nearest started work and lists by deadline (${width} px, ${colorScheme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript(theme => localStorage.setItem("ductura.theme", theme), colorScheme);
      await session(page, [{ id: COURSE_A, name: "Ogledni kolegij medija", assignments: [
        task(FAR, "Esej o dalekom roku", FAR_DUE), task(NEAR, "Sažetak o bliskom roku", NEAR_DUE),
        task(LATER, "Završni ogledni rad", LATER_DUE), task(DONE, "Predani ogledni rad", NEAR_DUE),
      ] }], [
        { assignmentId: FAR, workState: "in_progress" }, { assignmentId: NEAR, workState: "in_progress" },
        { assignmentId: DONE, workState: "submitted" },
      ]);
      // IDE-T8: the server counts the words of two works; the third it cannot count, the submitted one says its receipt.
      await page.route("**/api/v1/student/assignment-progress", (route) => route.fulfill({ json: { assignments: [
        [NEAR, 1240], [FAR, null], [DONE, 900],
      ].map(([assignmentId, wordCount]) => ({ assignmentId, wordCount, lastEditedAt: null, hasFeedback: false, feedbackUnread: false })) } }));
      await page.goto("/aplikacija/student/moji-zadaci");
      const tasks = page.getByRole("region", { name: "Popis zadataka" });
      const chosen = page.getByRole("region", { name: "Odabrani zadatak" });
      // The phone starts with a closed list. Desktop shows the nearest work immediately.
      if (width === 390) {
        const first = tasks.locator("button[id^='mz-']").first();
        await expect(first).toHaveAttribute("id", `mz-${NEAR}`);
        await expect(first).toHaveAttribute("aria-expanded", "false");
        await expect(chosen).toHaveCount(0);
        await first.click();
      }
      await expect(page.locator(`#mz-${NEAR}`)).toHaveAttribute("aria-expanded", "true");
      // On a phone the open row above the panel is its title.
      if (width === 1280) await expect(chosen.getByRole("heading", { level: 2 })).toHaveText("Sažetak o bliskom roku");
      await expect(chosen).toContainText("1.240 riječi");
      await expect(chosen.getByRole("link", { name: "Nastavi pisati: Sažetak o bliskom roku" })).toBeVisible();
      // The config starts a student who has closed the guide, so it does not cover the list here (see below).
      await expect(page.getByRole("dialog")).toHaveCount(0);
      // By deadline, under the time each one falls in; the submitted work is in its own view.
      const rows = tasks.locator("button[id^='mz-']");
      await expect(rows).toHaveText([/Sažetak o bliskom roku/, /Esej o dalekom roku/, /Završni ogledni rad/]);
      await expect(rows.first()).toContainText("Ogledni kolegij medija");
      const views = page.getByRole("group", { name: "Prikaz zadataka" });
      await expect(views.getByRole("button")).toHaveText(["Za predaju3", "Predano1", "Skice0"]);
      // A work the server could not count says nothing of its words.
      await page.locator(`#mz-${FAR}`).click();
      await expect(page.locator(`#mz-${FAR}`)).toHaveAttribute("aria-expanded", "true");
      await expect(chosen.getByRole("link", { name: /: Esej o dalekom roku$/ })).toBeVisible();
      await expect(chosen).not.toContainText(/\d riječ/);
      await views.getByRole("button", { name: /^Predano/ }).click();
      await expect(rows).toHaveText([/Predani ogledni rad/]);
      await setTheme(page, colorScheme);
      await axe(page);
    });
  }
}

test("P-12: with several courses and no task, every course is shown, without a code card (Daniel 6. 12.)", async ({ page }) => {
  await session(page, [
    { id: COURSE_A, name: "Ogledni kolegij A", assignments: [] },
    { id: COURSE_B, name: "Ogledni kolegij B", assignments: [] },
  ]);
  await page.goto("/aplikacija/student/moji-zadaci");
  await expect(page.getByRole("heading", { name: "Ogledni kolegij A" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ogledni kolegij B" })).toBeVisible();
  await expect(page.getByText("U ovom kolegiju zasad nema zadatka.")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Upiši" })).toHaveCount(0);
  await axe(page);
});

test("P-2: a reminder in the bell names the assignment and its deadline; an unknown assignment keeps the plain line", async ({ page }) => {
  await session(page, [{ id: COURSE_A, name: "Ogledni kolegij medija", assignments: [task(NEAR, "Sažetak o bliskom roku", "2099-12-15T22:59:00.000Z")] }], [], [
    { id: REMINDER, kind: "deadline_reminder", targetId: NEAR, createdAt: "2026-11-20T08:00:00.000Z", readAt: null },
    { id: "00000000-0000-4000-8000-00000000f202", kind: "deadline_reminder", targetId: FAR, createdAt: "2026-11-20T07:00:00.000Z", readAt: null },
  ]);
  await page.goto("/aplikacija/student/moji-zadaci");
  await page.getByRole("button", { name: "Obavijesti, nepročitanih: 2" }).click();
  const list = page.getByRole("dialog", { name: "Popis obavijesti" });
  await expect(list.getByRole("link", { name: /Rok za zadatak Sažetak o bliskom roku: 15\.12\.2099\./ })).toHaveAttribute("href", `/aplikacija/student/zadatak/${NEAR}`);
  await expect(list.getByRole("link", { name: /Podsjetnik na rok zadatka/ })).toBeVisible();
  await axe(page);
});

test.describe("first visit", () => {
  // Not the preloaded "closed" student of playwright.config.ts: this one has never seen the guide.
  test.use({ storageState: { cookies: [], origins: [] } });

  // Daniel 5. 12.: the first visit opens the guide (it replaced the inline intro); once closed it stays closed.
  test("the guide opens by itself, and once skipped it stays closed after a reload", async ({ page }) => {
    await session(page, [{ id: COURSE_A, name: "Ogledni kolegij medija", assignments: [task(NEAR, "Sažetak o bliskom roku", NEAR_DUE)] }]);
    await page.goto("/aplikacija/student/moji-zadaci");
    const guide = page.getByRole("dialog", { name: "Ovdje su Vaši zadaci" });
    await expect(guide).toBeVisible();
    await expect(guide.getByText("Kako se snaći")).toBeVisible();
    await guide.getByRole("button", { name: "Preskoči" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("region", { name: "Popis zadataka" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
