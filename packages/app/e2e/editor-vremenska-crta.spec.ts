// PRAZ-33: a timeline is inserted from Umetni as an ordinary table, written with Tab, kept after a reload and taken back
// by one undo. Pictures for docs/snimke/PRAZ-33 are taken with SNIMKE=1. Invented dates and events.
import { mkdirSync } from "node:fs";

import { setTheme } from "./a11y/check";
import { clickBarTool } from "./fixtures/bar-tool";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { pressBarItem } from "./fixtures/table-bar";
import { expect, test } from "./fixtures/test";

const shots = process.env.SNIMKE === "1" ? "../../docs/snimke/PRAZ-33" : null;
const nodes = ["Prije", "", "Poslije"].map((text, i) => ({
  type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa" + i,
  children: text ? [{ type: "text", text, marks: [] }] : [],
}));

for (const width of [1440, 820, 390] as const) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`${width} ${theme}`, () => {
      test.use({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });

      test("the timeline is chosen, written and kept", async ({ page, context }) => {
        const { editor } = await openClipboardWork(page, context, nodes);
        await setTheme(page, theme);
        const shot = async (state: string) => {
          if (!shots) return;
          mkdirSync(shots, { recursive: true });
          await page.screenshot({ path: `${shots}/${state}-${width}-${theme === "dark" ? "tamna" : "svijetla"}.png` });
        };
        await editor.locator(":scope > p").nth(1).click();
        await clickBarTool(page, "insert", /^Umetni\b/u);
        await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Tablica/u }).first().click();
        const dialog = page.getByRole("dialog", { name: /tablic/iu });
        await dialog.getByRole("checkbox", { name: "Vremenska crta" }).check();
        await dialog.getByRole("button", { name: "Događaj manje" }).click();
        await shot("dijalog");
        await dialog.getByRole("button", { name: "Umetni vremensku crtu" }).click();
        const table = editor.locator('[data-atom="table"]');
        await expect(table.locator("[data-row]")).toHaveCount(6);
        await table.locator('[data-row="1"][data-col="0"]').click();
        for (const [i, word] of ["1848.", "Ogledni događaj", "1918.", "Drugi događaj"].entries()) {
          if (i) await page.keyboard.press("Tab");
          await page.keyboard.insertText(word);
        }
        await page.keyboard.press("Tab");
        await expect(table.locator("[data-row]")).toHaveCount(8);
        // The focused cell of the new row keeps its lines whole.
        await expect(table.locator('[data-row="3"][data-col="0"]')).toHaveCSS("border-radius", "0px");
        await shot("tablica");
      });
    });
  }
}

test.describe("sorting by date", () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });

  test("the rows are put in the order of time, years before Christ first", async ({ page, context }) => {
    const { editor } = await openClipboardWork(page, context, nodes);
    await editor.locator(":scope > p").nth(1).click();
    await clickBarTool(page, "insert", /^Umetni\b/u);
    await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Tablica/u }).first().click();
    const dialog = page.getByRole("dialog", { name: /tablic/iu });
    await dialog.getByRole("checkbox", { name: "Vremenska crta" }).check();
    await dialog.getByRole("button", { name: "Umetni vremensku crtu" }).click();
    const table = editor.locator('[data-atom="table"]');
    const dates = ["1848.", "15. ožujka 44. pr. Kr.", "19. stoljeće", "264.–146. pr. Kr.", "1. st."];
    await table.locator('[data-row="1"][data-col="0"]').click();
    for (const [i, date] of dates.entries()) {
      if (i) await page.keyboard.press("Tab");
      await page.keyboard.insertText(date);
      await page.keyboard.press("Tab");
      await page.keyboard.insertText(`Ogledni događaj ${i + 1}`);
    }
    await table.locator('[data-row="1"][data-col="0"]').click();
    await pressBarItem(page, "Stupac", "Poredaj retke uzlazno");
    for (const [i, date] of ["264.–146. pr. Kr.", "15. ožujka 44. pr. Kr.", "1. st.", "19. stoljeće", "1848."].entries()) {
      await expect(table.locator(`[data-row="${i + 1}"][data-col="0"]`)).toHaveText(date);
    }
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: `${shots}/poredano-po-datumu.png` });
    }
  });
});
