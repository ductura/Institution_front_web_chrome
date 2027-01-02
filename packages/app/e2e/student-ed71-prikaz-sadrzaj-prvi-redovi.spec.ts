// ED-71: Prikaz, "Sadržaj na listu" puts the table of contents on the sheet above the text and takes it off
// again; "Prvi redovi" opens the right panel's Pregled on its Nacrt. Both are local: nothing is sent.
// Invented assignment, invented server.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { me } from "./fixtures/me";

const ID = "4d5e6f7a-8b9c-4dad-9e1f-2a3b4c5d6e71";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d71";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function server(page: Page) {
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
}

test.use({ viewport: { width: 1280, height: 900 } });

test("ED-71: Sadržaj shows and hides the contents on the sheet, Prvi redovi opens Nacrt", async ({ page }) => {
  await server(page);
  const sent: string[] = [];
  // The empty sheet is seeded asynchronously. The first publication can still be blank.
  // Wait for the template itself before checking that view controls cause no further writes.
  const [initial] = await Promise.all([
    page.waitForResponse(response => {
      const request = response.request();
      if (request.method() !== "PUT" || !new URL(response.url()).pathname.startsWith("/api/v1/live/")) return false;
      const { nodes } = request.postDataJSON() as { nodes: { children?: unknown[] }[] };
      return nodes.some(node => node.children?.length);
    }),
    page.goto(PATH),
  ]);
  expect(initial.status()).toBe(200);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  page.on("request", (request) => { if (request.method() !== "GET" && request.url().includes("/api/")) sent.push(new URL(request.url()).pathname); });

  // On until the person turns it off (the prototype's `S.toc: true`, app.js).
  const box = page.getByRole("navigation", { name: "Sadržaj na listu" });
  await expect(box).toBeVisible();
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: "✓ Sadržaj", exact: true }).click();
  await expect(box).toHaveCount(0);
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: "Sadržaj", exact: true }).click();
  await expect(box).toBeVisible();
  await expect(box.getByRole("heading", { name: "Sadržaj" })).toBeVisible();
  // Drawn like Word's table of contents (Daniel 7. 12.): its lines are the headings, and the prototype's note is gone.
  await expect(box.getByRole("button").first()).toBeVisible();
  await expect(box).not.toContainText("Složeno iz naslova i opisa prikaza.");

  const results = await new AxeBuilder({ page }).include('[data-sheet-toc]').withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);

  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: "✓ Sadržaj", exact: true }).click();
  await expect(box).toHaveCount(0);

  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: "Prvi redovi" }).click();
  await expect(page.getByRole("button", { name: "Nacrt", pressed: true })).toBeVisible();
  // The comments of the open work are read with a POST (collaboration.comments.post, action "list"; the refreshed
  // contract extract now accepts it), which changes nothing: the check is that no view control writes.
  expect(sent.filter((path) => !path.includes("/evidence/") && path !== "/api/v1/comments/list")).toEqual([]);
});
