// ED-STUD-KONTROLE-IMENA: check actual hits around the centre, including invisible extensions.
import { T1 } from "../test-fakes/viz-scenariji";
import { settle } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import type { Locator, Page } from "@playwright/test";
import { generatedServer } from "./viz/server";

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  const fake = generatedServer("prototip");
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const response = fake.answer("student", req.method(), new URL(req.url()).pathname, req.postData());
    if (response !== "hang") return route.fulfill(response);
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await expect(editor).toContainText("Teorijski okvir");
  await settle(page);
}

async function target(item: Locator, size: number) {
  await expect(item).toHaveAccessibleName(/\S/u);
  await item.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect.poll(() => item.evaluate((el, side) => {
    const box = el.getBoundingClientRect();
    const d = side / 2 - 0.5;
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    return [-d, 0, d].every(offset => el.contains(document.elementFromPoint(x + offset, y))
      && el.contains(document.elementFromPoint(x, y + offset)));
  }, size), { timeout: 3000 }).toBe(true);
}

test("chapter checks have their own 24 px targets beside the point buttons", async ({ page }) => {
  await open(page, 1440);
  const checks = page.getByRole("checkbox", { name: /^Riješeno:/u });
  await expect(checks.first()).toBeVisible();
  for (const check of await checks.all()) await target(check, 24);
  const first = checks.first();
  const before = await first.isChecked();
  await first.click();
  await expect(first).toBeChecked({ checked: !before });
  await first.click();
  await expect(first).toBeChecked({ checked: before });
});

test.describe("touch outside the writing toolbar", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("the header and contents settings keep separate 44 px targets", async ({ page }) => {
    test.setTimeout(120_000);
    await open(page, 400);
    const head = page.locator("header[data-one-bar]");
    const save = head.getByRole("button", { name: /^Stanje spremanja:/u });
    for (const width of [400, 390, 360, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await settle(page);
      await target(page.getByRole("button", { name: "Sadržaj i alati", exact: true }), 44);
      await target(head.getByRole("link", { name: "Ductura: Moji zadaci" }), 44);
      await target(save, 44);
      await target(head.getByRole("button", { name: "Mentor", exact: true }), 44);
      await target(head.getByRole("link", { name: /^Predaj rad/u }), 44);
      await target(page.getByTitle("Postavke popisa „Sadržaj”", { exact: true }), 44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await save.tap();
    await expect(page.getByRole("dialog", { name: "Spremanje", exact: true })).toBeVisible();
  });
});
