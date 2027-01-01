// ED-CIJELI (C-60): tables in the student editor (a work in the new document form, v4). "Umetni, Tablica" inserts a table
// from the dialog; while a table is selected the cell bar ("Uređivanje tablice") adds a row and merges cells; a click on
// a cell chooses it, shift plus click extends the rectangle. Every value is invented; evidence/open is answered with
// the shared v4 fixture as in editor-cross-reference.spec.ts.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { tableHr } from "../src/host/editor/table/messages.hr";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";
import { setTheme } from "./a11y/check";
import { clickBarTool } from "./fixtures/bar-tool";
import { barItem, pressBarItem, tableBar as bar } from "./fixtures/table-bar";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "heading") node.level = 2;
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}

async function openWork(page: Page, formatRules?: object, version: 4 | 5 = 4, from: typeof manuscript = manuscript) {
  const jcs = canonicalizeJcs({ ...from, schemaVersion: version });
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    if (formatRules && path.endsWith("/format-rules/v3")) return route.fulfill({ json: formatRules });
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: version, revisionZeroHash: version === 5 ? REVISION_ZERO_V5_SHA256 : REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"),
      document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

const cellOf = (page: Page, tableIndex: number, row: number, column: number) =>
  page.locator('[data-atom="table"]').nth(tableIndex).locator(`[data-row="${row}"][data-col="${column}"]`);
const rowsOf = (page: Page, tableIndex: number) => page.locator('[data-atom="table"]').nth(tableIndex).locator("tr");

test.use({ viewport: { width: 1440, height: 900 } });

test("Umetni, Tablica inserts a table, and the cell bar adds a row to it", async ({ page }) => {
  const editor = await openWork(page);
  const tables = editor.locator('[data-atom="table"]');
  await expect(tables).toHaveCount(1);

  await editor.locator("p").first().click();
  await clickBarTool(page, "insert", /^Umetni\b/u);
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Tablica\b/u }).click();
  const dialog = page.getByRole("dialog", { name: "Tablica", exact: true });
  await dialog.locator('[data-square="2,2"]').hover();
  await expect(dialog.getByRole("status")).toHaveText("2 × 2");
  await dialog.locator('[data-square="2,2"]').click();
  await expect(dialog).toHaveCount(0);
  await expect(tables).toHaveCount(2);
  await expect(page.locator('.ProseMirror [data-atom="table"] [data-row="0"][data-col="0"]:focus')).toHaveCount(1);
  for (const [n, text] of ["Mlin", "Godina", "Sintetični mlin", "1901"].entries()) {
    if (n) await page.keyboard.press("Tab");
    await page.keyboard.type(text);
  }

  // The new table is the first one in the text (inserted at the caret in the first paragraph) or the last: find it by its words.
  const index = (await tables.nth(0).textContent())?.includes("Sintetični mlin") ? 0 : 1;
  await expect(tables.nth(index)).toContainText("1901");
  const before = await rowsOf(page, index).count();
  expect(before).toBe(2);

  await cellOf(page, index, 1, 0).click();
  await expect(bar(page)).toBeVisible();
  await expect(bar(page).getByRole("toolbar", { name: "Uređivanje tablice" })).toBeVisible();
  await expect(bar(page).locator("[data-table-bar-cell]")).toContainText("Odabrana ćelija: 2. redak, 1. stupac.");
  await pressBarItem(page, "Redak", "Dodaj redak");
  await expect(rowsOf(page, index)).toHaveCount(before + 1);
});

test("an empty table looks like one at once: its lines everywhere, the pale places of the title and the source on the screen only", async ({ page }) => {
  const editor = await openWork(page);
  await editor.locator("p").first().click();
  await clickBarTool(page, "insert", /^Umetni\b/u);
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Tablica\b/u }).click();
  await expect(page.locator("[data-table-grid]")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  const table = editor.locator('[data-atom="table"]').first();
  await expect(table.locator("tr")).toHaveCount(4);
  await expect(table.locator("th").first()).toBeFocused();
  const cell = table.locator("td").first();
  const widths = await table.locator("th").evaluateAll((all) => all.map((x) => Math.round(x.getBoundingClientRect().width)));
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
  expect((await cell.boundingBox())!.height).toBeGreaterThan(15);
  await expect(cell).toHaveCSS("background-image", /gradient/u);
  const source = table.locator("[data-table-source]");
  await expect(source).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(cell).toHaveCSS("background-image", /gradient/u);
  await expect(source).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await source.click();
  await expect(source.getByRole("textbox", { name: "Izvor" })).toBeFocused();
  await page.keyboard.type("izrada autora");
  await page.keyboard.press("Enter");
  await expect(source).toHaveText("Izvor: izrada autora");
});

test.describe("Mobile column-width preview", () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const width of [320, 390, 430]) {
    test(`preview stays operable at ${width}px and never changes the table`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const editor = await openWork(page);
      const table = editor.locator('[data-atom="table"]').first();
      const contents = () => table.locator("tr").evaluateAll(rows => rows.map(row =>
        Array.from(row.querySelectorAll("td, th"), cell => ({
          text: cell.textContent,
          colspan: cell.getAttribute("colspan"),
          rowspan: cell.getAttribute("rowspan"),
          style: cell.getAttribute("style"),
        })),
      ));
      const before = await contents();
      await cellOf(page, 0, 2, 0).tap();
      const commits: string[] = [];
      page.on("request", request => {
        if (request.method() === "POST" && new URL(request.url()).pathname === "/api/v1/evidence/commit") commits.push(request.url());
      });
      const title = "Pregled širine stupaca";
      await pressBarItem(page, "Više za tablicu", title);
      const preview = page.getByRole("dialog", { name: title, exact: true });
      const slider = preview.getByRole("slider", { name: "Širina stupca 1", exact: true });
      await expect(slider).toHaveAttribute("aria-valuenow", "100");
      await expect.poll(() => slider.evaluate(element => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return rect.width >= 44 && rect.height >= 44 && element.contains(hit);
      })).toBe(true);
      await slider.press("ArrowRight");
      await expect(slider).toHaveAttribute("aria-valuenow", "101");
      await page.setViewportSize({ width: 844, height: width });
      await expect(preview).toBeVisible();
      await expect(slider).toHaveAttribute("aria-valuenow", "101");
      await preview.getByRole("button", { name: "Zatvori pregled", exact: true }).tap();
      await expect(preview).toBeHidden();
      await expect.poll(contents).toEqual(before);
      expect(commits).toEqual([]);
    });
  }
});

