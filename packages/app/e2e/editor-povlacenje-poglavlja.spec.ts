import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";
import { clickBarTool } from "./fixtures/bar-tool";
import { openDraft } from "./fixtures/editor-draft";

/** ED-POB-13: chapters are moved in "Struktura rada" by mouse and by keys; a chapter takes its subchapters along. */
const BEFORE = ["Uvod", "Teorijski okvir", "Rječnik i fonološka svjesnost", "Analiza", "Zaključak"];
const AFTER = ["Teorijski okvir", "Rječnik i fonološka svjesnost", "Uvod", "Analiza", "Zaključak"];

async function openStructure(page: Page): Promise<Locator> {
  await openDraft(page, "student", "prototip");
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: "Nacrt rada", exact: true }).click();
  const rows = page.locator("section[data-draft-panel] li[data-chapter]");
  await expect.poll(() => titles(rows)).toEqual(BEFORE);
  return rows;
}

const titles = (rows: Locator) =>
  rows.evaluateAll((all) => all.map((row) => row.getAttribute("aria-label")!.replace(/^[\d.]+\s+/u, "")));

test("a chapter dragged with the mouse moves past its neighbour, whose subchapter goes with it", async ({ page }) => {
  const rows = await openStructure(page);

  // The row is grabbed by its own title, not by the note field under it.
  await rows.nth(1).getByRole("button").first().dragTo(rows.nth(0).getByRole("button").first());

  await expect.poll(() => titles(rows)).toEqual(AFTER);
});

test("Alt+Shift with the arrows moves the focused chapter there and back", async ({ page }) => {
  const rows = await openStructure(page);

  await rows.nth(0).focus();
  await page.keyboard.press("Alt+Shift+ArrowDown");
  await expect.poll(() => titles(rows)).toEqual(AFTER);

  await rows.nth(2).focus();
  await page.keyboard.press("Alt+Shift+ArrowUp");
  await expect.poll(() => titles(rows)).toEqual(BEFORE);
});
