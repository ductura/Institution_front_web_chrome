import { expect, test } from "@playwright/test";
import { SCREENS } from "./a11y/screens";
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
    const dock = page.getByRole("navigation", { name: /^(Studentska|Nastavnička|Administratorska) navigacija$/ });
    await dock.getByRole("button", { name: "Profil", exact: true }).click();
    await page.locator("aside [role='group']").getByRole("button", { name: "Izgled", exact: true }).click();
    const panel = page.getByRole("complementary", { name: "Postavke izgleda" });
    await panel.getByRole("button", {name:/^Tipografija/}).click();
    await panel.getByRole("combobox", { name: "Font", exact: true }).selectOption("Manrope");
    await panel.getByRole("button", {name:/^Tipografija/}).click();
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
  await otvori(page, { ...SCREENS.find(screen => screen.path === "/profil" && screen.role === "student")!, path: "/profil#postavke-izgled" }, "puno");
  const main = page.getByRole("main");
  const open = main.getByRole("button", { name: "Postavke izgleda" });
  await open.click();
  const panel = page.getByRole("complementary", { name: "Postavke izgleda" });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", {name:"Sve zajedno"}).click();
  await panel.getByText("Dodatne postavke", {exact:true}).click();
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

test("the chosen view of the tasks stays chosen after search and phone rotation, inside the page", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await otvori(page, SCREENS.find(screen => screen.path === "/student/moji-zadaci")!, "puno");
  const views = page.getByRole("group", { name: "Prikaz zadataka", exact: true });
  const sent = views.getByRole("button", { name: /^Predano/ });
  await sent.click();
  const search = page.getByRole("searchbox", { name: "Traži zadatke" });
  for (const width of [320, 390, 640, 641, 720, 1440]) {
    await page.setViewportSize({ width, height: width === 720 ? 320 : 720 });
    await search.fill(width === 720 ? "Kolegij A" : "");
    await expect(sent).toHaveAttribute("aria-pressed", "true");
    for (const button of await views.getByRole("button").all()) {
      const box = (await button.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("the views keep their labels with counts and the last rapid selection", async ({ page }) => {
  await otvori(page, SCREENS.find(screen => screen.path === "/student/moji-zadaci")!, "puno");
  const views = page.getByRole("group", { name: "Prikaz zadataka", exact: true });
  await expect(views.getByRole("button")).toHaveText(["Za predaju4", "Predano1", "Skice0"]);
  const rows = page.getByRole("region", { name: "Popis zadataka" }).locator("li[data-kind]");
  await views.evaluate(root => {
    const buttons = root.querySelectorAll("button");
    buttons[1]!.click();
    buttons[0]!.click();
    buttons[1]!.click();
  });
  await expect(rows).toHaveCount(1);
  await expect(rows).toHaveAttribute("data-kind", "predano");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await views.getByRole("button", { name: /^Za predaju/ }).click();
  await expect(rows).toHaveCount(4);
  expect(await page.getByRole("main").evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
});