/** The server's answer with the rules of a faculty. */
const facultyRules = (rules: readonly object[], more: object = {}) => ({
  wordMin: null, wordMax: null, minSources: 0, requiredSections: ["Uvod"], citationStyle: "fpzg", font: null, size: null, spacing: null,
  facultyRules: { profileId: "primjer", packageVersion: "1.0.0", citationStyle: null, rules, ...more },
});
/** The page rules of a faculty that has confirmed one rule about its tables and pictures. */
const facultyRule = (name: string, value: object) =>
  facultyRules([{ ruleId: `primjer--${name}`, category: "elements", label: "Tablice", status: "verified", value }]);

for (const width of [1440, 390]) {
  for (const three of [false, true]) {
    test(`a table stands as wide as the text, its title on one line, ${three ? "with the three lines its faculty asks for" : "with a line around every cell"} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const editor = await openWork(page, three ? facultyRules([], { tableLines: "three" }) : undefined);
      const table = editor.locator('[data-atom="table"]').first();
      await expect(table.locator("caption")).toHaveText(/^Tablica 1\. ./u);
      await expect(table.locator("[data-table-source]")).toHaveText("Izvor: izrada autora");
      const look = () => table.evaluate((block) => {
        const css = (element: Element) => getComputedStyle(element);
        const grid = block.querySelector("table")!, caption = block.querySelector("caption")!, cells = [...block.querySelectorAll("th, td")];
        const words = document.createRange();
        words.selectNodeContents(caption);
        /** The lines a cell draws in its background, in the colour of its text or fainter: no row grows by them. */
        const drawn = (cell: Element) => css(cell).backgroundImage.split("linear-gradient").length - 1 === 3
          ? css(cell).backgroundImage.includes(`linear-gradient(${css(cell).color}`) ? "strong" : "faint" : "none";
        return {
          wide: Math.abs(grid.getBoundingClientRect().width - block.getBoundingClientRect().width) < 2,
          titleLines: new Set([...words.getClientRects()].map((box) => Math.round(box.top))).size,
          sourceUnder: block.querySelector("[data-table-source]")!.getBoundingClientRect().top >= grid.getBoundingClientRect().bottom - 1,
          lines: [css(grid).borderTopStyle, css(block.querySelector("th")!).borderBottomStyle, css(grid).borderBottomStyle],
          between: [...new Set(cells.map(drawn))],
        };
      });
      await expect.poll(look).toEqual({ wide: true, titleLines: 1, sourceUnder: true, lines: ["solid", three ? "solid" : "none", "solid"], between: [three ? "faint" : "strong"] });
    });
  }
}

test("the three lines a faculty asks for stay when the student chooses other borders", async ({ page }) => {
  await openWork(page, facultyRules([], { tableLines: "three" }), 5);
  await cellOf(page, 0, 2, 0).click();
  await pressBarItem(page, "Izgled", tableHr.linesNone);
  const table = page.locator('[data-atom="table"]').first().locator("table");
  await expect(table).toHaveAttribute("data-lines", "none");
  await expect(table).toHaveCSS("border-top-style", "solid");
  await expect(table.locator("th").first()).toHaveCSS("border-bottom-style", "solid");
});

test("the faculty's confirmed rule puts a table's title under it and a picture's above, the source last", async ({ page }) => {
  const editor = await openWork(page, facultyRule("element-caption-rules", { captionPosition: { table: "below", figure: "above" } }));
  const tops = (block: string, parts: string[]) => editor.locator(block).first().evaluate((element, selectors) =>
    selectors.map((selector) => Math.round(element.querySelector(selector)!.getBoundingClientRect().top)), parts);
  const rising = (values: number[]) => values.every((value, i) => i === 0 || value > values[i - 1]!);
  await expect.poll(async () => rising(await tops('[data-atom="table"]', ["tbody", "caption", "[data-table-source]"]))).toBe(true);
  await expect.poll(async () => rising(await tops("figure[data-image]", ["figcaption", "div"]))).toBe(true);
});

/** The parts of the text the plate lies over: every line of text, title and cell that is in sight on the stage. */
const covered = (page: Page) => bar(page).evaluate((plate) => {
  const stage = document.querySelector("[data-work-scroll]")!.getBoundingClientRect(), own = plate.getBoundingClientRect();
  return [...document.querySelectorAll(".ProseMirror :is(p, h1, h2, h3, h4, li, pre, figure, caption, td, th)")].filter((part) => {
    const box = part.getBoundingClientRect();
    return box.width > 0 && box.left < own.right && box.right > own.left
      && Math.max(box.top, stage.top) < own.bottom && Math.min(box.bottom, stage.bottom) > own.top;
  }).map((part) => `${part.tagName} ${part.textContent?.slice(0, 30)}`);
});

test("in a table taller than the window the colours open in sight, with the cell they paint", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 520 });
  // Prepare the tall table before opening the work. The insertion test above exercises Add row.
  const tall = structuredClone(manuscript);
  const data = tall.nodes.find((node) => node.type === "table");
  if (!data) throw new Error("Missing table in fixture");
  while (data.rows.length < 17) data.rows.push(data.rows[0]!.map(() => ""));
  await openWork(page, undefined, 4, tall);
  const table = page.locator('[data-atom="table"]').first();
  await expect(rowsOf(page, 0)).toHaveCount(17);
  await cellOf(page, 0, 2, 1).click();
  const cell = cellOf(page, 0, 16, 1);
  await cell.click();
  // At once: the stage scrolls smoothly on its own, and the menu would open while it still moves.
  await table.evaluate((el) => { el.closest("[data-work-scroll]")!.scrollBy({ top: -300, behavior: "instant" }); });
  await bar(page).getByRole("button", { name: "Boje", exact: true }).click();
  await expect(page.getByRole("menu", { name: "Boje", exact: true })).toBeInViewport({ ratio: 1 });
  await expect(cell).toBeInViewport({ ratio: 1 });
  expect(await cell.evaluate((el) => { const box = el.getBoundingClientRect(); const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2); return hit && el.contains(hit) ? "the cell" : hit?.outerHTML.slice(0, 160); })).toBe("the cell");
});

test("a menu of the plate is opaque, in the plate's colour and shadow", async ({ page }) => {
  await openWork(page);
  await cellOf(page, 0, 2, 1).click();
  const look = (element: Element) => { const css = getComputedStyle(element); return [css.backgroundColor, css.backgroundImage, css.boxShadow]; };
  const plate = await page.locator("[data-object-plate]").evaluate(look);
  await bar(page).getByRole("button", { name: "Redak", exact: true }).click();
  expect(await page.getByRole("menu", { name: "Redak", exact: true }).evaluate(look)).toEqual(plate);
  expect(plate[0]).toMatch(/^rgb\(/u);
});

test("the plate stands beside the text, never over it, and never moves the sheet", async ({ page }) => {
  await openWork(page);
  const table = page.locator('[data-atom="table"]').first();
  const cell = cellOf(page, 0, 2, 1);
  for (const width of [1440, 1250, 1050, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator('.ProseMirror[contenteditable="true"] p').first().click();
    const place = () => table.evaluate((element) => Math.round(element.getBoundingClientRect().top));
    // The window has just changed its width: wait until the sheet stands still, and only then bring the table in.
    const still = async () => {
      let last = Number.NaN;
      await expect.poll(async () => { const was = last; last = await place(); return last === was; }, { intervals: [250] }).toBe(true);
      return last;
    };
    await still();
    await cell.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
    const before = await still();
    await cell.click();
    await expect(bar(page)).toHaveAttribute("data-shown", "true");
    await expect(bar(page)).toHaveAttribute("data-place", width > 1000 ? "side" : "foot");
    await expect(bar(page)).toHaveCSS("opacity", "1");
    expect(await covered(page), `under the plate at ${width} px`).toEqual([]);
    expect(await place(), `sheet at ${width} px`).toBe(before);
    const box = (await bar(page).boundingBox())!;
    expect(box.x, `plate at ${width} px`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `plate at ${width} px`).toBeLessThanOrEqual(width);
    expect(await bar(page).getByRole("toolbar").getByRole("button").count()).toBe(width === 390 ? 5 : 7);
    for (const hint of ["[data-table-keys]", "[data-table-bar-cell]"]) {
      await expect(bar(page).locator(hint)).not.toBeEmpty();
      const said = (await bar(page).locator(hint).boundingBox())!;
      expect(Math.max(said.width, said.height), `${hint} is not shown`).toBeLessThanOrEqual(1);
    }
    // It stays while the cell is written in, and goes away with the mouse and the caret.
    await page.keyboard.type("7");
    await expect(bar(page)).toHaveAttribute("data-shown", "true");
    expect(await covered(page), `under the plate at ${width} px while writing`).toEqual([]);
  }
});

test("the plate comes with the mouse and stays on the way to its tools", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openWork(page);
  const cell = cellOf(page, 0, 2, 2);
  await cell.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
  await cell.hover();
  await expect(bar(page)).toHaveAttribute("data-shown", "true");
  const changes = await bar(page).evaluateHandle((plate) => {
    const seen: (string | null)[] = [];
    new MutationObserver(() => seen.push(plate.getAttribute("data-shown"))).observe(plate, { attributeFilter: ["data-shown"] });
    return seen;
  });
  const tool = (await bar(page).getByRole("button", { name: "Boje", exact: true }).boundingBox())!;
  // Slowly, as a hand may: the way runs under this low table for longer than the plate waits before it goes.
  const from = (await cell.boundingBox())!, to = { x: tool.x + tool.width / 2, y: tool.y + tool.height / 2 };
  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  for (let n = 1; n <= 60; n += 1) {
    await page.mouse.move(start.x + (to.x - start.x) * n / 60, start.y + (to.y - start.y) * n / 60);
    await page.waitForTimeout(25);
  }
  await page.waitForTimeout(700);
  expect((await changes.jsonValue()).filter((shown) => shown !== "true")).toEqual([]);
  await expect(bar(page)).toHaveAttribute("data-shown", "true");
  const stage = (await page.locator("[data-work-scroll]").boundingBox())!;
  await page.mouse.move(stage.x + stage.width - 60, stage.y + 10);
  await expect(bar(page)).toHaveCount(0);
});

test.describe("the plate acts on the table the student works in, wherever the mouse is", () => {
  const counts = (page: Page) => page.locator('.ProseMirror [data-atom="table"]').evaluateAll((all) => all.map((one) => one.querySelectorAll("tr").length));
  /** Two tables one under the other, both in sight. */
  async function two(page: Page) {
    const editor = await openWork(page);
    await editor.locator("p").first().click();
    await clickBarTool(page, "insert", /^Umetni\b/u);
    await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Tablica\b/u }).click();
    const dialog = page.getByRole("dialog", { name: "Tablica" });
    await dialog.locator('[data-square="3,2"]').click();
    await expect(page.locator('.ProseMirror [data-atom="table"]')).toHaveCount(2);
    await cellOf(page, 1, 0, 0).scrollIntoViewIfNeeded();
    return counts(page);
  }

  test("the keyboard: Alt+F10 goes to the table with the focus while the mouse rests over the other", async ({ page }) => {
    const [first, second] = await two(page);
    await cellOf(page, 1, 0, 0).hover();
    await expect(bar(page)).toHaveAttribute("data-shown", "true");
    await cellOf(page, 0, 1, 0).focus();
    await cellOf(page, 1, 1, 0).hover();
    await page.waitForTimeout(300);
    await page.keyboard.press("Alt+F10");
    await page.keyboard.press("Escape");
    await expect(cellOf(page, 0, 1, 0)).toBeFocused();
    await page.keyboard.press("Alt+F10");
    await pressBarItem(page, "Redak", "Ukloni redak");
    await expect.poll(() => counts(page)).toEqual([first! - 1, second]);
  });

  test("the mouse: an open menu keeps its table while the mouse crosses the other", async ({ page }) => {
    const [first, second] = await two(page);
    // Only the mouse is in the first table: the focus stays in the text.
    await page.locator(".ProseMirror p").first().click();
    const from = cellOf(page, 0, 1, 0);
    const to = cellOf(page, 1, 1, 0);
    // Let fonts and pagination settle, then centre the pair rather than leaving the second
    // cell on the clipping edge. Playwright's hover can otherwise scroll and dismiss a menu.
    await page.evaluate(async () => { await document.fonts.ready; });
    const cells = from.or(to);
    await cells.evaluateAll(([a, b]) => {
      const stage = a!.closest<HTMLElement>("[data-work-scroll]")!;
      const room = stage.getBoundingClientRect();
      const mid = (a!.getBoundingClientRect().top + b!.getBoundingClientRect().bottom) / 2;
      stage.scrollBy({ top: (mid - room.top - room.height / 2) * stage.offsetHeight / room.height, behavior: "instant" });
    });
    const settled = () => cells.evaluateAll(async (pair) => {
      if (pair.length !== 2) return false;
      const stage = pair[0]!.closest("[data-work-scroll]")!;
      const geometry = () => [stage.scrollTop, ...pair.flatMap((cell) => {
        const { x, y, width, height } = cell.getBoundingClientRect();
        return [x, y, width, height];
      })];
      const before = geometry();
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      return pair.every((cell) => cell.isConnected) && geometry().every((value, i) => value === before[i]);
    });
    await expect.poll(settled).toBe(true);
    await expect(from).toBeInViewport({ ratio: 1 });
    await expect(to).toBeInViewport({ ratio: 1 });
    await from.hover();
    await expect(bar(page)).toHaveAttribute("data-shown", "true");
    const item = await barItem(page, "Redak", "Ukloni redak");
    const opener = bar(page).getByRole("button", { name: "Redak", exact: true });
    await expect(opener).toHaveAttribute("aria-expanded", "true");
    // The menu itself can shift the stage. Move to a hit-tested point without scrolling again.
    await expect.poll(settled).toBe(true);
    const target = await to.evaluate((cell) => {
      const box = cell.getBoundingClientRect();
      const stage = cell.closest("[data-work-scroll]")!;
      const y = Math.floor(box.top + box.height / 2);
      for (const fraction of [0.5, 0.9, 0.1]) {
        const x = Math.floor(box.left + box.width * fraction);
        if (cell.contains(document.elementFromPoint(x, y))) return { x, y, scroll: stage.scrollTop };
      }
      throw new Error("The second cell is not reachable with the mouse");
    });
    await page.mouse.move(target.x, target.y, { steps: 8 });
    // Keep the original observation window beyond the plate's hide timer.
    await page.waitForTimeout(700);
    expect(await to.evaluate((cell) => cell.matches(":hover"))).toBe(true);
    expect(await to.evaluate((cell) => cell.closest("[data-work-scroll]")!.scrollTop)).toBe(target.scroll);
    await expect(opener).toHaveAttribute("aria-expanded", "true");
    await expect(item).toBeVisible();
    await item.click();
    await expect.poll(() => counts(page)).toEqual([first! - 1, second]);
  });
});

test.describe("the plate and the keyboard of a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("stands above the keyboard, with the cell in sight, and goes back down with it", async ({ page }) => {
    // The keyboard of a phone covers the page and shrinks only the visual viewport.
    await page.addInitScript(() => {
      Object.defineProperty(window, "visualViewport", { value: Object.assign(new EventTarget(), { height: 844, width: 390, offsetTop: 0, offsetLeft: 0, pageTop: 0, pageLeft: 0, scale: 1 }) });
    });
    await openWork(page);
    const cell = cellOf(page, 0, 1, 0);
    await cell.tap();
    await expect(bar(page)).toHaveAttribute("data-shown", "true");
    const bottom = async () => { const box = (await bar(page).boundingBox())!; return box.y + box.height; };
    const keyboard = (height: number) => page.evaluate((to) => {
      Object.assign(window.visualViewport!, { height: to });
      window.visualViewport!.dispatchEvent(new Event("resize"));
    }, height);
    const before = await bottom();
    await keyboard(500);
    await expect.poll(bottom).toBeLessThanOrEqual(500);
    const at = (await cell.boundingBox())!, plate = (await bar(page).boundingBox())!;
    expect(at.y).toBeGreaterThan(0);
    expect(at.y + at.height).toBeLessThanOrEqual(plate.y);
    await keyboard(844);
    await expect.poll(bottom).toBeCloseTo(before, 0);
  });
});

test("on a phone the chosen cell moves up from under the plate", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openWork(page);
  const cell = cellOf(page, 0, 2, 0);
  await cell.evaluate((element) => {
    const stage = element.closest("[data-work-scroll]")!;
    stage.scrollBy({ top: element.getBoundingClientRect().bottom - stage.getBoundingClientRect().bottom + 2, behavior: "instant" });
  });
  await cell.click();
  await expect(bar(page)).toHaveAttribute("data-place", "foot");
  await expect.poll(async () => { const line = (await cell.boundingBox())!; return (await bar(page).boundingBox())!.y - line.y - line.height; }).toBeGreaterThanOrEqual(0);
});

test("a command that cannot run stays in its menu, unavailable, and the keyboard goes through the menu", async ({ page }) => {
  await openWork(page);
  await cellOf(page, 0, 2, 0).click();
  const merge = await barItem(page, "Ćelije", "Spoji ćelije");
  await expect(merge).toHaveAttribute("aria-disabled", "true");
  await expect(merge).not.toHaveAttribute("aria-busy", "true");
  await merge.click({ force: true });
  await expect(cellOf(page, 0, 2, 0)).not.toHaveAttribute("colspan", "2");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  // With the mouse the caret stays in the cell, also after a command that draws the table again.
  await expect(cellOf(page, 0, 2, 0)).toBeFocused();
  await pressBarItem(page, "Boje", "zelena");
  await expect(cellOf(page, 0, 2, 0)).toHaveCSS("background-color", "rgb(217, 242, 208)");
  await expect(cellOf(page, 0, 2, 0)).toBeFocused();
  const rows = await rowsOf(page, 0).count();
  const opener = bar(page).getByRole("button", { name: "Redak", exact: true });
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Umetni redak iznad", exact: true })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(rowsOf(page, 0)).toHaveCount(rows + 1);
});

test("the cell bar merges a chosen rectangle and splits it again", async ({ page }) => {
  await openWork(page);
  // The fixture table: rows 0 to 2, three columns; row 1 columns 0 and 1 are already merged, row 2 is free.
  await expect(cellOf(page, 0, 2, 0)).toContainText("Drugi Grad");
  await cellOf(page, 0, 2, 0).click();
  await expect(bar(page)).toBeVisible();
  // One cell chosen: nothing to merge yet.
  await expect(await barItem(page, "Ćelije", "Spoji ćelije")).toBeDisabled();
  await page.keyboard.press("Escape");

  await cellOf(page, 0, 2, 1).click({ modifiers: ["Shift"] });
  await expect(bar(page).locator("[data-table-bar-cell]")).toContainText("Odabrana ćelija: 3. redak, 2. stupac.");
  const merge = await barItem(page, "Ćelije", "Spoji ćelije");
  await expect(merge).toBeEnabled();
  await merge.click();

  // The merged cell spans two columns now, so the bar offers to split it.
  await expect(cellOf(page, 0, 2, 0)).toHaveAttribute("colspan", "2");
  await pressBarItem(page, "Ćelije", "Razdvoji ćelije");
  await expect(cellOf(page, 0, 2, 0)).not.toHaveAttribute("colspan", "2");
  await expect(await barItem(page, "Ćelije", "Spoji ćelije")).toBeVisible();
});

test.describe("Touch table selection", () => {
  test.use({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });

  test("a range can be cancelled, merged and split without Shift", async ({ page }) => {
    await openWork(page);
    const cancel = bar(page).getByRole("button", { name: "Odustani od raspona", exact: true });
    const first = cellOf(page, 0, 2, 0);
    const last = cellOf(page, 0, 2, 1);
    await first.tap();
    for (const tool of await bar(page).getByRole("button").all()) {
      const box = (await tool.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    await pressBarItem(page, "Ćelije", "Odaberi raspon");
    await expect(bar(page).locator("[data-says]")).toContainText("Odaberite zadnju ćeliju.");
    await expect(cancel).toBeInViewport({ ratio: 0.99 });
    await last.tap();
    await expect(bar(page).locator("[data-table-bar-cell]")).toContainText("Raspon 1 × 2");
    await expect(page.locator("[data-range-cell]")).toHaveCount(2);
    await expect(cancel).toBeInViewport({ ratio: 0.99 });
    await cancel.tap();
    await expect(page.locator("[data-range-cell]")).toHaveCount(0);
    await expect(await barItem(page, "Ćelije", "Spoji ćelije")).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(first).not.toHaveAttribute("colspan", "2");
    await pressBarItem(page, "Ćelije", "Odaberi raspon");
    await first.tap();
    await pressBarItem(page, "Ćelije", "Spoji ćelije");
    await expect(first).toHaveAttribute("colspan", "2");
    await expect(first).toContainText("Drugi Grad");
    await pressBarItem(page, "Ćelije", "Razdvoji ćelije");
    await expect(first).not.toHaveAttribute("colspan", "2");
    await expect(last).toBeVisible();
    await expect(cancel).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
});

test.describe("Several cells (ED-POB-85)", () => {
  const chosen = (page: Page) => page.locator("[data-range-cell]");
  const drag = async (page: Page, from: [number, number], to: [number, number]) => {
    const a = (await cellOf(page, 0, ...from).boundingBox())!, b = (await cellOf(page, 0, ...to).boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
    await page.mouse.up();
  };

  test("a drag chooses cells, Delete empties them and one undo brings the text back", async ({ page }) => {
    await openWork(page);
    const first = cellOf(page, 0, 2, 0), last = cellOf(page, 0, 2, 2);
    await first.scrollIntoViewIfNeeded();
    const before = [await first.textContent(), await last.textContent()];
    expect(before.join("")).not.toBe("");
    // The first press in the table: the bar opens only after the release, so the sheet stays under the mouse.
    await drag(page, [2, 0], [2, 2]);
    await expect(chosen(page)).toHaveCount(3);
    await expect(first).toBeFocused();
    await expect(last).not.toHaveCSS("box-shadow", "none");
    expect(await page.evaluate(() => String(getSelection()))).toBe("");
    await expect(bar(page).locator("[data-table-bar-cell]")).toContainText("Raspon 1 × 3.");
    await page.keyboard.press("Delete");
    await expect(first).toHaveText("");
    await expect(last).toHaveText("");
    await page.keyboard.press("Control+z");
    await expect(first).toHaveText(before[0]!);
    await expect(last).toHaveText(before[1]!);
    // Writing in a cell goes back the same way, and the caret stays in the cell.
    await page.keyboard.press("Escape");
    await page.keyboard.type(" novo");
    await expect(first).toHaveText(`${before[0]} novo`);
    await page.keyboard.press("Control+z");
    await expect(first).toHaveText(before[0]!);
    await page.keyboard.type("!");
    await expect(first).toHaveText(`${before[0]}!`);
  });

  test("one cell shows only the caret, several are shaded (ED-OKVIR-I-RUCICA)", async ({ page }) => {
    await openWork(page);
    const first = cellOf(page, 0, 2, 0), next = cellOf(page, 0, 2, 1);
    const plain = async (cell: typeof first) => {
      await expect(cell).toBeFocused();
      await expect(cell).toHaveCSS("outline-style", "none");
      await expect(cell).toHaveCSS("box-shadow", "none");
    };
    await first.click();
    await plain(first);
    await page.keyboard.press("Tab");
    await plain(next);
    await page.keyboard.press("Shift+Tab");
    await plain(first);
    await page.keyboard.press("End");
    await page.keyboard.press("Shift+ArrowRight");
    await expect(chosen(page)).toHaveCount(2);
    for (const cell of [first, next]) {
      await expect(cell).toHaveCSS("outline-style", "none");
      await expect(cell).toHaveCSS("box-shadow", /inset/);
    }
    // High contrast drops the shade, so the chosen cells are lined instead.
    await page.emulateMedia({ forcedColors: "active" });
    for (const cell of [first, next]) await expect(cell).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("ArrowLeft");
    await expect(chosen(page)).toHaveCount(0);
    await expect(first).toHaveCSS("outline-style", "none");
  });

  test("Shift and the arrows choose cells; what is typed next goes only into the first", async ({ page }) => {
    await openWork(page);
    const first = cellOf(page, 0, 2, 0), next = cellOf(page, 0, 2, 1);
    await first.click();
    const kept = await next.textContent();
    await page.keyboard.press("End");
    await page.keyboard.press("Shift+ArrowRight");
    await expect(chosen(page)).toHaveCount(2);
    await page.keyboard.type(" i okolica");
    await expect(chosen(page)).toHaveCount(0);
    await expect(first).toHaveText("Drugi Grad i okolica");
    await expect(next).toHaveText(kept!);
  });

  test("Ctrl+C takes the chosen cells to the clipboard and leaves the table as it is", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openWork(page);
    const line = [0, 1, 2].map((column) => cellOf(page, 0, 2, column));
    await line[0]!.click();
    await line[2]!.click({ modifiers: ["Shift"] });
    await expect(chosen(page)).toHaveCount(3);
    const texts = await Promise.all(line.map((cell) => cell.textContent()));
    await page.keyboard.press("Control+c");
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(texts.join("\t"));
    await expect(chosen(page)).toHaveCount(3);
    expect(await Promise.all(line.map((cell) => cell.textContent()))).toEqual(texts);
  });

  test("a paste into a cell is its own undo step, and a sentence written before it stays", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const editor = await openWork(page);
    const paragraph = editor.locator("p").first(), cell = cellOf(page, 0, 2, 0);
    await paragraph.click();
    await page.keyboard.press("End");
    await page.keyboard.type("Ogledna");
    await expect(paragraph).toContainText("Ogledna");
    const kept = await cell.textContent();
    await page.evaluate(() => navigator.clipboard.writeText("umetnuto"));
    await cell.click();
    await page.keyboard.press("End");
    await page.keyboard.press("Control+v");
    await expect(cell).toHaveText(`${kept}umetnuto`);
    await page.keyboard.type("!");
    await page.keyboard.press("Control+z");
    await expect(cell).toHaveText(`${kept}umetnuto`);
    await page.keyboard.press("Control+z");
    await expect(cell).toHaveText(kept!);
    await expect(paragraph).toContainText("Ogledna");
    await page.keyboard.press("Control+y");
    await expect(cell).toHaveText(`${kept}umetnuto`);
    await expect(paragraph).toContainText("Ogledna");
  });

  test("Ctrl+X takes the chosen cells out, and a click on the caption drops a choice", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openWork(page);
    const first = cellOf(page, 0, 2, 0), next = cellOf(page, 0, 2, 1);
    const texts = [await first.textContent(), await next.textContent()];
    await first.click();
    await next.click({ modifiers: ["Shift"] });
    await page.keyboard.press("Control+x");
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(texts.join("\t"));
    await expect(first).toHaveText("");
    await expect(next).toHaveText("");
    await page.keyboard.press("Control+z");
    await expect(first).toHaveText(texts[0]!);
    await expect(next).toHaveText(texts[1]!);
    await expect(chosen(page)).toHaveCount(2);
    await page.locator('[data-atom="table"] caption').first().click();
    await expect(chosen(page)).toHaveCount(0);
  });

  test("coloured cells merge into one that keeps the first colour, and undo goes back step by step", async ({ page }) => {
    await openWork(page);
    const first = cellOf(page, 0, 2, 0), next = cellOf(page, 0, 2, 1);
    await first.click();
    await next.click({ modifiers: ["Shift"] });
    await expect(first).toBeFocused();
    await expect(chosen(page)).toHaveCount(2);
    await pressBarItem(page, "Boje", "zelena");
    await expect(first).toHaveCSS("background-color", "rgb(217, 242, 208)");
    await expect(next).toHaveCSS("background-color", "rgb(217, 242, 208)");
    await pressBarItem(page, "Ćelije", "Spoji ćelije");
    await expect(first).toHaveAttribute("colspan", "2");
    await expect(first).toHaveCSS("background-color", "rgb(217, 242, 208)");
    await expect(chosen(page)).toHaveCount(0);
    await first.click();
    await page.keyboard.press("Control+z");
    await expect(next).toHaveCSS("background-color", "rgb(217, 242, 208)");
    await expect(first).toHaveText("Drugi Grad");
    await expect(first).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(next).not.toHaveCSS("background-color", "rgb(217, 242, 208)");
  });

  test("a drag inside one cell still chooses its letters", async ({ page }) => {
    await openWork(page);
    await cellOf(page, 0, 2, 0).click();
    await expect(bar(page)).toBeVisible();
    const box = (await cellOf(page, 0, 2, 0).boundingBox())!;
    await page.mouse.move(box.x + 8, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect(chosen(page)).toHaveCount(0);
    expect(await page.evaluate(() => String(getSelection()))).not.toBe("");
  });
});

test.describe("Rows and columns on the table itself (ED-POB-87)", () => {
  const texts = (page: Page, axis: "row" | "col", at: number) => page.locator('[data-atom="table"]').first().locator(`[data-${axis}="${at}"]`).allTextContents();
  const edge = (page: Page, name: string) => page.locator('[data-atom="table"]').first().getByRole("button", { name, exact: true });
  const middle = async (target: ReturnType<typeof edge>) => { const b = (await target.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2, box: b }; };

  test("a row is dragged to another place, Escape gives up, and one undo brings it back", async ({ page }) => {
    await openWork(page);
    await cellOf(page, 0, 2, 2).click();
    await expect(bar(page)).toBeVisible();
    const second = await texts(page, "row", 1), third = await texts(page, "row", 2);
    const from = await middle(edge(page, "Pomakni redak")), above = await middle(cellOf(page, 0, 1, 0));
    const lift = async () => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x, above.box.y + 3, { steps: 6 });
      await expect(page.locator("[data-table-drop]")).toBeVisible();
    };
    await lift();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    expect(await texts(page, "row", 1)).toEqual(second);
    await lift();
    await page.mouse.up();
    await expect(page.locator("[data-table-drop]")).toBeHidden();
    await expect.poll(() => texts(page, "row", 1)).toEqual(third);
    expect(await texts(page, "row", 2)).toEqual(second);
    await expect(cellOf(page, 0, 1, 2)).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect.poll(() => texts(page, "row", 1)).toEqual(second);
  });

  test("the plus adds a last row and column, and what is typed goes into it", async ({ page }) => {
    await openWork(page);
    await cellOf(page, 0, 0, 0).click();
    const rows = await rowsOf(page, 0).count();
    await edge(page, "Dodaj redak na kraj").click();
    await expect(rowsOf(page, 0)).toHaveCount(rows + 1);
    await page.keyboard.type("Ogledni redak");
    await expect(cellOf(page, 0, rows, 0)).toHaveText("Ogledni redak");
    await edge(page, "Dodaj stupac na kraj").click();
    await page.keyboard.type("Ogledni stupac");
    await expect(cellOf(page, 0, 0, 3)).toHaveText("Ogledni stupac");
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    test("the edges stay on the screen, and the move is also a single tap", async ({ page }) => {
      await openWork(page);
      await cellOf(page, 0, 2, 0).tap();
      for (const name of ["Pomakni redak", "Pomakni stupac", "Dodaj redak na kraj"]) await expect(edge(page, name)).toBeInViewport({ ratio: 0.99 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      const second = await texts(page, "row", 1);
      await pressBarItem(page, "Redak", "Pomakni redak gore");
      await expect.poll(() => texts(page, "row", 2)).toEqual(second);
    });
  });
});

test("a line is added between two others, dragged and chosen on the table's own edges (ED-POB-87)", async ({ page }) => {
  const editor = await openWork(page);
  const table = editor.locator('[data-atom="table"]').first();
  const texts = () => table.locator("tr").evaluateAll((rows) => rows.map((row) => row.textContent));
  const first = cellOf(page, 0, 1, 0);
  await first.scrollIntoViewIfNeeded();
  const before = await texts();
  const last = before.length - 1;
  await first.hover();

  // The lower edge of the first body row, by its left end.
  const box = (await first.boundingBox())!;
  await page.mouse.move(box.x + 8, box.y + box.height - 2);
  const plus = table.locator('[data-table-insert="row"]');
  await expect(plus).toBeVisible();
  // The way from the border to the "+" keeps it.
  const at = (await plus.boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2, { steps: 6 });
  await expect(table.locator('[data-table-drop="row"]')).toBeVisible();
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(texts).toEqual([...before.slice(0, 2), "", ...before.slice(2)]);
  await expect(cellOf(page, 0, 2, 0)).toBeFocused();

  // The new row goes to the end by its handle.
  await page.keyboard.type("Novi");
  const handle = (await table.locator('[data-table-move="row"]').boundingBox())!;
  const grid = (await table.locator("tbody").boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2, grid.y + grid.height, { steps: 8 });
  await page.mouse.up();
  await expect.poll(texts).toEqual([...before, "Novi"]);

  // A click on the handle of a column chooses all of it.
  await cellOf(page, 0, last, 2).hover();
  await table.locator('[data-table-move="column"]').click();
  await expect(table.locator("[data-range-cell]")).toHaveCount(before.length + 1);

  // The bars along the lower and the right edge add a last line.
  await table.locator('[data-table-add="row"]').click();
  await expect(rowsOf(page, 0)).toHaveCount(before.length + 2);
  const columns = await rowsOf(page, 0).last().locator("td, th").count();
  await table.locator('[data-table-add="column"]').click();
  await expect(rowsOf(page, 0).last().locator("td, th")).toHaveCount(columns + 1);
});

test("the border between two columns is dragged to change their widths, in a v5 work only (ED-POB-87)", async ({ page }) => {
  const editor = await openWork(page, undefined, 5);
  const table = editor.locator('[data-atom="table"]').first();
  const cell = cellOf(page, 0, 0, 2);
  await cell.scrollIntoViewIfNeeded();
  const before = (await cell.boundingBox())!;
  await page.mouse.move(before.x + 1, before.y + before.height - 5);
  await expect(cell).toHaveCSS("cursor", "col-resize");
  await page.mouse.down();
  await page.mouse.move(before.x - 80, before.y + before.height - 5, { steps: 6 });
  await expect(table.locator('[data-table-drop="column"]')).toBeVisible();
  await page.mouse.up();
  const width = async () => Math.round((await cell.boundingBox())!.width - before.width);
  await expect.poll(width).toBeGreaterThan(74);
  expect(await width()).toBeLessThan(86);
  // The same without a drag, and back.
  await cell.click();
  await pressBarItem(page, "Stupac", "Suzi stupac");
  await expect.poll(width).toBeLessThan(74);
  await cell.click();
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect(table.locator("col")).toHaveCount(0);
});

test("with two tables next to each other, the edges change only their own (ED-POB-87)", async ({ page }) => {
  const two = structuredClone(manuscript);
  const at = two.nodes.findIndex((node) => node.type === "table");
  const first = two.nodes[at]!;
  if (first.type !== "table") throw new Error("fixture");
  const other = structuredClone(first);
  // Rows without a merged cell, so every one of them can move.
  delete first.merges; delete other.merges;
  other.id = "cccccccc-0000-4000-8000-0000000000ff" as typeof first.id;
  other.rows = other.rows.map((row) => row.map((_, column) => `Druga ${column}`));
  two.nodes.splice(at + 1, 0, other);
  const editor = await openWork(page, undefined, 4, two);
  const tables = editor.locator('[data-atom="table"]');
  await expect(tables).toHaveCount(2);
  const [upper, lower] = [tables.nth(0), tables.nth(1)];
  const words = (table: typeof upper) => table.locator("tr").evaluateAll((rows) => rows.map((row) => [...row.querySelectorAll("th, td")].map((cell) => cell.textContent)));
  const [upperWords, lowerWords] = [await words(upper), await words(lower)];

  // Only the table under the mouse shows its edges.
  for (const [n, table] of [[0, upper], [1, lower]] as const) {
    await cellOf(page, n, 1, 1).hover();
    await expect(table.locator('[data-table-move="row"]')).toBeVisible();
    await expect(editor.locator('[data-table-move="row"]:visible')).toHaveCount(1);
  }

  // A row of the upper table let go over the lower one stays in its own, on the last place.
  await cellOf(page, 0, 1, 1).hover();
  const handle = (await upper.locator('[data-table-move="row"]').boundingBox())!;
  const below = (await cellOf(page, 1, 1, 0).boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2, below.y + below.height / 2, { steps: 8 });
  await expect(upper.locator('[data-table-drop="row"]')).toBeVisible();
  await expect(lower.locator("[data-table-drop]")).toBeHidden();
  await page.mouse.up();
  const moved = [upperWords[0], upperWords[2], upperWords[1]];
  await expect.poll(() => words(upper)).toEqual(moved);
  expect(await words(lower)).toEqual(lowerWords);

  // The "+" between the two tables belongs to the upper one, and the handle over the lower one's column to the lower.
  await cellOf(page, 0, 2, 1).hover();
  await upper.locator('[data-table-add="row"]').click();
  await expect.poll(() => words(upper)).toEqual([...moved, ["", "", ""]]);
  expect(await words(lower)).toEqual(lowerWords);
  await cellOf(page, 1, 0, 1).hover();
  await lower.locator('[data-table-move="column"]').click();
  await expect(lower.locator("[data-range-cell]")).toHaveCount(lowerWords.length);
  await expect(upper.locator("[data-range-cell]")).toHaveCount(0);
});
for (const viewport of [{ width: 1440, height: 900 }, { width: 1440, height: 560 }, { width: 390, height: 844 }]) {
  test(`the colours never lie over the cells they paint, at ${viewport.width} by ${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openWork(page);
    const table = page.locator('[data-atom="table"]').first();
    const cell = cellOf(page, 0, 2, 1);
    await cell.click();
    for (const name of ["Boje", "Stupac"]) {
      await bar(page).getByRole("button", { name, exact: true }).click();
      const menu = page.getByRole("menu", { name, exact: true });
      await expect(menu).toBeVisible();
      await expect.poll(async () => {
        const [m, c] = [(await menu.boundingBox())!, (await cell.boundingBox())!];
        return m.x >= c.x + c.width || m.x + m.width <= c.x || m.y >= c.y + c.height || m.y + m.height <= c.y;
      }).toBe(true);
      // In sight means more than not under the menu: a point of the cell is the cell's own.
      expect(await cell.evaluate((el) => { const box = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)); })).toBe(true);
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
    }
    // The room given at the end of the sheet goes with the menu.
    expect(await table.evaluate((el) => el.closest<HTMLElement>("[data-work-scroll]")?.style.paddingBlockEnd)).toBe("");
  });
}

