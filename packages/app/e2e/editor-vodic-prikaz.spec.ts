// ED-VODIC: "Vodič" is in the Prikaz menu (last row, hint "obilazak sučelja") and starts the tour from there, also
// after the first-visit tour was skipped; Esc closes it. Invented assignment, invented server.
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "4d5e6f7a-8b9c-4dad-9e1f-2a3b4c5d6e84";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d84";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function open(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "e".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o starim mlinovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.goto(PATH);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
}

const tour = (page: Page) => page.locator('[role="dialog"][aria-labelledby="tour-title"]');

test.use({ viewport: { width: 1280, height: 900 } });

test("Prikaz offers 'Vodič' with its hint and starts the tour on its first step", async ({ page }) => {
  await open(page);
  await skipGuide(page);
  await expect(tour(page)).toHaveCount(0);

  await clickBarTool(page, "view", /^Prikaz ›/u);
  const item = page.getByRole("menuitem", { name: /^Vodič/ });
  await expect(item).toBeVisible();
  await expect(item).toContainText("obilazak sučelja");
  await item.click();

  await expect(tour(page)).toBeVisible();
  await expect(tour(page).getByRole("heading", { name: "Načini rada" })).toBeVisible();
  await expect(tour(page)).toContainText(/1 od \d+/u);
  await tour(page).getByRole("button", { name: "Dalje" }).click();
  await expect(tour(page)).toContainText(/2 od \d+/u);

  await page.keyboard.press("Escape");
  await expect(tour(page)).toHaveCount(0);
  // Seen once, it stays away by itself, but the menu still opens it.
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: /^Vodič/ }).click();
  // EF-219: it goes on from the step it was closed at.
  await expect(tour(page).getByRole("heading", { name: "Stanje spremanja" })).toBeVisible();
  await expect(tour(page)).toContainText(/2 od \d+/u);
});