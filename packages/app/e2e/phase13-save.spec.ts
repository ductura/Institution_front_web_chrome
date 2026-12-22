// The save and pre-submission controls must leave the editable draft in place.
// Only a final confirmation may send the work, including after a reconnect.
import { expect, test } from "./fixtures/test";
import { openDraft, studentPath as path } from "./fixtures/editor-draft";

for (const width of [390, 1440]) {
  const phone = width === 390;
  test.describe(`Draft saving and submission at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 }, hasTouch: phone });
    test("export, cancelled submission and offline saving preserve the same draft", async ({ page, context }) => {
      const { editor, submissions } = await openDraft(page);
      const original = await editor.innerText();
      const header = page.locator("header[data-one-bar]");
      const save = header.getByRole("button", { name: /^Stanje spremanja:/ });
      const saving = page.getByRole("dialog", { name: "Spremanje", exact: true });
      const submit = header.getByRole("link", { name: /^Predaj rad/ });
      await test.step("Open the print preview from save status", async () => {
        if (phone) await save.tap();
        else await save.click();
        await saving.getByRole("button", { name: "Izvoz rada" }).click();
        await expect(saving).toBeHidden();
        const print = page.getByRole("dialog", { name: "Pregled ispisa" });
        await expect(print).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(print).toBeHidden();
      });
      await test.step("Cancel the submission check without submitting or switching readers", async () => {
        if (phone) await submit.tap();
        else await submit.click();
        const review = page.getByRole("dialog", { name: "Predaj rad", exact: true });
        await expect(review.locator('[data-submit-stage="review"]')).toBeVisible();
        await expect(review.getByRole("button", { name: "Potvrdi predaju" })).toBeVisible();
        const cancel = review.getByRole("button", { name: "Odustani", exact: true });
        if (phone) await cancel.tap();
        else await cancel.click();
        await expect(review).toBeHidden();
        await expect(page).toHaveURL(new RegExp(path + "$"));
        await expect(editor).toBeVisible();
        expect(await editor.innerText()).toBe(original);
        expect(submissions).toEqual([]);
      });
      await test.step("Offline edits show the device state and disable submission until reconnect", async () => {
        await context.setOffline(true);
        await expect(header.getByRole("button", { name: "Predaj rad", exact: true })).toBeDisabled();
        await expect(submit).toHaveCount(0);
        const marker = "Dopuna bez veze.";
        await editor.focus();
        await page.keyboard.insertText(marker);
        await expect(save).toHaveAccessibleName(/Izvan mreže.*čeka vezu: \d+ izmjen/, { timeout: 15_000 });
        if (phone) await save.tap();
        else await save.click();
        await expect(saving.getByText("Bez mreže", { exact: true })).toBeVisible();
        await expect(saving).not.toContainText("Na poslužitelju");
        await expect(saving).not.toContainText("Što vidi mentor?");
        await page.keyboard.press("Escape");
        await expect(saving).toBeHidden();
        await context.setOffline(false);
        await expect(submit).toHaveAttribute("href", path + "/predaja");
        await expect(editor).toContainText(marker);
        await expect(page.locator("button[data-mentor-switch]")).not.toHaveAttribute("aria-pressed");
        expect(submissions).toEqual([]);
      });
    });
  });
}
