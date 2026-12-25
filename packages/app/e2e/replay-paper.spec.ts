// The sheet of the replay is the editor's sheet: one work opened in both has the same paper, the same type and the same pages at
// every width and on either theme of the sheet. Values are read from the drawn pages, so a rule changed on one side alone fails here.
import type { Locator, Page } from "@playwright/test";

import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { setTheme, settle } from "./a11y/check";
import { longWork, openInEditor } from "./fixtures/long-work";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

test.setTimeout(60_000);

/** The colour of the band between two pages, and of the ground the sheet lies on. */
const bandOn = (page: Page, article: string) => page.locator(article).first().evaluate((sheet) => {
  const colour = (el: Element) => getComputedStyle(el).backgroundColor;
  let ground = sheet.parentElement!;
  while (colour(ground) === "rgba(0, 0, 0, 0)" && ground.parentElement) ground = ground.parentElement;
  return { band: colour(sheet.querySelector(".ductura-page-gap:not([data-end]) > .ductura-page-gap__g")!), ground: colour(ground) };
});

/** What a reader sees of a sheet: the paper, each block's look, and the words every page starts with. */
async function sheetOf(page: Page, article: string, body: string) {
  return page.evaluate(([articleSelector, bodySelector]) => {
    const GAP = "ductura-page-gap";
    const sheet = document.querySelector<HTMLElement>(articleSelector!)!;
    const text = sheet.querySelector<HTMLElement>(bodySelector!)!;
    const style = getComputedStyle(sheet);
    // The type in thousandths of the page's width: the stage can leave the editor's sheet a pixel or two narrower.
    const type = (value: string) => Math.round((parseFloat(value) / sheet.clientWidth) * 1000);
    const blocks = [...text.querySelectorAll<HTMLElement>("p, h1, h2, h3, li, caption, th, td")].filter((el) => !el.closest(`.${GAP}`));
    // The last block of a page: a gap comes next, before any other block (the replay has bullets and quotes in elements of their own).
    const inOrder = [...text.querySelectorAll<HTMLElement>(`p, h1, h2, h3, li, caption, th, td, .${GAP}`)].filter((el) => !el.parentElement!.closest(`.${GAP}`));
    const endsPage = (el: HTMLElement) => inOrder.slice(inOrder.indexOf(el) + 1).find((next) => !el.contains(next))?.classList.contains(GAP) ?? false;
    const look = blocks.map((el) => {
      const s = getComputedStyle(el);
      const before = getComputedStyle(el, "::before");
      const number = before.content === "none" || el.dataset.chapterNumber === undefined ? "" : el.dataset.chapterNumber;
      const own = el.cloneNode(true) as HTMLElement;
      own.querySelectorAll(`.${GAP}`).forEach((gap) => gap.remove());
      return { text: own.textContent, number, family: s.fontFamily, size: type(s.fontSize), weight: s.fontWeight, italic: s.fontStyle, line: type(s.lineHeight),
        color: s.color, align: s.textAlign.replace("start", "left"), space: s.whiteSpace, hyphens: s.hyphens, spacing: Math.round((parseFloat(s.letterSpacing) || 0) / parseFloat(s.fontSize) * 1000),
        // A table's cells: the space in them and their lines.
        cell: el.matches("caption, th, td") ? [type(s.paddingLeft), type(s.paddingTop), s.borderStyle, s.verticalAlign] : null,
        above: Math.round(parseFloat(s.marginTop)),
        // Under the last block of a page there is only paper.
        below: endsPage(el) ? null : Math.round(parseFloat(s.marginBottom)) };
    });
    // The page starts with the text after a gap: the rest of the paragraph it cuts, or the next block.
    const after = (gap: Element) => {
      const range = document.createRange();
      range.setStartAfter(gap);
      range.setEndAfter(text.lastChild!);
      return range.toString().trim().slice(0, 40);
    };
    const gaps = [...text.querySelectorAll<HTMLElement>(`.${GAP}:not([data-end])`)].filter((gap) => gap.checkVisibility());
    const band = sheet.querySelector<HTMLElement>(`.${GAP}:not([data-end]) > .${GAP}__g`);
    const cells = [...text.querySelectorAll("caption, th, td")].map((el) => (el.getBoundingClientRect().width / sheet.getBoundingClientRect().width) * 100);
    return {
      cells, paper: { background: style.backgroundColor, ink: style.color, shadow: style.boxShadow, radius: style.borderRadius,
        // In millimetres of an A4 page, for the same reason.
        margins: ["left", "right"].map((side) => Math.round((parseFloat(style.getPropertyValue(`padding-${side}`)) / sheet.clientWidth) * 210)) },
      look, pages: gaps.map(after), numbers: [...gaps, sheet.querySelector(`.${GAP}[data-end]`)!].map((gap) => gap.textContent),
      band: Math.round(parseFloat(getComputedStyle(band!).height)),
    };
  }, [article, body] as const);
}