test("the bar under the table takes a click only on its plus, and stays while the mouse goes to it (ED-POB-87)", async ({ page }) => {
  const editor = await openWork(page);
  const table = editor.locator('[data-atom="table"]').first();
  const add = table.locator('[data-table-add="row"]');
  const rows = await rowsOf(page, 0).count();
  const blocks = await editor.locator(":scope > *").count();
  await cellOf(page, 0, rows - 1, 0).hover();
  const bar = (await add.boundingBox())!, y = bar.y + bar.height / 2;
  // Down past the end of the table far from the plus, then along the bar to it.
  await page.mouse.move(bar.x + 20, y, { steps: 4 });
  await page.mouse.move(bar.x + bar.width / 2, y, { steps: 12 });
  await expect(add).toBeVisible();
  await page.mouse.down();
  await page.mouse.up();
  await expect(rowsOf(page, 0)).toHaveCount(rows + 1);
  // Beside the plus the click is not the table's.
  const next = (await add.boundingBox())!;
  await page.mouse.click(next.x + 20, next.y + next.height / 2);
  await expect(rowsOf(page, 0)).toHaveCount(rows + 1);
  expect(await editor.locator(":scope > *").count()).toBeGreaterThanOrEqual(blocks);
  // Away from the table and the bar, the edges go with the mouse.
  await editor.locator("p").first().click();
  await cellOf(page, 0, 0, 0).hover();
  await expect(add).toBeVisible();
  const last = (await add.boundingBox())!;
  await page.mouse.move(last.x + 20, last.y + last.height / 2, { steps: 4 });
  await page.mouse.move(last.x + 20, last.y + last.height + 60, { steps: 4 });
  await expect(add).toBeHidden();
});

