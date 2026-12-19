import { expect, test } from "@playwright/test";
import { SCREENS } from "./a11y/screens";
import { openAccountMenu } from "./rail-izbornik";
import { otvori } from "./viz/otvori";

for (const [path, grouping] of [
  ["/student/moji-zadaci", null],
  ["/nastavnik/moji-kolegiji", "Po kolegiju"],
  ["/ustanova/korisnici", "Po statusu"],
] as const) {
  test(`appearance and initial grouping on ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await otvori(page, SCREENS.find(screen => screen.path === path)!, "puno");
    const main = page.getByRole("main");
    if (path === "/nastavnik/moji-kolegiji") {
      await main.getByText("Upravljanje kolegijima", { exact: true }).click();
    }
    if (grouping) {
      await expect(main.getByRole("button", { name: /^Grupiranje:/ })).toHaveText(grouping);
      const groups = main.locator("section[data-appearance-card] > button[aria-expanded]");
      await expect(groups.first()).toBeVisible();
      await expect(main.locator('section[data-appearance-card] > button[aria-expanded="true"]')).toHaveCount(0);
      await groups.first().click();
      await expect(groups.first()).toHaveAttribute("aria-expanded", "true");
      await groups.first().click();
      await expect(groups.first()).toHaveAttribute("aria-expanded", "false");
    }
    await page.getByRole("button", { name: "Izbornik", exact: true }).click();
    await openAccountMenu(page);
    await page.getByRole("button", { name: "Postavke izgleda", exact: true }).click();
    const panel = page.getByRole("complementary", { name: "Postavke izgleda" });
    await panel.getByRole("combobox", { name: "Font", exact: true }).selectOption("Manrope");
    for (const look of ["Minimal", "Compact", "Focus", "Original", "Glass"]) {
      await panel.getByRole("button", { name: look, exact: true }).click();
      await expect(page.locator("html")).toHaveAttribute("data-look", look);
    }
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-face", "Manrope");
    await expect(page.locator("html")).toHaveAttribute("data-look", "Glass");
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });
}

test("appearance and profile keep disabled animations after changing contrast on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await otvori(page, SCREENS.find(screen => screen.path === "/profil" && screen.role === "student")!, "puno");
  const main = page.getByRole("main");
  const open = main.getByRole("button", { name: "Postavke izgleda" });
  await open.click();
  const panel = page.getByRole("complementary", { name: "Postavke izgleda" });
  await expect(panel).toBeVisible();
  for (const [width, height] of [[320, 740], [740, 320]] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => panel.evaluate(root =>
      root.scrollWidth <= root.clientWidth &&
      Array.from(root.querySelectorAll("button, select")).every(control => {
        const rect = control.getBoundingClientRect();
        return rect.width >= 44 && rect.height >= 44;
      }),
    )).toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 740 });
  await panel.getByRole("combobox", { name: "Animacije" }).selectOption("off");
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await main.getByRole("button", { name: "Jači", exact: true }).click();
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-display-contrast", "more");
  await expect(html).toHaveAttribute("data-animation", "off");
  await expect(main.getByRole("button", { name: "Smanjeno", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.reload();
  await expect(html).toHaveAttribute("data-animation", "off");
  await expect(html).toHaveAttribute("data-display-contrast", "more");
  await main.getByRole("button", { name: "Kao sustav", exact: true }).click();
  await expect(html).toHaveAttribute("data-animation", "normal");
});

test("appearance and navigation keep the same pinned task in two tabs", async ({ page, context }) => {
  const other = await context.newPage();
  const screen = SCREENS.find(s => s.path === "/student/moji-zadaci")!;
  await otvori(page, screen, "puno");
  await otvori(other, screen, "puno");
  const first = page.getByRole("main").getByRole("button", { name: /^Prikvači:/ }).first();
  const label = await first.getAttribute("aria-label");
  const pin = other.getByRole("main").getByRole("button", { name: label!, exact: true }).first();
  await expect(pin).toBeVisible();
  await first.click();
  const unpin = other.getByRole("main").getByRole("button", { name: label!.replace(/^Prikvači:/, "Otkvači:"), exact: true }).first();
  await expect(unpin).toBeVisible();
  await unpin.click();
  await expect(page.getByRole("main").getByRole("button", { name: label!, exact: true }).first()).toBeVisible();
});

test("the task sorting menu stays inside the page when its button wraps below the filters", async ({ page }) => {
  await otvori(page, SCREENS.find(screen => screen.path === "/student/moji-zadaci")!, "puno");
  const toggle = page.getByRole("button", { name: /^Poredak:/ });
  const menu = page.getByRole("group", { name: "Poredak", exact: true });
  for (const width of [320, 390, 640, 641, 720, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await toggle.click();
    await expect(menu).toBeInViewport({ ratio: 1 });
    const first = page.locator("main details").first();
    await expect.poll(async () => {
      const [panel, group] = await Promise.all([menu.boundingBox(), first.boundingBox()]);
      return !!panel && !!group && group.y >= panel.y + panel.height;
    }).toBe(true);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(toggle).toBeFocused();
  }
});

test("the selected task filter stays aligned after search and phone rotation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await otvori(page, SCREENS.find(screen => screen.path === "/student/moji-zadaci")!, "puno");
  const filters = page.getByRole("group", { name: "Prikaz zadataka", exact: true });
  const week = filters.getByRole("button", { name: /^Idućih 7 dana/ });
  await week.click();
  const search = page.getByRole("searchbox", { name: "Traži zadatke" });
  for (const width of [320, 720, 390]) {
    await page.setViewportSize({ width, height: width === 720 ? 320 : 720 });
    await search.fill(width === 720 ? "Kolegij A" : "");
    await expect(week).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => filters.evaluate(root => {
      const pad = root.querySelector(":scope > span[aria-hidden]")?.getBoundingClientRect();
      const active = root.querySelector('button[aria-pressed="true"]')?.getBoundingClientRect();
      if (!pad || !active) return Infinity;
      return Math.max(Math.abs(pad.x - active.x), Math.abs(pad.y - active.y),
        Math.abs(pad.width - active.width), Math.abs(pad.height - active.height));
    })).toBeLessThanOrEqual(1.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("task filters keep their labels with counts, aligned group counts and the last rapid selection", async ({ page }) => {
  await otvori(page, SCREENS.find(screen => screen.path === "/student/moji-zadaci")!, "puno");
  const filters = page.getByRole("group", { name: "Prikaz zadataka", exact: true });
  await expect(filters.getByRole("button")).toHaveText(["Sve5", "Idućih 7 dana1", "Predano1"]);
  const results = page.locator('main [data-order="rok"]');
  const counts = results.locator('summary h3 span[aria-hidden="true"]');
  await expect(counts).toHaveText(["1", "3", "1"]);
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => counts.evaluateAll(nodes => {
      const centres = nodes.map(node => {
        const rect = node.getBoundingClientRect();
        return rect.left + rect.width / 2;
      });
      return Math.max(...centres) - Math.min(...centres);
    })).toBeLessThan(1);
  }
  await filters.evaluate(root => {
    const buttons = root.querySelectorAll("button");
    buttons[1]!.click();
    buttons[0]!.click();
    buttons[2]!.click();
  });
  await expect(results.locator("li[data-kind]")).toHaveCount(1);
  await expect(results.locator('li[data-kind="predano"]')).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await filters.getByRole("button", { name: "Sve" }).click();
  await expect(results.locator("li[data-kind]")).toHaveCount(5);
  expect(await results.evaluate(node => node.getAnimations().length)).toBe(0);
});
