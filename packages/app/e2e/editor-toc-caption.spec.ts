// ED-CIJELI: the box "Sadržaj na listu" opens with the caption "{vrsta rada} · {ustanova}" above its heading, as the
// prototype's `.tkind` (features.js; the editor follows the prototype, Daniel 3. 12.). The kind is the assignment's
// work type, the institution is the one of the session; a part that is missing is left out. Invented assignment, invented server.
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";

const ID = "4d5e6f7a-8b9c-4dad-9e1f-2a3b4c5d6e81";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81";
const PATH = `/aplikacija/rad/${ID}`;

async function server(page: Page, assignment: Record<string, unknown>) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { role: "student", institution: { displayName: "Izmišljeni fakultet" }, journalScope: "e".repeat(64), sessionTag: "izmisljena-oznaka-prijave-ed81" },
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Izmišljeni kolegij", assignments: [
      { id: ID, title: "Izmišljeni seminar o starim mlinovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false, ...assignment },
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

test("the contents on the sheet is captioned with the kind of work and the institution", async ({ page }) => {
  await server(page, { workType: "seminar_paper" });
  const box = await showToc(page);
  const caption = box.locator("p").first();
  await expect(caption).toHaveText("Seminarski rad · Izmišljeni fakultet");
  // It stands above the heading "Sadržaj", as the prototype's `.tkind` does.
  const heading = await box.getByRole("heading", { name: "Sadržaj" }).boundingBox();
  const line = await caption.boundingBox();
  expect(line!.y + line!.height).toBeLessThanOrEqual(heading!.y + 1);
});

test("another kind gives its own name; the faculty is not a separate line", async ({ page }) => {
  await server(page, { workType: "bachelor_thesis" });
  const box = await showToc(page);
  await expect(box.getByText("Završni rad · Izmišljeni fakultet", { exact: true })).toBeVisible();
  await expect(box.getByText("Izmišljeni fakultet", { exact: true })).toHaveCount(0);
});

test("a work without a kind shows the institution alone", async ({ page }) => {
  await server(page, {});
  const box = await showToc(page);
  await expect(box.getByText("Izmišljeni fakultet", { exact: true })).toBeVisible();
  await expect(box).not.toContainText("Seminarski rad");
});
