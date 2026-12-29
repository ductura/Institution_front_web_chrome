import { test, expect } from "./fixtures/test";
import { annotatedReplay, serveReplay } from "./fixtures/replay-annotations";

const routes = {
  student: {
    work: "", history: "?povijest=1", mentor: "?usporedi=1",
    submission: "/predaja/pregled", receipt: "/predaja/potvrda", submitted: "",
  },
  teacher: {
    work: "", summary: "/sazetak", review: "/pregled?kartica=reprodukcija",
    comparison: "/usporedba", studio: "?studio=1", submitted: "",
  },
};

for (const role of ["student", "teacher"] as const) {
  for (const width of [390, 1440]) {
    // Each origin is a complete round trip with its own browser context and timeout budget.
    for (const [origin, suffix] of Object.entries(routes[role])) {
      test(role + " replay return targets at " + width + " from " + origin, async ({ page }) => {
        const { path } = await serveReplay(page, role, await annotatedReplay());
        const work = path.replace(/\/reprodukcija$/, "");
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await page.goto(path + "?iz=" + origin);
        await expect(page.locator("[data-session-panel]")).toBeVisible();
        const back = page.locator('a[href="' + work + suffix + '"]:visible').last();
        await expect(back).toBeVisible();
        await expect(back).toHaveAccessibleName(/.+/);
        const dest = new URL(work + suffix, page.url());
        await Promise.all([page.waitForURL(dest.href), back.click()]);
        await expect(page.locator("body")).not.toContainText("This page could not be found");
      });
    }
  }
}

for (const role of ["student", "teacher"] as const) {
  test(role + " resumes only on request, and the final pointer stays in the window", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.goto(path + "?promjena=2");
    const player = page.locator("[data-rp-window]");
    const slider = player.getByLabel("Položaj u zapisu");
    await expect(slider).toHaveValue("2");
    await page.keyboard.press("Escape");
    const resume = page.getByRole("button", { name: "Nastavi od promjene 2", exact: true });
    await expect(resume).toBeVisible();
    await resume.click();
    await expect(slider).toHaveValue("2");
    await page.goto(path);
    await expect(player).toBeHidden();
    await resume.click();
    await expect(slider).toHaveValue("2");
    await slider.press("End");
    await expect(slider).toHaveValue((await slider.getAttribute("max"))!);
    for (const [width, height] of [[390, 844], [844, 390], [1440, 900]] as const) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => player.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    }
    await page.keyboard.press("Escape");
    await expect(resume).toHaveCount(0);
  });
}
