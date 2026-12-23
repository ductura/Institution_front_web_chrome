import { test, expect } from "./fixtures/test";
import { annotatedReplay, serveReplay } from "./fixtures/replay-annotations";

for (const role of ["student", "teacher"] as const) {
  test(role + " keeps later session rows vertically stable on play", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize(role === "student" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.goto(path);
    await page.getByRole("button", { name: "Istraži promjene" }).click();
    const details = page.locator("#rp-details > details");
    await details.locator("summary").first().click();
    for (const number of [2,3]) {
      const tab = details.getByRole("button", { name: "Sesija " + number, exact: true });
      await tab.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      const anchor = await tab.evaluate(el => el.getBoundingClientRect().top);
      await tab.click();
      await expect(tab).toHaveAttribute("aria-current", "true");
      const play = details.getByRole("button", { name: "Reproduciraj samo sesiju " + number });
      const selected = await tab.evaluate(el => el.getBoundingClientRect().top);
      const frames = await play.evaluate(async button => {
        const sample = () => {
          const line = document.querySelector<HTMLElement>("[data-lane]")!;
          const rect = line.getBoundingClientRect();
          const head = line.querySelector("[data-here]")!.getBoundingClientRect();
          return [rect.top, rect.height, head.top, line.querySelector("[data-written]")!.getBoundingClientRect().top, window.scrollY];
        };
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        await frame();
        await frame();
        const results = [sample()];
        (button as HTMLElement).click();
        const start = performance.now();
        do {
          await frame();
          results.push(sample());
        } while (performance.now() - start < 800);
        return results;
      });
      expect(Math.abs(anchor - selected)).toBeLessThan(1);
      for (const column of [0, 1, 2, 3]) {
        const samples = frames.map(row => row[column]!);
        expect(Math.max(...samples) - Math.min(...samples)).toBeLessThan(1);
      }
    }
  });
}

test("whole work crosses all sessions unless the reader opts in to a pause", async ({ page }) => {
  const { path } = await serveReplay(page, "student", await annotatedReplay());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path + "?promjena=0");
  const player = page.locator("[data-rp-window]");
  const play = player.locator("[data-play]");
  const slider = player.getByLabel("Položaj u zapisu");
  await expect(slider).toHaveAttribute("aria-valuetext", "Promjena 0 od 5");
  await play.click();
  await expect(slider).toHaveValue("5", { timeout: 15000 });
  await expect(play).toHaveAttribute("aria-pressed", "false");
  const settings = player.getByRole("button", { name: "Postavke", exact: true });
  for (const width of [1440, 1024, 844, 768, 390]) {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 844 });
    await expect(settings).toBeVisible();
    await expect.poll(() => player.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  }
  await settings.click();
  await player.getByRole("button", { name: "Ostalo, Otvori", exact: true }).click();
  const pause = page.getByLabel("Zastani između sesija");
  await expect(pause).not.toBeChecked();
  await pause.check();
  await page.keyboard.press("Escape");
  await play.click();
  await expect(slider).toHaveValue("1");
  await expect(play).toHaveAttribute("aria-pressed", "false");
  await play.click();
  await expect(slider).toHaveValue("3");
  await expect(play).toHaveAttribute("aria-pressed", "false");
  await play.click();
  await expect(slider).toHaveValue("5");
});
