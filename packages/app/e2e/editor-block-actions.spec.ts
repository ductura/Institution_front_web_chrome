// ED-POB-81: Uredi acts on the block, not the paragraph where the caret used to be.
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { clickBarTool } from "./fixtures/bar-tool";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 } });

const id = (n: number) => `eeeeeeee-eeee-4eee-8eee-${String(n).padStart(12, "0")}`;
const text = (value: string) => [{ type: "text", text: value, marks: [] }];
const before = { type: "paragraph", id: id(1), children: text("Prije") };
const after = { type: "paragraph", id: id(3), children: text("Poslije") };

for (const [selector, block] of [
  ["figure[data-image]", { type: "image", id: id(2), align: "center", landscape: false, widthPercent: 60, title: "Vrt" }],
  ["[data-formula]", { type: "formula", id: id(2), tex: "a+b" }],
  ["[data-code-block]", { type: "codeBlock", id: id(2), language: "python", children: text("zbroj = 1 + 2") }],
] as const) {
  test(`${block.type}: Uredi moves, duplicates and deletes the block and undo restores its identity`, async ({ page }) => {
    test.setTimeout(120_000);
    const { editor, stored, replayed } = await openClipboardWork(page, page.context(), [before, block, after]);
    const blocks = editor.locator(selector);
    async function act(name: RegExp) {
      const target = blocks.last();
      if (block.type === "codeBlock") await target.locator("pre code").click();
      else await target.click();
      await clickBarTool(page, "convert", /^Uredi$/u);
      await page.getByRole("menuitem", { name }).click();
    }
    const saved = async (nodes: (typeof before | typeof block)[]) => {
      const expected = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes });
      await expect.poll(stored, { timeout: 20_000 }).toBe(expected);
      expect(await replayed()).toBe(expected);
    };
    await act(/^Pomakni odlomak gore/u);
    await saved([block, before, after]);
    await act(/^Pomakni odlomak dolje/u);
    await saved([before, block, after]);
    await act(/^Dupliciraj odlomak/u);
    await expect(blocks).toHaveCount(2);
    await expect.poll(() => JSON.parse(stored()).nodes.length, { timeout: 20_000 }).toBe(4);
    const copyId: string = JSON.parse(stored()).nodes[2].id;
    expect(copyId).toMatch(/^[a-f0-9-]{36}$/u);
    expect(copyId).not.toBe(block.id);
    const copy = { ...block, id: copyId };
    await saved([before, block, copy, after]);
    await act(/^Obriši odlomak/u);
    await expect(blocks).toHaveCount(1);
    await saved([before, block, after]);
    await page.keyboard.press("Control+z");
    await expect(blocks).toHaveCount(2);
    await saved([before, block, copy, after]);
  });
}
