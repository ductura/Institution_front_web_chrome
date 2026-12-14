import { expect, test } from "./fixtures/test";

for (const width of [1440, 390]) {
  test(`ogledni rad · dijelovi rada i vlastito poglavlje na širini ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/aplikacija/ogledni-rad");
    const headings = page.locator("#writing h2");
    await expect(headings).toHaveCount(7, { timeout: 20_000 });
    await expect(page.locator("#head .primary")).toHaveCSS("font-family", /^"?Instrument/);
    await expect(page.locator("#writing")).toHaveCSS("font-family", /^"?Newsreader/);
    const modal = page.locator("#modal");
    if (width === 390) {
      await page.keyboard.press("Control+k");
    } else {
      await page.locator('[data-act="insert"]').click();
    }
    await modal.locator('[data-act="part"]').click();
    await expect(page.locator("#modalHeading")).toHaveText("Struktura rada");
    await modal.locator('[data-act="chapter"]').click();
    await expect(page.locator("#modalHeading")).toHaveText("Dodaj poglavlje");
    const add = modal.locator('[data-act="addChapter"]');
    await add.click();
    await expect(modal.getByRole("alert")).toHaveText("Upiši naslov.");
    await expect(page.locator("#toast")).not.toContainText("potreban način pisanja");
    await modal.locator("#newChapter").fill("Prilog uz istraživanje");
    await modal.locator("#place").selectOption({ index: 1 });
    await add.click();
    await expect(headings).toHaveCount(8);
    await expect(headings.first()).toHaveText("Prilog uz istraživanje");
    await expect(headings.nth(1)).toHaveText("Uvod");
    await page.reload();
    await expect(headings.first()).toHaveText("Prilog uz istraživanje", { timeout: 20_000 });
    await expect(headings).toHaveCount(8);
  });
}

test("ogledni rad · preuzimanje bez čekanja na prvu skriptu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const first = "**/ogledni-rad/vendor/icons.js";
  const last = "**/ogledni-rad/app.js";
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  await page.route(first, async (route) => {
    await blocked;
    await route.continue();
  });
  const requests = Promise.all([page.waitForRequest(first), page.waitForRequest(last)]);
  try {
    await Promise.all([requests, page.goto("/aplikacija/ogledni-rad", { waitUntil: "commit" })]);
    await expect(page.locator("#writing")).toHaveAttribute("contenteditable", "false");
  } finally {
    release();
  }
  await expect(page.locator("#writing h2")).toHaveCount(7, { timeout: 20_000 });
  await expect(page.locator("#writing")).toHaveAttribute("contenteditable", "true");
  await expect(page.locator('script[src$="/ogledni-rad/app.js"]')).toHaveCount(1);
});

test.describe("Mobilna tipkovnica", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("dodir gumba vraća traku bez gubitka teksta", async ({ page }) => {
    await page.goto("/aplikacija/ogledni-rad");
    const editor = page.locator("#writing");
    await editor.locator("p").first().tap();
    await expect(editor).toBeFocused();
    await page.keyboard.type("72941386");
    await page.locator('#dock [data-act="keyboard"]').tap();
    await expect(editor).not.toBeFocused();
    await expect(page.locator("body")).not.toHaveClass(/\btyping\b/);
    await expect(page.locator("#dock .mob").first()).toBeVisible();
    await expect(editor).toContainText("72941386");
    await expect(page.locator("#modal")).not.toBeVisible();
  });
});
