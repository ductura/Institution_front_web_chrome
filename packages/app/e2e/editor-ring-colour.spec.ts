import { setTheme } from "./a11y/check";
import { clickBarTool } from "./fixtures/bar-tool";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test, type Page } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

async function customise(page: Page) {
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: /^Prilagodi (?:alatnu traku|alate)\b/u }).click();
  const dialog = page.getByRole("dialog", { name: "Prilagodi alate" });
  const colour = dialog.getByRole("combobox", { name: "Boja kruga" });
  await expect(colour.getByRole("option")).toHaveCount(15);
  return { dialog, colour };
}

for (const theme of ["light", "dark"] as const) {
  test("ED-KRUG-04: ring, dot and selection keep the toolbar colour after reopening in " + theme, async ({ page, context }) => {
    await page.addInitScript(value => localStorage.setItem("ductus.sheetTheme", value), theme);
    const text = "Mlin radi uz potok.";
    const { editor } = await openClipboardWork(page, context, [{
      type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      children: [{ type: "text", text, marks: [] }],
    }]);
    // The first visit already dismissed the tour. Reload the same work and check
    // that the editor is ready without waiting for the first-visit prompt again.
    const reopen = async () => {
      await page.reload();
      await expect(editor).toBeVisible();
      await expect(page.getByRole("button", { name: "Preskoči vodič" })).toHaveCount(0);
    };
    await setTheme(page, theme);
    const { dialog, colour } = await customise(page);
    await expect(colour).toHaveValue("black");
    await colour.selectOption({ label: "Plava" });
    await dialog.getByRole("button", { name: "Gotovo" }).click();
    await reopen();
    await setTheme(page, theme);

    const paragraph = editor.locator(":scope > p").first();
    await expect(paragraph).toHaveText(text);
    await expect(page.locator("article.sheet").filter({ has: editor })).toHaveAttribute("data-sheet-theme", theme);
    const point = await paragraph.evaluate(el => {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      const range = document.createRange();
      range.selectNodeContents(el);
      const rect = range.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    });
    await page.mouse.click(point.x, point.y);
    const dot = page.locator("[data-editor-ring] > button[data-on]");
    await expect(dot).toBeVisible();
    await expect(dot.locator("path").first()).toHaveCSS("stroke", "rgb(53, 91, 129)");
    await dot.click();
    const ring = page.locator("[data-editor-ring] [role=menu]");
    await expect(ring).toBeVisible();
    await expect(ring.locator("g:not([data-hot]) > path").first()).toHaveCSS("fill", "rgb(39, 64, 88)");
    await expect.poll(() => paragraph.evaluate((el, paper) => {
      if (!CSS.highlights.get("ductura-ring-text")?.size) return false;
      const shade = getComputedStyle(el, "::highlight(ductura-ring-text)").backgroundColor;
      if (paper === "dark") return shade === "rgb(72, 112, 150)" && getComputedStyle(el).color === "rgb(243, 239, 230)";
      const probe = document.createElement("span");
      probe.style.backgroundColor = "color-mix(in srgb, #355b81 22%, transparent)";
      el.ownerDocument.body.append(probe);
      const expected = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return shade === expected;
    }, theme)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(ring).toBeHidden();
    await expect(paragraph).toHaveText(text);

    await customise(page);
    await expect(colour).toHaveValue("blue");
    await dialog.getByRole("button", { name: "Vrati zadano" }).click();
    await expect(colour).toHaveValue("black");
    await dialog.getByRole("button", { name: "Gotovo" }).click();
    await reopen();
    await customise(page);
    await expect(colour).toHaveValue("black");
  });
}