test("what the table's plate has to say stays on the screen at every width", async ({ page }) => {
  await openWork(page);
  for (const width of [1440, 1100, 1050, 960, 900, 820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await cellOf(page, 0, 2, 0).click();
    await pressBarItem(page, "Ćelije", "Odaberi raspon");
    const says = bar(page).locator("p[data-says]").first();
    await expect(says).toBeVisible();
    // Placed on the frame after it appears; the whole message must be inside the window.
    await expect.poll(async () => {
      const box = (await says.boundingBox())!;
      return box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 900;
    }, { message: `width ${width}` }).toBe(true);
    // Where the message lies over the first cell it takes no click: a real click there still chooses the cell.
    const cell = (await cellOf(page, 0, 0, 0).boundingBox())!, over = (await says.boundingBox())!;
    const left = Math.max(cell.x, over.x), right = Math.min(cell.x + cell.width, over.x + over.width);
    const top = Math.max(cell.y, over.y), bottom = Math.min(cell.y + cell.height, over.y + over.height);
    if (width === 820) expect(right > left && bottom > top, "at 820 the message lies over the cell").toBe(true);
    if (right > left && bottom > top) await page.mouse.click((left + right) / 2, (top + bottom) / 2);
    else await cellOf(page, 0, 0, 0).click();
    await expect(bar(page).locator("[data-table-bar-cell]"), `width ${width}`).toContainText("Raspon 3 × 2");
    await bar(page).getByRole("button", { name: "Odustani od raspona", exact: true }).click();
    await page.keyboard.press("Escape");
  }
});

test("ED-POB-138: the numbers of a column are written with two decimals, and one Ctrl+Z gives them back", async ({ page }) => {
  const editor = await openWork(page);
  await editor.locator("p").first().click();
  await clickBarTool(page, "insert", /^Umetni\b/u);
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Tablica\b/u }).click();
  await page.getByRole("dialog", { name: "Tablica", exact: true }).locator('[data-square="2,2"]').click();
  await expect(page.locator('.ProseMirror [data-atom="table"] [data-row="0"][data-col="0"]:focus')).toHaveCount(1);
  for (const [n, text] of ["Uzorak", "Masa, g", "Prvi", "1,005"].entries()) {
    if (n) await page.keyboard.press("Tab");
    await page.keyboard.type(text);
  }
  const index = (await editor.locator('[data-atom="table"]').nth(0).textContent())?.includes("Uzorak") ? 0 : 1;
  await cellOf(page, index, 1, 1).click();
  const item = await barItem(page, "Stupac", "Brojevi u stupcu: 2 decimale");
  if (process.env.SHOTS) {
    for (const width of [1440, 820, 390]) {
      await page.keyboard.press("Escape");
      await page.setViewportSize({ width, height: 900 });
      await cellOf(page, index, 1, 1).click();
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        const found = await barItem(page, "Stupac", "Brojevi u stupcu: 2 decimale");
        await found.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `../../docs/snimke/ED-POB-138/stupac-${width}-${theme}.png` });
        await page.keyboard.press("Escape");
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await setTheme(page, "light");
    await cellOf(page, index, 1, 1).click();
    await pressBarItem(page, "Stupac", "Brojevi u stupcu: 2 decimale");
  } else await item.click();
  await expect(cellOf(page, index, 1, 1)).toHaveText("1,01");
  await expect(page.locator("[data-table-announce]")).toContainText("Promijenjenih ćelija: 1.");
  await page.keyboard.press("Control+z");
  await expect(cellOf(page, index, 1, 1)).toHaveText("1,005");
});
