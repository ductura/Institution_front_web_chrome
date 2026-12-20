// Exercise the real student workspace against synthetic institution data. In particular,
// the overflow menu and the save dialog must not bypass the submitted-work boundary.
import { expect, test, type Page } from "./fixtures/test";
import { clickBarTool } from "./fixtures/bar-tool";
import { openDraft, studentPath as path } from "./fixtures/editor-draft";

async function view(page: Page, name: RegExp) {
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await expect(page.getByRole("menuitem", { name: /Kako vidi nastavnik|Prikaz mentora/u })).toHaveCount(0);
  await page.getByRole("menuitem", { name }).click();
}

async function dismiss(page: Page, name: string) {
  const dialog = page.getByRole("dialog", { name, exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toBeInViewport({ ratio: 0.95 });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
}

for (const width of [1440, 390, 320]) {
  const phone = width <= 640;
  test.describe(`Student draft controls at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 }, hasTouch: phone });
    test("style, save history, shortcuts and mentor comments preserve the draft", async ({ page }) => {
      const { editor, submissions } = await openDraft(page);
      const before = await editor.innerText();
      await test.step("Open paragraph styles, then cancel", async () => {
        await page.locator('[data-student-tools] button[data-toolbar-action="block"]:visible').click();
        await dismiss(page, "Stil odlomka");
      });
      await test.step("Save status opens history without an unsubmitted teacher preview", async () => {
        await page.locator("header[data-one-bar]").getByRole("button", { name: /^Stanje spremanja:/u }).click();
        const saving = page.getByRole("dialog", { name: "Spremanje", exact: true });
        await expect(saving).toBeVisible();
        await expect(saving).not.toContainText("Što vidi mentor?");
        await saving.getByRole("button", { name: /Povijest rada/u }).click();
        await expect(saving).toBeHidden();
        await dismiss(page, "Povijest rada");
      });
      await test.step("Open shortcuts from the toolbar or its overflow", async () => {
        await view(page, /^Prečaci/u);
        await dismiss(page, "Prečaci");
      });
      await test.step("Prikaz opens a student conversation and returns to writing", async () => {
        if (!phone) {
          await page.locator("[data-panel-scroll] [role=tablist]").getByRole("tab", { name: /^Izvori/u }).click();
        }
        await view(page, /^Komentari mentora/u);
        await expect(page.locator("[data-mentor-tab]:visible .mentor-tab__ask")).toBeEnabled();
        await expect(page.locator("button[data-mentor-switch]")).not.toHaveAttribute("aria-pressed");
        if (phone) {
          const sheet = page.locator('dialog[data-drawer-side="right"]');
          await sheet.locator('[data-student-dock="sheet"] [data-dock="write"]').tap();
          await expect(sheet).toBeHidden();
        }
        await expect(page).toHaveURL(new RegExp(`${path}$`));
        await expect(editor).toHaveAttribute("contenteditable", "true");
        expect(await editor.innerText()).toBe(before);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await editor.focus();
        await page.keyboard.insertText("Dopuna nakon razgovora.");
        await expect(editor).toContainText("Dopuna nakon razgovora.");
        expect(submissions).toEqual([]);
      });
    });

    test("bold and italic change the selected text and can be undone and redone", async ({ page }) => {
      const { editor, submissions } = await openDraft(page);
      const text = "Pokusni ulomak";
      await editor.focus();
      await page.keyboard.press("Control+End");
      await page.keyboard.press("Enter");
      await page.keyboard.insertText(text);
      await page.keyboard.press("Shift+Home");
      const action = async (id: string, label: RegExp) => {
        const tools = page.locator("[data-student-tools]");
        const button = tools.locator(`button[data-toolbar-action="${id}"]`);
        if (await button.isVisible()) return button.click();
        await tools.getByRole("button", { name: "Više", exact: true }).click();
        await page.getByRole("menu", { name: "Više", exact: true }).getByRole("menuitem", { name: label }).click();
      };
      const bold = editor.locator("strong, b").filter({ hasText: text });
      const italic = editor.locator("em, i").filter({ hasText: text });
      await action("bold", /^Podebljano/u);
      await expect(bold).toHaveText(text);
      await action("italic", /^Kurziv/u);
      await expect(italic).toHaveText(text);
      await action("undo", /^Poništi/u);
      await expect(italic).toHaveCount(0);
      await expect(bold).toHaveText(text);
      await action("redo", /^Ponovi/u);
      await expect(italic).toHaveText(text);
      await expect(bold).toHaveText(text);
      expect(submissions).toEqual([]);
    });
  });
}
