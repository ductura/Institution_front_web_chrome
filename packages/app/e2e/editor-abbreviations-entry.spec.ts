import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const WORK = SCREENS.find(({ name }) => name === "student: rad")!;

async function open(page: Page) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const answer = fake.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
    if (answer !== "hang") return route.fulfill(answer);
  });
  await page.goto(`/aplikacija${WORK.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

for (const width of [400, 1440]) {
  test(`Umetni and Naredbe share the sheet's abbreviation list at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const editor = await open(page);
    await editor.focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText("Izmišljena znanstvena ustanova (IZU).");
    const box = page.getByRole("region", { name: "Popis kratica na listu" });
    await expect(box).toBeHidden();

    const insert = page.locator('button[data-tool="insert"]');
    if (!await insert.isVisible()) {
      await page.getByRole("toolbar", { name: "Oblikovanje teksta" }).getByRole("button", { name: "Više", exact: true }).click();
    }
    await insert.click();
    const menu = page.getByRole("menu", { name: "Umetni" });
    await expect(menu).toBeVisible();
    const items = await menu.getByRole("menuitem").allTextContents();
    const abbreviationIndex = items.findIndex((item) => item.startsWith("Popis kratica"));
    expect(items[abbreviationIndex - 1]).toBe("Posebni znak");
    await menu.getByRole("menuitem", { name: /^Popis kratica/ }).click({ timeout: 5000 });
    await expect(box).toContainText("Izmišljena znanstvena ustanova");
    await expect(box).toBeInViewport();
    await box.getByRole("button", { name: "Uredi puni naziv kratice IZU" }).click();
    const dialog = page.getByRole("dialog", { name: "Kratica IZU" });
    const fullName = dialog.getByRole("textbox", { name: "Puni naziv" });
    await expect(fullName).toHaveAccessibleDescription("Prazno polje vraća naziv prepoznat iz teksta.");
    await fullName.fill("Izmišljena zajednička ustanova");
    await dialog.getByRole("button", { name: "Spremi" }).click();
    await expect(box).toContainText("Izmišljena zajednička ustanova");

    await editor.focus();
    await page.keyboard.press("ControlOrMeta+k");
    const palette = page.getByRole("dialog");
    const query = palette.getByRole("combobox");
    await query.fill("kratica");
    await expect(palette.getByRole("option", { name: /^Popis kratica/ })).toBeVisible();
    await query.press("Enter");
    await expect(box).toBeHidden();
    await expect(editor).toContainText("Izmišljena znanstvena ustanova (IZU).");
    await page.keyboard.press("ControlOrMeta+k");
    await query.fill("kratica");
    await query.press("Enter");
    await expect(box).toContainText("Izmišljena zajednička ustanova");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}
