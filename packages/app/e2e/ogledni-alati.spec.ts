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
    await expect(modal.locator("header .ib")).toHaveCSS("border-radius", "8px");
    await expect(modal.locator(".structRow input").first()).not.toHaveCSS("margin-left", "0px");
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

  test("spuštanje tipkovnice nakon rotacije čuva tekst i vraća zaglavlje", async ({ page }) => {
    await page.goto("/aplikacija/ogledni-rad");
    const editor = page.locator("#writing");
    await editor.locator("p").first().tap();
    await expect(editor).toBeFocused();
    await page.keyboard.type("72941386");
    const close = page.locator('#dock [data-act="keyboard"]');
    for (const [width, height] of [[390, 844], [780, 360], [844, 390]] as const) {
      await page.setViewportSize({ width, height });
      await expect(editor).toBeFocused();
      await expect(close).toBeInViewport({ ratio: .99 });
      await expect.poll(() => close.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return Math.min(box.width, box.height);
      })).toBeGreaterThanOrEqual(44);
    }
    await close.tap();
    await expect(editor).not.toBeFocused();
    await expect(page.locator("#head")).toBeVisible();
    await expect(editor).toContainText("72941386");
    await expect(page.locator("#modal")).not.toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator("#dock .mob").first()).toBeVisible();
  });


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

test("ogledni rad · papir zadržava vlastitu boju teksta uz svijetlo sučelje", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/aplikacija/ogledni-rad");
  const text = page.locator("#writing p").first();
  await expect(text).toBeVisible({ timeout: 20_000 });
  const modal = page.locator("#modal");
  for (const paper of ["dark", "light"]) {
    await page.keyboard.press("Control+k");
    await modal.locator('[data-act="settings"]').click();
    await modal.locator("#themeUI").selectOption("light");
    await modal.locator("#paperUI").selectOption(paper);
    await modal.locator('[data-act="storeSettings"]').click();
    await expect(text).toHaveCSS("color", paper === "dark" ? "rgb(243, 239, 230)" : "rgb(40, 40, 36)");
    await page.keyboard.press("Control+k");
    await expect(modal.locator("#toolQuery")).toHaveCSS("background-color", "rgb(244, 243, 239)");
    await modal.locator('[data-act="structure"]').click();
    await expect(modal.locator(".structRow input").first()).toHaveCSS("accent-color", "rgb(128, 91, 32)");
    await modal.locator('header [data-act="close"]').click();
  }
});

test("ogledni rad · puna pohrana ne prikazuje spremljene bilješke", async ({ page }) => {
  await page.goto("/aplikacija/ogledni-rad");
  const status = page.locator("#saveLabel");
  await expect(status).toHaveText("Spremljeno");
  const save = async (value: string) => {
    await page.keyboard.press("Control+k");
    await page.locator('#modal [data-act="notes"]').click();
    await page.locator("#notepad").fill(value);
    await page.locator('#modal [data-act="storeNotes"]').click();
  };
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === sessionStorage && key === "ductura.ogledni-rad.v1" && !document.body.hasAttribute("data-test-recovered")) {
        throw new DOMException("Full", "QuotaExceededError");
      }
      set.call(this, key, value);
    };
  });
  await save("Prva bilješka");
  await expect(status).toHaveText("U memoriji");
  await page.evaluate(() => document.body.setAttribute("data-test-recovered", ""));
  await save("Druga bilješka");
  await expect(status).toHaveText("Spremljeno");
  await page.reload();
  await expect(status).toHaveText("Spremljeno");
  await page.keyboard.press("Control+k");
  await page.locator('#modal [data-act="notes"]').click();
  await expect(page.locator("#notepad")).toHaveValue("Druga bilješka");
});