for (const paper of ["light", "dark"] as const) for (const width of [390, 768, 1024, 1440]) {
  test(`the same work has the same pages in the editor and in the replay, ${paper} sheet, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.addInitScript((sheet) => localStorage.setItem("ductus.sheetTheme", sheet), paper);
    const work = await longWork({ tables: true });

    await openInEditor(page, work.document);
    await settle(page);
    await expect(page.locator(".ProseMirror .ductura-page-gap").first()).toBeAttached();
    // The editor measures again a quarter of a second after the fonts and the window settle.
    await page.waitForTimeout(800);
    const editor = await sheetOf(page, "main > .sheet", ".ProseMirror");

    const { path } = await serveReplay(page, "student", work.replay);
    await page.goto(path + "?promjena=1");
    const replay = page.locator("[data-rp-window]");
    await replay.getByLabel("Položaj u zapisu").press("End");
    await expect(replay.getByRole("document")).toContainText("Završni ogledni odlomak");
    await settle(page);
    await page.waitForTimeout(500);
    const shown = await sheetOf(page, "[data-rp-window] article.sheet", '[class*="writing"]');

    expect(editor.pages.length).toBeGreaterThan(3);
    expect(shown.paper).toEqual(editor.paper);
    expect(shown.look).toEqual(editor.look);
    expect(editor.cells).toHaveLength(15);
    // In hundredths of the page: the stage's zoom rounds a cell by a part of a pixel.
    shown.cells.forEach((width, i) => expect(Math.abs(width - editor.cells[i]!), `cell ${i}`).toBeLessThan(0.3));
    expect(shown.pages).toEqual(editor.pages);
    expect(shown.numbers).toEqual(editor.numbers);
    expect(shown.band).toBe(editor.band);
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      const { band, ground } = await bandOn(page, "[data-rp-window] article.sheet");
      expect(band, `the band is the ground of the window, ${theme} theme`).toBe(ground);
    }
  });
}

test("a version opened in Povijest rada has the editor's paper, type and pages, and its change opens in view", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const work = await longWork();
  const saved = JSON.parse(work.document.toString()) as { nodes: { children: { text: string }[] }[] };
  const editorView = await openInEditor(page, work.document);
  await expect(editorView.locator(".ductura-page-gap").first()).toBeAttached();
  await page.waitForTimeout(800);
  const editor = await sheetOf(page, "main > .sheet", ".ProseMirror");
  // The saved version: the same work with another last paragraph.
  saved.nodes.at(-1)!.children[0]!.text = "Raniji ogledni završetak.";
  await page.route(/\/versions(-v2)?(\?.*)?$/u, (route) => route.fulfill({ json: { versions: [
    { kind: "checkpoint", revision: 2, savedMinute: "2026-11-02T10:00:00.000Z" }, { kind: "checkpoint", revision: 3, savedMinute: "2026-11-03T10:00:00.000Z" }], nextBeforeRevision: null } }));
  await page.route(/\/versions\/2$/u, (route) => route.fulfill({ json: { revision: 2, document: canonicalizeJcs(saved as never) } }));
  await page.locator('[data-rail-open="history"]').click();
  const dialog = page.getByRole("dialog").filter({ has: page.locator("[data-work-history]") });
  await dialog.getByRole("button", { name: /^Verzija 2/ }).click();
  // The only change stands pages below, and the two answers under it.
  await expect(dialog.locator("ins").first()).toBeInViewport();
  await expect(dialog.getByRole("button", { name: "Vrati ovu verziju" })).toBeInViewport();
  await dialog.getByRole("button", { name: "Tekst verzije" }).click();
  await settle(page);
  await page.waitForTimeout(500);
  const shown = await sheetOf(page, "[data-version-text] article.sheet", '[class*="writing"]');
  expect(shown.paper).toEqual(editor.paper);
  expect(shown.look.slice(0, -1)).toEqual(editor.look.slice(0, -1));
  expect(shown.pages).toEqual(editor.pages);
  expect(shown.band).toBe(editor.band);
  for (const theme of ["dark", "light"] as const) {
    await setTheme(page, theme);
    const { band, ground } = await bandOn(page, "[data-version-text] article.sheet");
    expect(band, `the band is the ground of the window, ${theme} theme`).toBe(ground);
  }
});

// The comparison above skips the last block of a page, and where a page ends depends on the machine's fonts.
for (const width of [390, 1440]) {
  test(`the source under a table has the editor's space below it wherever the page ends, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const work = await longWork({ tables: true });
    // In hundredths of the type: the stage's zoom rounds the editor's sheet by a part of a pixel.
    const below = (source: Locator) => source.evaluate((el) => {
      const style = getComputedStyle(el);
      return Math.round((parseFloat(style.marginBottom) / parseFloat(style.fontSize)) * 100);
    });
    await openInEditor(page, work.document);
    await settle(page);
    const editor = await below(page.locator(".ProseMirror [data-table-source]"));
    expect(editor).toBeGreaterThan(0);

    const { path } = await serveReplay(page, "student", work.replay);
    await page.goto(path + "?promjena=1");
    const replay = page.locator("[data-rp-window]");
    await replay.getByLabel("Položaj u zapisu").press("End");
    await expect.poll(() => below(replay.locator("[data-table-source]"))).toBe(editor);
  });
}

