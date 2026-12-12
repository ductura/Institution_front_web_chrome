// ED-CIJELI: "Prvi koraci" is in the Prikaz menu (last row, hint "kratak uvod") and opens the guide from there, also
// after the first-visit notice was skipped; focus lands on its heading, Esc closes it. Invented assignment, invented server.
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";

const ID = "4d5e6f7a-8b9c-4dad-9e1f-2a3b4c5d6e84";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d84";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function open(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { role: "student", institution: { displayName: "Izmišljeni fakultet" }, journalScope: "e".repeat(64), sessionTag: "izmisljena-oznaka-prijave-ed84" },
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Izmišljeni kolegij", assignments: [
      { id: ID, title: "Izmišljeni seminar o starim mlinovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.goto(PATH);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
}

// The guide asked for is a modal dialog (prototype #dlg); the notice beside the sheet stays a region.
const guide = (page: Page) => page.getByRole("dialog", { name: "Prvi koraci" }).or(page.getByRole("region", { name: "Prvi koraci" }));

test.use({ viewport: { width: 1280, height: 900 } });

test("Prikaz offers 'Prvi koraci' with its hint and opens the guide on its heading", async ({ page }) => {
  await open(page);
  await skipGuide(page);
  await expect(guide(page)).toHaveCount(0);

  await clickBarTool(page, "view", /^Prikaz ›/u);
  const item = page.getByRole("menuitem", { name: /^Prvi koraci/ });
  await expect(item).toBeVisible();
  await expect(item).toContainText("kratak uvod");
  await item.click();

  await expect(guide(page)).toBeVisible();
  await expect(guide(page).getByRole("heading", { name: "Navod s @" })).toBeFocused();
  await expect(guide(page)).toContainText("Prvi koraci 1 od 3");
  await guide(page).getByRole("button", { name: "Dalje" }).click();
  await expect(guide(page)).toContainText("Prvi koraci 2 od 3");

  await guide(page).getByRole("heading", { name: "Naredbe s /" }).press("Escape");
  await expect(guide(page)).toHaveCount(0);
  // Seen once, it stays away by itself, but the menu still opens it.
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: /^Prvi koraci/ }).click();
  await expect(guide(page).getByRole("heading", { name: "Navod s @" })).toBeFocused();
});
