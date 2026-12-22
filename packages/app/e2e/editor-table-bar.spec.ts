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

const bar = (page: Page) => page.locator("[data-table-bar]");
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
  await bar(page).getByRole("button", { name: "Dodaj redak" }).click();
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
      await bar(page).getByRole("button", { name: title, exact: true }).tap();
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

test("the cell bar merges a chosen rectangle and splits it again", async ({ page }) => {
  await openWork(page);
  // The fixture table: rows 0 to 2, three columns; row 1 columns 0 and 1 are already merged, row 2 is free.
  await expect(cellOf(page, 0, 2, 0)).toContainText("Drugi Grad");
  await cellOf(page, 0, 2, 0).click();
  await expect(bar(page)).toBeVisible();
  // One cell chosen: nothing to merge yet.
  await expect(bar(page).getByRole("button", { name: "Spoji ćelije" })).toBeVisible();
  await expect(bar(page).getByRole("button", { name: "Spoji ćelije" })).toBeDisabled();

  await cellOf(page, 0, 2, 1).click({ modifiers: ["Shift"] });
  await expect(bar(page).locator("[data-table-bar-cell]")).toContainText("Odabrana ćelija: 3. redak, 2. stupac.");
  const merge = bar(page).getByRole("button", { name: "Spoji ćelije" });
  await expect(merge).toBeEnabled();
  await merge.click();

  // The merged cell spans two columns now, so the bar offers to split it.
  await expect(cellOf(page, 0, 2, 0)).toHaveAttribute("colspan", "2");
  const split = bar(page).getByRole("button", { name: "Razdvoji ćelije" });
  await expect(split).toBeVisible();
  await split.click();
  await expect(cellOf(page, 0, 2, 0)).not.toHaveAttribute("colspan", "2");
  await expect(bar(page).getByRole("button", { name: "Spoji ćelije" })).toBeVisible();
});

test.describe("Touch table selection", () => {
  test.use({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });

  test("a range can be cancelled, merged and split without Shift", async ({ page }) => {
    await openWork(page);
    const tools = bar(page);
    const button = (name: string) => tools.getByRole("button", { name, exact: true });
    const first = cellOf(page, 0, 2, 0);
    const last = cellOf(page, 0, 2, 1);
    await first.tap();
    await expect(button("Odaberi raspon")).toBeInViewport();
    await button("Odaberi raspon").tap();
    await last.tap();
    await expect(tools.locator("[data-table-range]")).toContainText("Raspon 1 × 2");
    await expect(page.locator("[data-range-cell]")).toHaveCount(2);
    await expect(button("Spoji ćelije")).toBeInViewport({ ratio: 0.99 });
    await button("Odustani od raspona").tap();
    await expect(page.locator("[data-range-cell]")).toHaveCount(0);
    await expect(button("Spoji ćelije")).toBeDisabled();
    await expect(first).not.toHaveAttribute("colspan", "2");
    await button("Odaberi raspon").tap();
    await first.tap();
    await button("Spoji ćelije").tap();
    await expect(first).toHaveAttribute("colspan", "2");
    await expect(first).toContainText("Drugi Grad");
    await button("Razdvoji ćelije").tap();
    await expect(first).not.toHaveAttribute("colspan", "2");
    await expect(last).toBeVisible();
    await expect(button("Odaberi raspon")).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
});
