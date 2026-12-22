import { readFile } from "node:fs/promises";
import { readZip } from "../app/ogledni-rad/exercise-archive.js";
import { expect, test } from "./fixtures/test";

for (const { profile, intro, labels, formats, position } of [
  { profile: "fpzg-politologija-diplomski", intro: true, labels: ["", "I", "1", "2"], formats: ["", "upperRoman", "decimal"], position: "center" },
  { profile: "biolos-zavrsni", intro: true, labels: ["", "", "1", "2"], formats: ["", "", "decimal"], position: "right" },
  { profile: "mef-doktorski", intro: false, labels: ["", "", ""], formats: ["", ""], position: "center" },
  { profile: "nepoznat", intro: true, labels: ["1", "2", "3"], formats: ["decimal", "decimal"], position: "center" },
]) {
  test(`ogledni rad · izvoz i numeracija za ${profile}`, async ({ page }) => {
    await page.goto("/aplikacija/ogledni-rad");
    await expect(page.locator("#writing h2")).toHaveCount(7, { timeout: 20_000 });
    await page.evaluate(({ profile, intro }) => {
      const key = "ductura.ogledni-rad.v1";
      const state = JSON.parse(sessionStorage.getItem(key)!);
      const sample = state.works[0];
      sample.profile = profile;
      sample.fields.cover = true;
      const manual = '<p data-page="1"></p>';
      sample.html = "<h2>Sažetak</h2><p>O temi</p>";
      if (profile.startsWith("fpzg-")) sample.html += manual;
      if (intro) sample.html += "<h2>1. Uvod</h2><p>Početak</p>";
      sample.html += manual + "<h2>Zaključak</h2><p>Kraj</p>";
      sessionStorage.setItem(key, JSON.stringify(state));
    }, { profile, intro });
    await page.reload();
    await expect(page.locator("#writing h2").first()).toHaveText("Sažetak", { timeout: 20_000 });
    await expect(page.locator("#paper [data-page-number]")).toHaveText(labels);
    const showExport = async () => {
      await page.keyboard.press("Control+k");
      await page.locator('#modal [data-act="export"]').click();
    };
    await showExport();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator('#modal [data-act="docx"]').click(),
    ]);
    const parts = await readZip(await readFile(await download.path()), { maxTotalDecompressed: 1_000_000 });
    const xml = (name: string) => new TextDecoder().decode(parts.find((p) => p.name === "word/" + name + ".xml")!.data);
    const doc = xml("document");
    const sections = doc.match(/<w:sectPr>.*?<\/w:sectPr>/gs) ?? [];
    expect(sections.map((s) => s.match(/w:pgNumType w:fmt="(\w+)"/)?.[1] ?? "")).toEqual(formats);
    expect(sections.map((s) => s.includes("w:footerReference"))).toEqual(formats.map(Boolean));
    expect(sections.map((s) => s.includes('w:start="1"'))).toEqual(formats.map((f, i) => !!f && f !== formats[i - 1]));
    expect(doc.match(/<w:br w:type="page"/g)).toHaveLength(1);
    expect(doc).not.toContain("1. 1. Uvod");
    if (formats.includes("decimal")) {
      expect(xml("footer1")).toContain('w:instr="PAGE"');
      expect(xml("footer1")).toContain(`w:jc w:val="${position}"`);
    }

    await page.evaluate(() => { window.print = () => {}; });
    await showExport();
    await page.locator('#modal [data-act="print"]').click();
    await expect(page.locator("#printRoot > div")).toHaveCount(formats.length);
    await expect(page.locator("#printRoot [data-page]")).toHaveCount(1);
    await expect(page.locator("#printRoot > div").last()).toContainText("Kraj");
    const printStyles = await page.evaluate(() => document.adoptedStyleSheets
      .flatMap((sheet) => Array.from(sheet.cssRules, (rule) => rule.cssText))
      .filter((rule) => rule.includes("#printRoot")).join(" "));
    expect(printStyles.includes("upper-roman")).toBe(formats.includes("upperRoman"));
    expect(printStyles.includes(`@bottom-${position}`)).toBe(formats.includes("decimal"));
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  });
}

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

test("mentor zoom and adjacent tools have separate tap targets on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/aplikacija/ogledni-rad");
  await page.getByRole("button", { name: "Prikaz mentora", exact: true }).click();
  const tools = page.locator("#app.teacher #tools");
  const zoom = tools.locator(".textZoom");
  await expect(zoom).toHaveText("100 %");
  await expect(tools.getByRole("button", { name: "Verzije rada" })).toBeVisible();
  await expect(tools.getByRole("button", { name: "Dodaj komentar" })).toBeVisible();
  const larger = tools.getByRole("button", { name: "Povećaj tekst" });
  for (let step = 0; step < 7; step++) await larger.click();
  await expect(zoom).toHaveText("170 %");
  expect(await zoom.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await zoom.click();
  await expect(zoom).toHaveText("100 %");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  for (const width of [320, 360, 375, 390, 412, 430, 481, 620, 621]) {
    await page.setViewportSize({ width, height: 844 });
    const buttons = tools.locator("button:visible");
    await expect(buttons).toHaveCount(8);
    expect(await tools.locator(".toolbelt").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    for (const button of await buttons.all()) {
      await button.scrollIntoViewIfNeeded();
      expect(await button.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return rect.width >= 36 && rect.height >= 38 && el.contains(hit);
      })).toBe(true);
    }
    await tools.getByRole("button", { name: "Smanji tekst" }).click();
    await expect(zoom).toHaveText("90 %");
    await larger.click();
    await expect(zoom).toHaveText("100 %");
  }
});
