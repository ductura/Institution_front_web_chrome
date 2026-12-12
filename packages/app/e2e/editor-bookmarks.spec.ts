import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { otvori } from "./viz/otvori";

const work = SCREENS.find((screen) => screen.name === "student: rad")!;

for (const width of [1440, 400]) {
  test.describe(`Oznake at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("marks a paragraph, shows it on return, and removes the ribbon", async ({ page }) => {
      await otvori(page, work, "puno");
      await skipGuide(page);
      const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
      const text = "Označeni izmišljeni odlomak.";
      await sheet.focus();
      await page.keyboard.press("Control+End");
      await page.keyboard.press("Enter");
      await page.keyboard.insertText(text);
      const paragraph = sheet.locator("p").filter({ hasText: text });
      await expect(paragraph).toBeVisible();
      const tool = page.locator('button[data-tool="marks"]');
      // ED-TRAKA-GORE: in the one top bar Oznake folds into Više before the editing group; openMenu reaches it either way.
      await expect(tool).toBeAttached();
      const menu = page.getByRole("dialog", { name: "Oznake", exact: true });
      const openMenu = async () => {
        if (await tool.isVisible()) return tool.click();
        // Folded by the prototype's fit(): Više is a menu, the folded tool one of its items.
        await page.getByRole("toolbar", { name: "Oblikovanje teksta" })
          .getByRole("button", { name: "Više", exact: true }).click();
        await page.getByRole("menu", { name: "Više", exact: true }).getByRole("menuitem", { name: /^Oznake\b/u }).click();
      };

      await openMenu();
      await menu.getByRole("button", { name: /Označi ovaj odlomak/ }).click();
      await expect(paragraph).toHaveAttribute("data-work-bookmark", "saved");

      await openMenu();
      const row = menu.getByRole("listitem").filter({ hasText: text });
      await row.getByRole("button", { name: new RegExp(text) }).click();
      await expect(paragraph).toHaveAttribute("data-work-bookmark", "jump");
      await expect(sheet).toBeFocused();
      await expect(paragraph).toHaveAttribute("data-work-bookmark", "saved");

      await openMenu();
      await row.getByRole("button", { name: "Ukloni oznaku" }).click();
      await expect(paragraph).not.toHaveAttribute("data-work-bookmark");
      await expect(menu).toHaveCount(0);
    });
  });
}


test.describe("DAN-1513: mobile bookmarks hand focus to Quick Source", () => {
  test.use({ viewport: { width: 400, height: 900 } });

  for (const method of ["click", "Enter"] as const) {
    test(`jumps and opens Quick Source with ${method}`, async ({ page }) => {
      await otvori(page, work, "puno");
      await skipGuide(page);

      const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
      const title = "Izmišljeni odlomak za Brzi izvor";
      await editor.focus();
      await page.keyboard.press("Control+End");
      await page.keyboard.press("Enter");
      await page.keyboard.insertText(title);

      const paragraph = editor.locator("p").filter({ hasText: title });
      const toolbar = page.getByRole("toolbar", { name: "Oblikovanje teksta" });
      const more = toolbar.getByRole("button", { name: "Više", exact: true });
      const moreMenu = page.getByRole("menu", { name: "Više", exact: true });
      const marks = page.getByRole("dialog", { name: "Oznake", exact: true });
      const openMarks = async () => {
        await more.click();
        await expect(moreMenu).toBeVisible();
        await moreMenu.getByRole("menuitem", { name: /^Oznake\b/u }).click();
      };

      await openMarks();
      await expect(moreMenu).toBeHidden();
      await marks.getByRole("button", { name: /Označi ovaj odlomak/ }).click();
      await expect(paragraph).toHaveAttribute("data-work-bookmark", "saved");
      await page.keyboard.press("Escape");
      await expect(marks).toBeHidden();

      await openMarks();
      const jump = marks.getByRole("listitem").filter({ hasText: title })
        .getByRole("button", { name: new RegExp(title) });
      if (method === "click") await jump.click();
      else await jump.press("Enter");
      await expect(paragraph).toHaveAttribute("data-work-bookmark", "jump");
      await expect(editor).toBeFocused();
      const moreOpen = await moreMenu.isVisible();
      expect.soft(moreOpen, "Više closes before the jump hands focus to the editor").toBe(false);

      await page.keyboard.insertText("@");
      const action = page.getByRole("option", { name: /Dodaj novi izvor/ });
      await expect(action).toBeVisible();
      const pointer = await action.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return { reachesOption: element.contains(hit), moreCovers: Boolean(hit?.closest('[role="menu"]')),
          element: hit?.tagName, label: hit?.closest("[aria-label]")?.getAttribute("aria-label") };
      });
      console.log("DAN-1513 " + JSON.stringify({ method, viewport: 400, moreOpen, pointer }));

      if (method === "click") await action.click({ timeout: 5000 });
      else await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog", { name: "Brzi izvor", exact: true })).toBeVisible();
    });
  }
});
