// IDE-B1: a work without tables never downloads the table tools; they come when a table is asked for.
import type { Response } from "@playwright/test";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

const paragraph = { type: "paragraph", id: "eeeeeeee-eeee-4eee-8eee-000000000001", children: [{ type: "text", text: "Prije", marks: [] }] };

async function containsTools(scripts: Response[]) {
  for (const script of scripts) {
    // The marker of the table's plate (TableSelectionBar).
    if ((await script.body()).includes("data-table-bar-off")) return true;
  }
  return false;
}

test("IDE-B1: the table tools load on the first use of a table", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const scripts: Response[] = [];
  page.on("response", (response) => {
    if (response.ok() && /\.m?js$/i.test(new URL(response.url()).pathname)) scripts.push(response);
  });
  const { editor } = await openClipboardWork(page, page.context(), [paragraph]);
  await editor.getByText("Prije").click();
  await page.waitForLoadState("networkidle");
  expect(scripts.length).toBeGreaterThan(0);
  expect(await containsTools(scripts)).toBe(false);

  await page.getByRole("button", { name: "Tablica", exact: true }).click();
  await expect.poll(() => containsTools(scripts)).toBe(true);
});
