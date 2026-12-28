// ED-POB-68: the page is drawn as wide as the stage or whole in it; the choice stays after a reload and the text breaks
// into the same pages. A phone reflows the text, so it is not offered there.
import { axe, setTheme } from "./a11y/check";
import { pickAllTool } from "./fixtures/bar-tool";
import { openDraft } from "./fixtures/editor-draft";
import { skipGuide } from "./fixtures/guide";
import type { TestInfo } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";

const SHOTS = process.env.SNIMKE;
if (SHOTS) test.use({ deviceScaleFactor: 2 });

const paper = (page: Page) => page.locator("article[data-sheet-theme]").first();
const stage = (page: Page) => page.locator("[data-work-scroll]");

/** The page on the screen beside the room the stage has for it. */
const sizes = async (page: Page) => {
  const sheet = (await paper(page).boundingBox())!;
  const room = await stage(page).evaluate((el) => {
    const s = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    const scale = box.width / (el as HTMLElement).offsetWidth;
    return { width: (el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) * scale, height: (el.clientHeight - 2 * parseFloat(s.paddingTop)) * scale };
  });
  return { sheet, room };
};

// One page, gap below it included, stands in the stage.
const onePage = async (page: Page) => {
  const { sheet, room } = await sizes(page);
  return sheet.width * 1123 / 794 <= room.height + 2;
};

async function choose(page: Page, label: string) {
  await pickAllTool(page, /^Prikaz i čitanje$/u);
  const settings = page.getByRole("dialog", { name: "Prikaz i čitanje", exact: true });
  await settings.getByRole("combobox", { name: "Zum stranice", exact: true }).selectOption({ label });
  await settings.getByRole("button", { name: "Gotovo", exact: true }).click();
  await expect(settings).toBeHidden();
}

// ED-STUD-LIST-VELICINA: measure the default view before choosing any zoom. Report the
// 16 px reading target alongside the geometry, including the actual columns beside the sheet.
for (const width of [1440, 1250, 1050, 1920]) {
  test(`initial sheet and displayed paragraph size at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const { editor } = await openDraft(page);
    await expect(paper(page)).toHaveAttribute("data-pages", "a4");
    await expect.poll(() => stage(page).evaluate((el) => getComputedStyle(el).getPropertyValue("--sheet-fit"))).not.toBe("");
    const toggle = page.locator('[data-side-toggle="right"]');
    await expect(toggle).toHaveAttribute("aria-expanded", width === 1920 ? "true" : "false");
    const paragraph = editor.locator(":scope > p").first();
    await expect(paragraph).toBeVisible();
    const metrics = await paragraph.evaluate(async (p) => {
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const sheet = p.closest("article[data-sheet-theme]")!.getBoundingClientRect();
      const host = p.closest("[data-work-scroll]")!;
      const room = host.getBoundingClientRect();
      // The split-view wrapper stands between the stage and the right column, even when empty.
      const side = (name: string) => host.parentElement!.querySelector(`:scope > aside[aria-label="${name}"]`)?.getBoundingClientRect().width ?? 0;
      const fontPx = parseFloat(getComputedStyle(p).fontSize);
      // Computed font-size excludes CSS zoom. Transform a vertical em vector to include
      // any additional transforms on the paragraph or its ancestors, ignoring translations.
      const zoom = (p as HTMLElement & { currentCSSZoom: number }).currentCSSZoom;
      let em = new DOMPoint(0, fontPx * zoom, 0, 0);
      for (let node: Element | null = p; node; node = node.parentElement) {
        const transform = getComputedStyle(node).transform;
        if (transform !== "none") em = new DOMMatrixReadOnly(transform).transformPoint(em);
      }
      return {
        fontPx, zoom, displayedPx: Math.hypot(em.x, em.y), sheetPx: sheet.width, stagePx: room.width,
        leftPx: side("Struktura rada"), rightPx: side("Bočni panel"),
        fits: sheet.left >= room.left && sheet.right <= room.right,
      };
    });
    console.log("ED-STUD-LIST-VELICINA", JSON.stringify({ width, ...metrics, meets16px: metrics.displayedPx >= 16 }));
    expect(Number.isFinite(metrics.displayedPx)).toBe(true);
    expect(metrics.displayedPx).toBeGreaterThanOrEqual(16);
    expect(metrics.fits).toBe(true);
    if (width === 1920) expect(metrics.rightPx).toBeGreaterThan(0);
    else expect(metrics.rightPx).toBe(0);
    expect(metrics.sheetPx).toBeGreaterThan(Math.max(metrics.leftPx, metrics.rightPx));
    if (width === 1050) {
      await toggle.click();
      const panel = page.getByRole("complementary", { name: "Bočni panel" });
      await expect(panel).toBeVisible();
      expect((await panel.boundingBox())!.width).toBeLessThanOrEqual(width / 3);
    }
  });
}

test("manual panel choice survives reload and stays put while resizing", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1250, height: 900 });
  const { editor } = await openDraft(page);
  const toggle = page.locator('[data-side-toggle="right"]');
  const panel = page.locator('aside[aria-label="Bočni panel"]');
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(panel).toBeVisible();
  await page.reload();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await expect(paper(page)).toHaveAttribute("data-pages", "a4");
  await expect(panel).toBeVisible();
  await page.setViewportSize({ width: 1050, height: 900 });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.reload();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await expect(paper(page)).toHaveAttribute("data-pages", "a4");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toBeHidden();
});

test("400px keeps the mobile dock and reflows the paper", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 844 });
  await openDraft(page);
  await expect(paper(page)).toHaveAttribute("data-pages", "paper");
  await expect(page.locator("[data-student-dock]")).toBeVisible();
  await expect(page.locator('aside[aria-label="Bočni panel"]')).toBeHidden();
});

test.describe("1440px", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  // One test for each zoom: six axe passes in one test ran past 30 s on a loaded CI runner.
  const shot = async (page: Page, info: TestInfo, name: string) => {
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `zum-${name}-${theme}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-1440-${theme}.png` });
    }
    await setTheme(page, "dark");
  };

  test("the page at its usual size", async ({ page }, info) => {
    await openDraft(page);
    await shot(page, info, "uobicajeno");
  });

  test("page width scales the page to the stage", async ({ page }, info) => {
    await openDraft(page);
    await choose(page, "Širina stranice");
    await expect.poll(async () => {
      const { sheet, room } = await sizes(page);
      return Math.abs(room.width - sheet.width) < room.width * 0.02;
    }).toBe(true);
    await shot(page, info, "sirina");
  });

  test("whole page fits the page in the stage", async ({ page }, info) => {
    await openDraft(page);
    await choose(page, "Cijela stranica");
    await expect.poll(() => onePage(page)).toBe(true);
    await shot(page, info, "cijela");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  // Its own test: a reload on top of the axe passes above would be too much for one test.
  test("the chosen zoom stays after a reload", async ({ page }) => {
    await openDraft(page);
    await choose(page, "Cijela stranica");
    await expect.poll(() => onePage(page)).toBe(true);

    await page.reload();
    await expect(paper(page).locator('.ProseMirror[contenteditable="true"]')).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await expect.poll(() => onePage(page)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test.describe("390px", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("a phone reflows the text and is not offered a page zoom", async ({ page }) => {
    await openDraft(page);
    await pickAllTool(page, /^Prikaz i čitanje$/u);
    const settings = page.getByRole("dialog", { name: "Prikaz i čitanje", exact: true });
    await expect(settings).toBeVisible();
    await expect(settings.getByRole("combobox", { name: "Zum stranice" })).toHaveCount(0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/prikaz-390-dark.png` });
  });
});
