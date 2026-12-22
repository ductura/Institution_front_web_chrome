import { SCREENS } from "./a11y/screens";
import { expect, test } from "./fixtures/test";
import { otvori } from "./viz/otvori";

const work = SCREENS.find((screen) => screen.name === "nastavnik: rad studenta")!;
const comparison = {
  reviewedRevision: 3, currentRevision: 9, fromRevision: 2, toRevision: 5, changed: true,
  blocks: [
    { kind: "codeBlock", text: "prvi\n  drugi", language: "js", caption: "Primjer koda", change: "removed" },
    {
      kind: "table", rows: [["Skup", "Mjera", "Prva", "Druga", "Treća"], ["", "Broj", "1", "2", "3"]],
      header: true, stripes: true, landscape: true, title: "Predana tablica", source: "Ogledna zbirka",
      merges: [{ row: 0, column: 0, rowSpan: 2, columnSpan: 1 }], change: "added",
    },
    { kind: "paragraph", text: "Ogledni predani odlomak.", change: "unchanged" },
  ],
  moves: [{
    nodeId: "11111111-1111-4111-8111-000000000022", state: "moved",
    from: { position: 0, heading: "Uvod" }, to: { position: 3, heading: "Metoda" },
  }],
};

test.use({ viewport: { width: 390, height: 900 } });

test("the teacher compares submitted revisions 2 and 5, keeping the live revision separate", async ({ page }) => {
  await otvori(page, work, "puno");
  const reads: string[] = [];
  let marked = false;
  await page.route("**/api/v1/works/*/changes-since-review", (route) => {
    reads.push("legacy");
    return route.fulfill({ status: 503, json: { error: "unavailable" } });
  });
  await page.route("**/api/v1/works/*/changes-since-review/structured", (route) => {
    reads.push("structured");
    return route.fulfill({ json: marked ? {
      ...comparison, reviewedRevision: 5, fromRevision: 5, changed: false, blocks: [], moves: [],
    } : comparison });
  });
  await page.route("**/api/v1/works/*/review/v2", (route) => {
    expect(route.request().method()).toBe("POST");
    // The teacher saw the submitted revision 5; the live revision 9 must not be marked in its place.
    expect(route.request().postDataJSON()).toEqual({ reviewedRevision: 5 });
    marked = true;
    return route.fulfill({ json: { reviewedRevision: 5, reviewedAt: "2026-11-21T10:00:00.000Z" } });
  });

  const trigger = page.getByRole("button", { name: "Otvori promjene od zadnjeg pregleda" });
  await expect(trigger).toBeVisible();
  const alignment = await trigger.evaluate(button => {
    const rect = button.getBoundingClientRect();
    const icons = Array.from(button.querySelectorAll("svg"), svg => {
      const icon = svg.getBoundingClientRect();
      return Math.abs(icon.top + icon.height / 2 - rect.top - rect.height / 2);
    });
    return { icons, overflow: button.scrollWidth - button.clientWidth };
  });
  expect(alignment.icons).toHaveLength(2);
  expect(Math.max(...alignment.icons)).toBeLessThanOrEqual(1);
  expect(alignment.overflow).toBeLessThanOrEqual(0);
  await trigger.click();
  const card = page.getByRole("region", { name: "Promjene od zadnjeg pregleda" });
  await expect(card.getByText("Usporedba predanih verzija: 2 – 5.")).toBeVisible();
  await expect(card.getByText(/Trenutačna verzija: 9\./)).toBeVisible();
  const table = card.getByRole("table", { name: /Predana tablica/ });
  await expect(table.getByRole("columnheader", { name: "Skup" })).toHaveAttribute("rowspan", "2");
  await expect(table.getByRole("cell", { name: "Broj" })).toBeVisible();
  const tableRegion = card.getByRole("region", { name: "Predana tablica" });
  await tableRegion.scrollIntoViewIfNeeded();
  const regionWidth = await tableRegion.evaluate((region) => ({ visible: region.clientWidth, content: region.scrollWidth }));
  expect(regionWidth.content).toBeLessThanOrEqual(regionWidth.visible + 1);
  await expect(table.getByRole("columnheader", { name: "Treća" })).toBeInViewport({ ratio: 0.99 });
  expect(await card.locator("pre > code").textContent()).toBe("prvi\n  drugi");
  // DIZ-KARTICE-PROMJENE: the move is a card in the list of moves, its kind as the title and the two places under it.
  const move = card.getByRole("list", { name: "Premještaji i izmjene" }).getByRole("listitem");
  await expect(move).toHaveCount(1);
  await expect(move.getByText("Premješteno", { exact: true })).toBeVisible();
  await expect(move.getByText("Uvod, mjesto 1 → Metoda, mjesto 4")).toBeVisible();
  await expect(card.locator("[data-change]")).toHaveCount(3);
  expect(await card.locator("[data-change]").evaluateAll((items) => items.map((item) => item.dataset.change)))
    .toEqual(["removed", "added", "unchanged"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  expect(reads).toEqual(["structured"]);

  await card.getByRole("button", { name: "Označi kao pregledano" }).click();
  await expect(card.getByText("Rad je označen kao pregledan.")).toBeVisible();
  await expect(card.getByText("Od zadnjeg pregleda nema promjena.")).toBeVisible();
  expect(reads).toEqual(["structured", "structured"]);
  await card.getByRole("button", { name: "Zatvori pregled promjena" }).click();
  await expect(trigger).toBeFocused();
});

test("an eight-column comparison scrolls inside its own region on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await otvori(page, work, "puno");
  await page.route("**/api/v1/works/*/changes-since-review/structured", route => route.fulfill({ json: {
    ...comparison, moves: [], blocks: comparison.blocks.map(block => block.kind === "table"
      ? { ...block, rows: block.rows!.map(row => [...row, "A", "B", "C"]) } : block),
  } }));
  await page.getByRole("button", { name: "Otvori promjene od zadnjeg pregleda" }).click();
  const region = page.getByRole("region", { name: "Predana tablica" });
  await expect(region).toBeVisible();
  expect(await region.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  await region.scrollIntoViewIfNeeded();
  await region.evaluate(el => { el.scrollLeft = el.scrollWidth; });
  await expect(region.getByRole("columnheader", { name: "C", exact: true })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
