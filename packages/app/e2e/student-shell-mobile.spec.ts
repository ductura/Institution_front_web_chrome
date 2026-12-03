// STU-R07 / P-13: from 799 to 641 px the bell and "Odjava" are in the top bar without opening "Izbornik"; one button per E-2 row.
// VIZ-MOB-TRAKA-1 (Figma 451:975, Ductus#2059 c.7248314549): at 640 px and below one row of 56 px, the bell stays and
// "Odjava" moves under "⋯" (the button still named "Izbornik").
import { expect, test, type Page } from "./fixtures/test";

const ID = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e5f7";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1f";

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: { role: "student", institution: { displayName: "Izmišljeni fakultet" } } }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Izmišljeni kolegij", assignments: [
      { id: ID, title: "Izmišljeni seminar", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/my-assignments", (route) => route.fulfill({ json: {
    assignments: [{
      assignmentId: ID, title: "Izmišljeni seminar", courseId: COURSE, courseName: "Izmišljeni kolegij",
      opensAt: "2026-01-01T10:00:00.000Z", dueAt: "2099-12-15T22:59:00.000Z", workState: "not_started",
    }],
  } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "not_started" }] },
  }));
  await page.goto("/aplikacija/zadaci");
}

test("at 700 px the bell and Odjava are visible with the menu closed", async ({ page }) => {
  await open(page, 700);
  await expect(page.getByRole("button", { name: "Izbornik" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: /^Obavijesti/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Odjava" })).toBeVisible();
});

test("at 390 px one row: the bell, the page's name and ⋯; Odjava under ⋯; a row has one button", async ({ page }) => {
  await open(page, 390);
  const menu = page.getByRole("button", { name: "Izbornik" });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: /^Obavijesti/ })).toBeVisible();
  await expect(page.locator('aside [aria-current="page"]:not(a)')).toBeVisible();
  await expect(page.getByRole("button", { name: "Odjava" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Kako Ductura radi" })).toBeHidden();
  const bar = await page.locator("aside").boundingBox();
  expect(bar?.height).toBeLessThanOrEqual(57);
  const row = page.getByRole("listitem").filter({ hasText: "Izmišljeni seminar" });
  await expect(row.getByRole("link")).toHaveCount(1);
  await expect(row.getByRole("button")).toHaveCount(0);
  await menu.click();
  await expect(page.getByRole("button", { name: "Odjava" })).toBeVisible();
});
