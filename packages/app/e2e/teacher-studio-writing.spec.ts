import { expect, test } from "./fixtures/test";

const studio = "/aplikacija/studio60/";

test("mobile sentence focus and radial menu route to a selected tool", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 900 });
  await page.goto(studio + "index.html?studio=writing");
  await page.locator('[data-do="wr-wheel"]').click();
  const menu = page.getByRole("dialog", { name: "Kružni alati" });
  await expect(menu.getByRole("button")).toHaveCount(7);
  await menu.getByRole("button", { name: "Zatvori kružni izbornik" }).click();
  await expect(menu).toBeHidden();
  await page.locator('[data-do="wr-forward"]').click();
  await page.locator('[data-do="wr-focus"]').click();
  await expect(page.locator("#wr-focus-count")).toHaveText("2 / 2");
  await page.locator("#wr-before").click();
  await expect(page.locator("#wr-focus-count")).toHaveText("1 / 2");
  await page.locator("#wr-after").click();
  await expect(page.locator("#wr-focus-count")).toHaveText("2 / 2");
  await page.locator("#wr-before").click();
  await expect(page.locator("#wr-focus-count")).toHaveText("1 / 2");
  await page.keyboard.press("Escape");
  await expect(page.locator("#wr-focus-tools")).toBeHidden();
  await page.goto(studio + "index.html?studio=writing");
  await page.locator('[data-do="wr-wheel"]').click();
  await menu.getByRole("button", { name: "Obrana uživo" }).click();
  await expect(page.locator("#d30-title")).toHaveText("Obrana uživo");
  await expect(menu).toBeHidden();
});

test("applying a chapter order in the draft and restoring the original order survive reload", async ({ page }) => {
  await page.goto(studio + "draft.html?studio=arrange");
  const headings = page.locator("#writing h2");
  const original = await headings.allTextContents();
  expect(original.length).toBeGreaterThan(1);
  await page.locator('[data-do="moveDown"]').first().click();
  await expect(headings.first()).toHaveText(original[0]!);
  await page.locator('[data-do="applyOrder"]').click();
  await expect(headings.first()).toHaveText(original[1]!);
  await page.locator('[data-do="undoOrder"]').click();
  await expect(headings).toHaveText(original);
  await page.reload();
  await expect(headings).toHaveText(original);
});

test("a draft alternative only replaces the chosen paragraph after confirmation and supports undo", async ({ page }) => {
  await page.goto(studio + "draft.html?studio=alternatives");
  const original = await page.locator('[data-side="A"]').first().inputValue();
  const copy = "Primjer izmijenjenog odlomka u nacrtu.";
  const target = page.locator("#writing p").filter({ hasText: original });
  await expect(target).toHaveCount(1);
  await page.locator('[data-side="B"]').first().fill(copy);
  await page.locator('[data-letter="B"]').first().click();
  await page.locator('[data-do="df-apply"]').click();
  await expect(target).toHaveCount(1);
  await page.locator('[data-do="df-confirm-apply"]').click();
  await page.locator(".d-return").click();
  await expect(page.locator("#writing p").filter({ hasText: copy })).toHaveCount(1);
  await page.locator("#undo").click();
  await expect(target).toHaveCount(1);
});
