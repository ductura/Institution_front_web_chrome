// ED-CIJELI (C-60): tables in the student editor (a work in the new document form, v4). "Umetni, Tablica" inserts a table
// from the dialog; while a table is selected the cell bar ("Uređivanje tablice") adds a row and merges cells; a click on
// a cell chooses it, shift plus click extends the rectangle. Every value is invented; evidence/open is answered with
// the shared v4 fixture as in editor-cross-reference.spec.ts.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";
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
const jcs = canonicalizeJcs(manuscript);

async function openWork(page: Page) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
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
  await dialog.getByLabel("Naslov tablice").fill("Sintetična tablica mlinova");
  await dialog.getByText("Ćelije i izvor", { exact: true }).click();
  await dialog.locator("[data-table-cells]").fill("Mlin | Godina\nSintetični mlin | 1901");
  await dialog.getByRole("button", { name: "Dodaj tablicu" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(tables).toHaveCount(2);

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
      await pressBarItem(page, "Izgled", title);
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

test("the cell bar is one row over the stage: it never moves the sheet, and its hints are only heard", async ({ page }) => {
  await openWork(page);
  const table = page.locator('[data-atom="table"]').first();
  const cell = cellOf(page, 0, 2, 0);
  for (const width of [1440, 1250, 1050, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator('.ProseMirror[contenteditable="true"] p').first().click();
    await expect(bar(page)).toHaveCount(0);
    await cell.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
    const place = () => table.evaluate((element) => Math.round(element.getBoundingClientRect().top));
    // The window has just changed its width: wait until the sheet stands still.
    let last = Number.NaN;
    await expect.poll(async () => { const was = last; last = await place(); return last === was; }).toBe(true);
    await cell.click();
    await expect(bar(page)).toBeVisible();
    expect(await place(), `sheet at ${width} px`).toBe(last);
    expect((await bar(page).boundingBox())!.height, `bar at ${width} px`).toBeLessThanOrEqual(45);
    const tops = await bar(page).getByRole("toolbar").getByRole("button").evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
    expect(tops).toHaveLength(6);
    expect(new Set(tops).size, `one row at ${width} px`).toBe(1);
    for (const hint of ["[data-table-keys]", "[data-table-bar-cell]"]) {
      await expect(bar(page).locator(hint)).not.toBeEmpty();
      const box = (await bar(page).locator(hint).boundingBox())!;
      expect(Math.max(box.width, box.height), `${hint} is not shown`).toBeLessThanOrEqual(1);
    }
  }
});

test("a chosen cell under the bar moves out from under it", async ({ page }) => {
  await openWork(page);
  const cell = cellOf(page, 0, 2, 0);
  await cell.scrollIntoViewIfNeeded();
  // The cell stands right at the top of the stage, where the bar is about to lie.
  await cell.evaluate((element) => {
    const stage = element.closest("[data-work-scroll]")!;
    stage.scrollBy({ top: element.getBoundingClientRect().top - stage.getBoundingClientRect().top - 2, behavior: "instant" });
  });
  await cell.click();
  await expect(bar(page)).toBeVisible();
  await expect.poll(async () => (await cell.boundingBox())!.y - (await bar(page).boundingBox())!.y - (await bar(page).boundingBox())!.height).toBeGreaterThanOrEqual(0);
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
  await pressBarItem(page, "Ćelije", "zelena");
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
    await expect(bar(page).locator("[data-table-range]")).toContainText("Odaberite zadnju ćeliju.");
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
    await pressBarItem(page, "Ćelije", "zelena");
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
