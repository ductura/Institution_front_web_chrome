// ED-CIJELI, changed by Daniel 7. 12.: the box "Sadržaj na listu" is drawn like Word's table of contents field, so it opens
// with its heading "Sadržaj" and carries neither the prototype's caption "{vrsta rada}, {ustanova}" (`.tkind`) nor the
// institution, whatever the assignment's work type. Invented assignment, invented server.
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "4d5e6f7a-8b9c-4dad-9e1f-2a3b4c5d6e81";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function server(page: Page, assignment: Record<string, unknown>) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "e".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o starim mlinovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false, ...assignment },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
}

async function showToc(page: Page) {
  await page.goto(PATH);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  // On from the start, as the prototype's `S.toc: true` (app.js).
  const box = page.getByRole("navigation", { name: "Sadržaj na listu" });
  await expect(box).toBeVisible();
  return box;
}

test.use({ viewport: { width: 1280, height: 900 } });

test("the contents on the sheet opens with its heading, with no caption of kind or institution above it", async ({ page }) => {
  await server(page, { workType: "seminar_paper" });
  const box = await showToc(page);
  // The heading is the box's first line, as Word's "TOC Heading".
  const heading = box.getByRole("heading", { name: "Sadržaj" });
  await expect(heading).toBeVisible();
  expect(await box.evaluate((element) => element.firstElementChild?.tagName)).toBe("H2");
  await expect(box).not.toContainText("Seminarski rad");
  await expect(box).not.toContainText("Ogledni fakultet");
});

test("another kind is not named on the sheet either", async ({ page }) => {
  await server(page, { workType: "bachelor_thesis" });
  const box = await showToc(page);
  await expect(box.getByRole("heading", { name: "Sadržaj" })).toBeVisible();
  await expect(box).not.toContainText("Završni rad");
  await expect(box).not.toContainText("Ogledni fakultet");
});

test("a work without a kind does not show the institution alone", async ({ page }) => {
  await server(page, {});
  const box = await showToc(page);
  await expect(box.getByRole("heading", { name: "Sadržaj" })).toBeVisible();
  await expect(box).not.toContainText("Ogledni fakultet");
});