test("a larger text keeps whole lines in view beside the panel, and cuts a phone's sheet into pages anew", async ({ page }) => {
  const { path } = await serveReplay(page, "student", (await longWork()).replay);
  const replay = page.locator("[data-rp-window]");
  const sheet = replay.getByRole("document");
  const larger = async (width: number) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(path + "?promjena=37");
    await expect(sheet).toContainText("Završni ogledni odlomak");
    await replay.getByRole("button", { name: "Postavke", exact: true }).click();
    await replay.getByRole("button", { name: "Ostalo, Otvori", exact: true }).click();
    await replay.getByRole("group", { name: "Veličina teksta" }).getByRole("button", { name: "130 %" }).click();
  };
  await larger(1024);
  const outside = () => sheet.evaluate((el) => {
    const stage = el.closest<HTMLElement>("[style*='--tz']")!.getBoundingClientRect();
    const text = el.getBoundingClientRect();
    return Math.round(Math.max(stage.left - text.left, text.right - stage.right, 0));
  });
  await expect.poll(outside).toBe(0);

  // Each page is as high as before, so larger lines need more of them.
  await page.evaluate(() => localStorage.clear());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path + "?promjena=37");
  await expect(sheet).toContainText("Završni ogledni odlomak");
  const pages = sheet.locator(".ductura-page-gap:not([data-end])");
  await expect(pages.first()).toBeAttached();
  const before = await pages.count();
  await larger(390);
  await expect.poll(() => pages.count()).toBeGreaterThan(before);
});
