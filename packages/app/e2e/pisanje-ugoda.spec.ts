// ED-POB-59: where the written line is held, the dimmed paragraphs and the break reminder; invented data only.
import { setTheme } from "./a11y/check";
import { pickAllTool } from "./fixtures/bar-tool";
import { openDraft } from "./fixtures/editor-draft";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";

const SHOTS = process.env.SHOTS === "1" ? "../../docs/snimke/pisanje-ugoda" : null;

async function settings(page: Page) {
  await pickAllTool(page, /^Prikaz i čitanje$/u);
  return page.getByRole("dialog", { name: "Prikaz i čitanje", exact: true });
}

for (const width of [1440, 820, 390]) {
  test(`writing comfort is chosen, kept and applied at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    await openDraft(page);
    const view = await settings(page);
    await view.getByRole("checkbox", { name: "Zadrži redak pisanja u sredini" }).check();
    await view.getByRole("combobox", { name: "Položaj retka" }).selectOption("low");
    await view.getByRole("combobox", { name: "Dok pišem, jasno ostaje" }).selectOption("paragraph");
    await view.getByRole("combobox", { name: "Podsjetnik na pauzu" }).selectOption("30");
    if (SHOTS) {
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await view.getByRole("combobox", { name: "Podsjetnik na pauzu" }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${SHOTS}/${width}-postavke-${theme === "light" ? "svijetla" : "tamna"}.png` });
      }
      await setTheme(page, "light");
    }
    await view.getByRole("button", { name: "Gotovo", exact: true }).click();

    // The clock is the page's own from here on, so half an hour can pass at once.
    await page.clock.install();
    await page.reload();
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await expect(editor).toHaveAttribute("data-paragraph-focus", "");
    await editor.locator("p").last().click();
    await expect(editor.locator(".ductura-current-block")).toHaveCount(1);
    const opacity = (selector: string) => editor.locator(selector).first().evaluate((el) => getComputedStyle(el).opacity);
    expect(await opacity(":scope > .ductura-current-block")).toBe("1");
    expect(await opacity(":scope > :not(.ductura-current-block)")).toBe("0.4");
    await page.clock.fastForward("30:00");
    const reminder = page.getByRole("status").filter({ hasText: "Prošlo je 30 minuta." });
    await expect(reminder).toBeVisible();
    if (SHOTS) {
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await page.screenshot({ path: `${SHOTS}/${width}-odlomak-${theme === "light" ? "svijetla" : "tamna"}.png` });
      }
    }
    await reminder.getByRole("button", { name: "U redu" }).press("Enter");
    await expect(reminder).toBeHidden();
    const reopened = await settings(page);
    await expect(reopened.getByRole("combobox", { name: "Položaj retka" })).toHaveValue("low");
    await expect(reopened.getByRole("combobox", { name: "Podsjetnik na pauzu" })).toHaveValue("30");

    // A sentence instead of the paragraph: the rest of its own paragraph is dimmed too.
    await reopened.getByRole("combobox", { name: "Dok pišem, jasno ostaje" }).selectOption("sentence");
    await reopened.getByRole("button", { name: "Gotovo", exact: true }).click();
    await editor.locator("p").last().click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Prva je ovdje. Druga se upravo piše");
    await expect(editor.locator(".ductura-dim").last()).toContainText("Prva je ovdje.");
    expect(await opacity(".ductura-dim")).toBe("0.4");
    await expect(editor.locator(".ductura-dim").filter({ hasText: "Druga se upravo" })).toHaveCount(0);
    if (SHOTS) {
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await page.screenshot({ path: `${SHOTS}/${width}-recenica-${theme === "light" ? "svijetla" : "tamna"}.png` });
      }
    }
  });
}
