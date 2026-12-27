// ED-POB-68: the page is drawn as wide as the stage or whole in it; the choice stays after a reload and the text breaks
// into the same pages. A phone reflows the text, so it is not offered there.
import { axe, setTheme } from "./a11y/check";
import { pickAllTool } from "./fixtures/bar-tool";
import { openDraft } from "./fixtures/editor-draft";
import { skipGuide } from "./fixtures/guide";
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

test.describe("1440px", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("page width and whole page scale the page", async ({ page }, info) => {
    await openDraft(page);
    const shot = async (name: string) => {
      for (const theme of ["dark", "light"] as const) {
        await setTheme(page, theme);
        await axe(page, info, `zum-${name}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-1440-${theme}.png` });
      }
      await setTheme(page, "dark");
    };
    await shot("uobicajeno");

    await choose(page, "Širina stranice");
    await expect.poll(async () => {
      const { sheet, room } = await sizes(page);
      return Math.abs(room.width - sheet.width) < room.width * 0.02;
    }).toBe(true);
    await shot("sirina");

    await choose(page, "Cijela stranica");
    await expect.poll(() => onePage(page)).toBe(true);
    await shot("cijela");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  // Its own test: with the six axe passes above, one test ran past 30 s on a loaded CI runner.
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
