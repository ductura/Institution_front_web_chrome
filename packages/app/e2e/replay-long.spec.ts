import { serveReplay } from "./fixtures/replay-annotations";
import { longWorkReplay } from "./fixtures/replay-long-work";
import { expect, test } from "./fixtures/test";

// A work long enough that the list draws only a window of its entries: a link to a change must bring the list to it.
test("a link to a change of a long work shows it in the list", async ({ page }) => {
  const { path } = await serveReplay(page, "teacher", await longWorkReplay(7), "valid", [8]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${path}?promjena=47`);
  const list = page.locator("[data-rp-window]").getByRole("region", { name: "Zapis promjena po skupinama" });
  const current = list.locator('[aria-current="step"]');
  await expect(current).toBeInViewport();
  // Near the top of the list, not left where the window's taller first layout put it.
  await expect.poll(async () => ((await current.boundingBox())!.y - (await list.boundingBox())!.y) / (await list.boundingBox())!.height).toBeLessThan(0.5);
});
