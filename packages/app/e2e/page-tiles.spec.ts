import { expect, test } from "./fixtures/test";
import { clickBarTool } from "./fixtures/bar-tool";
import { longWork, openInEditor } from "./fixtures/long-work";

for (const width of [1440, 390]) {
  test(`IDE-V10: a page thumbnail takes the student to that page at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openInEditor(page, (await longWork()).document);
    await expect(page.locator(".ductura-page-gap[data-end]").first()).toBeAttached();
    const jump = async () => {
      await clickBarTool(page, "view", /^Prikaz ›/u);
      await page.getByRole("menuitem", { name: "Idi na stranicu" }).click();
      return page.getByRole("dialog", { name: "Idi na stranicu" });
    };
    const dialog = await jump();
    const tiles = dialog.getByRole("group", { name: "Sličice stranica" }).getByRole("button");
    await expect.poll(() => tiles.count()).toBeGreaterThan(2);
    await expect(dialog.getByRole("group", { name: "Sličice stranica" })).toContainText("Razrada");
    const preview = tiles.first().locator("canvas[data-drawn]");
    await expect(preview).toBeVisible();
    expect(await preview.evaluate((canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const pixels = canvas.getContext("2d")!.getImageData(0, 0, width, height).data;
      return width === 210 && height === 297 && pixels.some((value, i) => i % 4 === 3 && value > 0);
    })).toBe(true);
    await tiles.last().click();
    await expect(dialog).toHaveCount(0);
    const again = (await jump()).getByRole("group", { name: "Sličice stranica" }).getByRole("button");
    await expect(again.first()).not.toHaveAttribute("aria-current", "page");
  });

  test(`IDE-V8: the work map scrolls to the paragraph without moving the selection at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const editor = await openInEditor(page, (await longWork()).document);
    await expect(page.locator(".ductura-page-gap[data-end]").first()).toBeAttached();
    const last = editor.locator("p").filter({ hasText: "Završni ogledni odlomak." });
    await expect(last).not.toBeInViewport();
    await editor.evaluate((el) => {
      const { editor } = el as unknown as { editor: import("@tiptap/core").Editor };
      let from = 0;
      editor.state.doc.forEach((node, pos) => {
        if (node.textContent.startsWith("Odlomak 2 ")) from = pos + 1;
      });
      if (!from) throw new Error("Missing first paragraph");
      editor.commands.setTextSelection({ from, to: from + 7 });
    });
    const selection = () => editor.evaluate((el) => {
      const { editor } = el as unknown as { editor: import("@tiptap/core").Editor };
      const { anchor, head } = editor.state.selection;
      return { anchor, head };
    });
    const before = await selection();
    expect(before.head - before.anchor).toBe(7);
    await clickBarTool(page, "view", /^Prikaz ›/u);
    await page.getByRole("menuitem", { name: "Idi na stranicu" }).click();
    const dialog = page.getByRole("dialog", { name: "Idi na stranicu" });
    const open = dialog.getByRole("button", { name: "Karta rada" });
    await open.click();
    const map = page.getByRole("dialog", { name: "Karta rada" });
    await expect(map.getByRole("group", { name: "Uvod" }).getByRole("button")).toHaveCount(4);
    await expect(map.getByRole("group", { name: "Razrada › Prva cjelina" })).toBeVisible();
    expect(await map.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    await map.getByRole("button", { name: "Natrag na stranice" }).click();
    await open.click();
    const blocks = map.getByRole("button", { name: /^Odlomak /u });
    await expect(blocks.first()).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(blocks.nth(1)).toBeFocused();
    await page.keyboard.press("End");
    const finalBlock = map.getByRole("button", { name: /Završni ogledni odlomak/u });
    await expect(finalBlock).toBeFocused();
    if (width === 390) await finalBlock.click();
    else await page.keyboard.press("Enter");
    await expect(map).toHaveCount(0);
    await expect(last).toBeInViewport();
    expect(await selection()).toEqual(before);
  });
}
