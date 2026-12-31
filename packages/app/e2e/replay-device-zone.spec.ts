// R-169: a change written on a clock in another zone shows both times, each with its zone; the order stays the one of the record.
import { test, expect } from "./fixtures/test";
import { otherZoneReplay, serveReplay } from "./fixtures/replay-annotations";
import { axe, setTheme } from "./a11y/check";

for (const [width, role] of [[1440, "teacher"], [820, "teacher"], [390, "student"]] as const) {
  test(`${role} ${width}: both clocks of a change from another zone`, async ({ page }, info) => {
    const { path } = await serveReplay(page, role, await otherZoneReplay());
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    await page.locator('[data-session-panel] [aria-controls="rp-details"]').click();
    const view = page.locator("[data-explore]");
    await view.getByText("Pet pitanja o ovoj promjeni", { exact: true }).focus();
    await page.keyboard.press("Enter");
    const when = view.locator("dl > div").nth(1).locator("dd > p");
    await expect(when.first()).toHaveText("Promjena 1, sesija 1.");
    await expect(when.last()).toHaveText(/^Zabilježeni kraj odsječka: .+ po satu uređaja \(UTC−5\), a u Zagrebu .+ \(UTC\+1\)\. Primitak na poslužitelju: .+ \(UTC\+1\)\.$/);
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `device-zone-${width}-${theme}`);
      if (process.env.SNIMKE) await view.locator("details", { has: page.locator("summary", { hasText: "Pet pitanja" }) }).screenshot({ path: `${process.env.SNIMKE}/${width}-${theme}.png` });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    // The last segment states the clock of Zagreb and the middle one none: one plain time each, in the order of the record.
    for (const [at, session] of [[3, "2"], [4, "3"]] as const) {
      await view.getByRole("combobox", { name: "Filtriraj po sesiji" }).selectOption(session);
      await view.getByRole("group", { name: "Rezultati pretrage" }).getByRole("button").first().press("Enter");
      await expect(when.first()).toHaveText(new RegExp(`^Promjena ${at}, `));
      await expect(when.last()).toContainText("Zabilježeni kraj odsječka");
      await expect(when.last()).not.toContainText("UTC");
    }
  });
}
