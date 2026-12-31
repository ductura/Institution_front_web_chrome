import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { otvori } from "./viz/otvori";

// EF-269: advice about the form of a sign is shown at its place on the sheet and never changes the text.
const work = SCREENS.find((screen) => screen.name === "student: rad")!;

for (const width of [1440, 400]) {
  test(`a sign note sits beside its place on the sheet at ${width} px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await otvori(page, work, "puno");
    await skipGuide(page);
    const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
    const text = "Uzorak (n = 5 ) je malen.";
    await sheet.focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText(text);
    const mark = sheet.locator('[data-hint="typo"]').last();
    await expect(mark).toBeAttached();
    await mark.scrollIntoViewIfNeeded();
    await mark.click({ force: true });
    await expect(page.getByText("Razmak uz zagradu", { exact: true })).toBeVisible();
    await expect(sheet.locator("p").filter({ hasText: "Uzorak" })).toHaveText(text);
    await info.attach(`sign-hint-${width}`, { body: await page.screenshot(), contentType: "image/png" });
  });
}
