import { annotatedReplay, serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

for (const role of ["student", "teacher"] as const) {
  test(role + " compares original steps without inferring writing order or fetching senders", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", r => {
      if (/\/evidence\/replay-author/.test(r.url())) requests.push(r.url());
    });
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(path);
    const summary = page.getByText("Usporedi dva koraka zapisa", { exact: true });
    const panel = page.locator("details").filter({ has: summary });
    await summary.focus();
    await page.keyboard.press("Enter");
    await panel.getByLabel("Prvi odabir").fill("3");
    await panel.getByLabel("Drugi odabir").fill("2");
    await panel.getByRole("button", { name: "Usporedi korake" }).press("Enter");
    const steps = panel.getByRole("article");
    await expect(steps).toHaveCount(2);
    await expect(steps.first()).toHaveAccessibleName("Korak 3");
    await expect(steps.last()).toHaveAccessibleName("Korak 2");
    await expect(steps.first()).toContainText("Vraćena verzija 2 kao verzija 6");
    await expect(steps.last()).toContainText("zadržan je lokalni tekst započet od verzije 4");
    await expect(panel.getByRole("status")).toContainText("Redoslijed pisanja nije poznat.");
    await expect(panel).not.toContainText("11111111-2222-4333-8444-555555555555");
    for (const cell of [steps.first(), steps.last()]) {
      await expect(cell).toContainText("Prijedlog je primijenjen na verziju 5");
      expect(await cell.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const [left, right] = await steps.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().left));
    expect(left).toBeLessThan(right!);
    await steps.first().getByRole("button", { name: "Otvori promjenu 3 za korak 3" }).click();
    await expect(page.locator("[data-rp-window]")).toBeVisible();
    expect(requests).toEqual([]);
  });
}
