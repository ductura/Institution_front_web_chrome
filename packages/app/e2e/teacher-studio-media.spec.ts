import { readFile } from "node:fs/promises";

import { expect, test } from "./fixtures/test";

const sample = "/aplikacija/studio60/index.html?studio=";
const attachment = "public/studio60/studio/source-assets/ogledni-prilog.pdf";

test("the mentor example reopens an attached PDF at the linked page and removes the local copy", async ({ page, context }) => {
  const calls: string[] = [];
  context.on("request", r => { if (r.url().includes("/api/")) calls.push(r.url()); });
  await page.goto(sample + "pdf");
  await page.locator("#src-upload").setInputFiles(attachment);
  const canvas = page.locator("canvas.src-sheet");
  await expect(canvas).toBeVisible({ timeout: 15000 });
  await page.locator("[data-do=src-next]").click();
  await expect(canvas).toBeVisible();
  await page.locator("[data-do=src-draw]").click();
  await page.locator(".src-page").click({ position: { x: 120, y: 115 } });
  await page.locator("[data-do=src-save]").click();
  const link = page.locator("[data-do=src-link]").filter({ hasText: "ogledni-prilog" });
  await expect(link).toBeVisible();
  await page.reload();
  await link.click();
  await expect(canvas).toBeVisible();
  await expect(page.locator("#src-page")).toHaveValue("2");
  await expect(page.locator(".src-highlight")).toBeVisible();

  const opened = context.waitForEvent("page");
  await page.getByRole("link", { name: "Otvori izvornik" }).click();
  const original = await opened;
  await expect(original.locator("canvas.src-sheet")).toBeVisible();
  await expect(original.locator("#src-page")).toHaveValue("2");
  const download = original.waitForEvent("download");
  await original.getByRole("button", { name: "Preuzmi izvornik" }).click();
  expect(await readFile(await (await download).path())).toEqual(await readFile(attachment));
  await original.close();

  await page.locator("[data-do=src-confirm]").click();
  await page.locator("[data-do=src-cancel]").click();
  await expect(link).toBeVisible();
  await page.locator("[data-do=src-confirm]").click();
  await page.locator("[data-do=src-remove]").click();
  await expect(link).toHaveCount(0);
  await page.reload();
  await expect(page.locator("#src-file option")).toHaveCount(1);
  expect(await page.evaluate(() => new Promise<number>((resolve, reject) => {
    const request = indexedDB.open("ductura.studio60.mentor.sample");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const count = db.transaction("documents").objectStore("documents").count();
      count.onsuccess = () => resolve(count.result);
      count.onerror = () => reject(count.error);
      db.close();
    };
  }))).toBe(0);
  expect(calls).toEqual([]);
});

test("in a slide show Escape dismisses the source before leaving the presentation", async ({ page }) => {
  await page.goto(sample + "slides");
  await page.locator("[data-do=cm-present]").click();
  const dialog = page.getByRole("dialog", { name: "Prezentacija" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.locator(".cm-slide")).toHaveAttribute("aria-label", /^Slajd 2 od /);
  await dialog.getByRole("button", { name: "Uporište" }).click();
  await expect(dialog.locator("#cm-place")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog.locator("#cm-place")).toBeHidden();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.locator("#d30-title")).toHaveText("Prezentacija rada");
});

test("mentor tools keep touch controls usable after rotating a phone", async ({ page }) => {
  for (const [tool, selector] of [
    ["split", ".src-search button, .src-chapter button, .src-jump"],
    ["overview", ".wt-parthead .wt-controls button"],
    ["board", ".dc-color"],
    ["ink", ".dc-color"],
    ["arrange", ".d-arr-row button"],
  ] as const) {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(sample + tool);
    const controls = page.locator(selector);
    if (tool === "overview") await page.locator('[data-do="out"]').click();
    await expect(controls.first()).toBeVisible();
    for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      const small = await controls.evaluateAll(buttons => buttons.filter(button => {
        const { width, height } = button.getBoundingClientRect();
        return width < 44 || height < 44;
      }).map(button => button.outerHTML));
      expect(small, tool + " " + viewport.width).toEqual([]);
      expect(await page.locator(".d-content").evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    }
  }
});
