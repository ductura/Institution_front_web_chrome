import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c51";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d51";
const SCOPE = "d".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

type Step = { id: string; text: string; done: boolean; day?: string };

/** An invented student, one course work and an in-memory plan by the contract (whole list, version, 409). */
async function server(page: Page, steps: Step[]) {
  const plan = { steps, stateVersion: "1" };
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.route(`**/api/v1/student/assignments/${ID}/plan`, async (route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { expectedStateVersion: string; steps: Step[] };
      if (body.expectedStateVersion !== plan.stateVersion) return route.fulfill({ status: 409, json: { code: "conflict" } });
      plan.steps = body.steps;
      plan.stateVersion = String(Number(plan.stateVersion) + 1);
    }
    return route.fulfill({ json: { steps: plan.steps, stateVersion: plan.stateVersion } });
  });
  return plan;
}

/** Opens the editor and the "Napredak" section; returns the "Moj plan do roka" section. */
async function openPlan(page: Page, width: number) {
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 30_000 });
  await skipGuide(page);
  await editor.locator("h2").first().click();
  const toggle = page.getByRole("button", { name: /Struktura rada/ }).first();
  if (width <= 1410 && await toggle.count()) await toggle.click();
  const root = width <= 1410 ? page.locator('dialog[data-drawer-side="left"]') : page.locator('aside[aria-label="Struktura rada"]');
  const section = root.locator('details[data-rail-section="progress"]');
  for (let i = 0; i < 4 && !(await section.getAttribute("open") !== null); i++) {
    const closedGroup = root.locator("details[data-rail-group]:not([open]) > summary");
    if (await closedGroup.count()) await closedGroup.first().click(); else break;
  }
  if (await section.getAttribute("open") === null) await section.locator("> summary").click();
  const plan = root.locator("[data-personal-plan]");
  await plan.scrollIntoViewIfNeeded();
  await expect(plan).toBeVisible();
  return plan;
}
test("a step is added, dated and removed by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const kept = await server(page, []);
  const plan = await openPlan(page, 1440);
  const text = plan.getByLabel("Novi korak");
  await text.focus();
  await page.keyboard.type("Napisati uvod");
  await page.keyboard.press("Enter");
  const row = plan.getByRole("list", { name: "Koraci plana" }).getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect.poll(() => kept.steps.map((s) => s.text)).toEqual(["Napisati uvod"]);
  await expect(text).toBeFocused();

  const day = plan.getByLabel("Mini rok za korak: Napisati uvod");
  await day.focus();
  await page.keyboard.type("12. 12. 2099.");
  await page.keyboard.press("Tab");
  await expect.poll(() => kept.steps[0]?.day).toBe("2099-12-12");
  await expect(row).toContainText("mini rok za");

  await plan.getByRole("checkbox", { name: "Napisati uvod" }).focus();
  await page.keyboard.press("Space");
  await expect.poll(() => kept.steps[0]?.done).toBe(true);

  await plan.getByRole("button", { name: "Ukloni korak: Napisati uvod" }).focus();
  await page.keyboard.press("Enter");
  await expect(row).toHaveCount(0);
  await expect.poll(() => kept.steps).toEqual([]);
});
