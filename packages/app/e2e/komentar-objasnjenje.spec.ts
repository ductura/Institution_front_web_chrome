// ED-POB-181: a frequent mentor comment opens with what it asks for and two questions; invented data.
import { setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c52";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d42";
const SCOPE = "d".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;
const SHOTS = process.env.SHOTS === "1" ? "../../docs/snimke/komentar-objasnjenje" : null;

async function open(page: Page, workState: "not_started" | "in_progress" = "in_progress") {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { roles: ["student"], displayName: null, institution: { slug: "demo", displayName: "Ogledni fakultet" },
      journalScope: SCOPE, sessionTag: "e".repeat(64) },
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState }] },
  }));
  const newWork = workState === "not_started";
  if (newWork) {
    await page.route(`**/api/v1/assignments/${ID}/start`, (route) => {
      workState = "in_progress";
      return route.fulfill({ json: { workId: "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", rulesVersion: 3, language: "hr" } });
    });
  }
  await page.goto(PATH);
  if (newWork) await page.getByRole("button", { name: /^Započni rad/ }).click();
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

for (const width of [1440, 820, 390]) {
  test(`explanation beside a frequent comment at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    const threadId = "00000000-0000-4000-8000-000000000001";
    await page.route("**/api/v1/comments/list", (route) => route.fulfill({ json: { comments: [
      { threadId, commentId: threadId, position: 1, authorRole: "teacher", isOwn: false, body: "Proširi.", anchor: null,
        state: "open", createdWindow: "2026-11-20T12:00:00.000Z", deletedWindow: null, revision: 1 },
    ] } }));
    await open(page);
    if (width < 600) await page.locator('[data-student-dock=""] [data-dock="mentor"]').click();
    else await page.getByRole("button", { name: "Mentor", exact: true }).click();
    await page.locator("[data-row=plan]").first().click();
    await page.getByRole("dialog", { name: "Plan dorade" }).getByRole("button", { name: /Otvori zajednički plan/ }).click();
    const plan = page.getByRole("region", { name: "Odgovori na komentare" });
    const item = plan.getByRole("button", { name: /Proširi/ });
    await item.focus();
    await page.keyboard.press("Enter");
    const note = plan.getByRole("note", { name: "Što se traži" });
    await expect(note.getByRole("listitem")).toHaveCount(2);
    if (SHOTS) {
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await note.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${SHOTS}/${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
      }
    }
  });
}
