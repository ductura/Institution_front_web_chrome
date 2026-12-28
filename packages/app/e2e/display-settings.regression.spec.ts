// STU-POSTAVKE-PRIKAZA-2: the display settings of the profile hold on every page, not only inside the side shell.
// Invented data only (the generated fake server). What a stylesheet decides is measured on the built app.
import { expect, test, type Page } from "@playwright/test";

import { open as openScreen } from "./a11y/check";
import { SCREENS, type Screen } from "./a11y/screens";
import { otvori } from "./viz/otvori";

const DISPLAY = { textSize: "100", motion: "system", contrast: "standard", spacing: "standard" };
const screen = (path: string, role: string): Screen => SCREENS.find((s) => s.path === path && s.role === role)!;
/** The section of the profile that holds the display settings. */
const display: Screen = { ...screen("/profil", "student"), path: "/profil#postavke-izgled" };
const keep = (page: Page, prefs: Partial<typeof DISPLAY>, look?: string) => page.addInitScript(([display, appearance]) => {
  localStorage.setItem("ductura.display.v1", display!);
  if (appearance) localStorage.setItem("ductura.appearance.v1", appearance);
}, [JSON.stringify({ ...DISPLAY, ...prefs }), look ? JSON.stringify({ look }) : ""] as const);

/** The alpha of a computed colour; 1 when it has none written. */
const alpha = (color: string) => {
  const slash = /\/\s*([\d.]+)\s*\)/.exec(color) ?? /^rgba\([^)]*,\s*([\d.]+)\)/.exec(color);
  return slash ? Number(slash[1]) : 1;
};

test("a page without the side shell opened directly follows the kept motion and contrast, and another tab", async ({ page, context }) => {
  await keep(page, { motion: "reduce", contrast: "more" });
  const work = SCREENS.find((s) => s.name === "student: rad")!;
  await openScreen(page, work);
  const html = page.locator("html");
  await expect(page.locator("[data-shell]")).toHaveCount(0);
  await expect(html).toHaveAttribute("data-display-motion", "reduce");
  await expect(html).toHaveAttribute("data-display-contrast", "more");

  const other = await context.newPage();
  await openScreen(other, display);
  await other.getByRole("main").getByRole("button", { name: "Kao sustav", exact: true }).click();
  await expect(html).not.toHaveAttribute("data-display-motion", "reduce");
  await expect(html).toHaveAttribute("data-display-contrast", "more");
});

test("less motion from the profile stops the unfolding of <details>", async ({ page }) => {
  await otvori(page, display, "puno");
  // A plain <details> of the page: the rule is the shared one (prototype.css), not of one component.
  const duration = () => page.evaluate(() => {
    const details = document.createElement("details");
    details.innerHTML = "<summary>Sažetak</summary><p>Tekst</p>";
    document.querySelector("main")!.append(details);
    const property = getComputedStyle(details, "::details-content").transitionProperty;
    details.remove();
    return property;
  });
  expect(await duration()).toContain("block-size");
  await page.getByRole("main").getByRole("button", { name: "Smanjeno", exact: true }).click();
  await expect.poll(duration).toBe("none");
});

// ARH-E5: the institution can lock the theme to the system one. The answer is stubbed in the shape of settings.personal.get.
test("the institution's locked theme holds on a page of the signed-in host and the profile explains it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openScreen(page, display);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.route("**/api/v1/settings/personal", (route) => route.fulfill({ json: { values: [
    { key: "display.theme", value: "system", source: "institution", bound: { locked: true }, updatedAt: null },
  ] } }));
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("main").getByText("Temu određuje Vaša ustanova", { exact: false })).toBeVisible();
  // The person's own choice (dark) stays kept on the device and returns once the lock is gone.
  await page.unroute("**/api/v1/settings/personal");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("main").getByText("Temu određuje Vaša ustanova", { exact: false })).toHaveCount(0);
});

for (const look of ["Original", "Glass"]) {
  test(`higher contrast makes the notifications and the page's sheets opaque, look ${look}`, async ({ page }) => {
    await keep(page, { contrast: "more" }, look);
    await otvori(page, screen("/student/moji-zadaci", "student"), "puno");
    await expect(page.locator("html")).toHaveAttribute("data-look", look);
    await page.getByRole("button", { name: /^Obavijesti/ }).first().click();
    const panel = page.getByRole("dialog", { name: "Popis obavijesti", exact: true });
    await expect(panel).toBeVisible();
    const surface = await panel.evaluate((node) => {
      const style = getComputedStyle(node);
      return { color: style.backgroundColor, blur: style.backdropFilter };
    });
    expect(alpha(surface.color)).toBe(1);
    expect(surface.blur).toBe("none");
    // The sheets of the page: the tokens a card reads resolve to colours without transparency.
    const sheets = await page.getByRole("main").evaluate((main) => ["--glass-card", "--glass-panel", "--glass-raised", "--mist"].map((name) => {
      const probe = document.createElement("div");
      probe.style.backgroundColor = `var(${name})`;
      main.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    }));
    for (const color of sheets) expect([color, alpha(color)]).toEqual([color, 1]);
  });
}

test("higher contrast keeps the cards of a submission step opaque, outside the shell", async ({ page }) => {
  await keep(page, { contrast: "more" });
  await openScreen(page, SCREENS.find((s) => s.name === "student: predaja, pregled")!);
  await expect(page.locator("[data-shell]")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-display-contrast", "more");
  const card = await page.getByRole("main").evaluate((main) => {
    const probe = document.createElement("div");
    probe.style.backgroundColor = "var(--glass-card)";
    main.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  });
  expect([card, alpha(card)]).toEqual([card, 1]);
});

test("the wider spacing reaches the operator's shell, which has no role of its own", async ({ page }) => {
  await openScreen(page, screen("/operater/mjerila-pilota", "operator"));
  await expect(page.locator("[data-shell-role]")).toHaveCount(0);
  const spacing = () => page.getByRole("main").evaluate((main) => getComputedStyle(main).letterSpacing);
  expect(await spacing()).toBe("normal");
  await page.evaluate((prefs) => {
    localStorage.setItem("ductura.display.v1", prefs);
  }, JSON.stringify({ ...DISPLAY, spacing: "wide" }));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-display-spacing", "wide");
  await expect.poll(async () => Number.parseFloat(await spacing())).toBeGreaterThan(0);
});

test("in a very narrow view at 130 % the pressed pad covers only the chosen option of a wrapped switch", async ({ page }) => {
  await keep(page, { textSize: "130" });
  await page.setViewportSize({ width: 260, height: 740 });
  await otvori(page, display, "puno");
  const main = page.getByRole("main");
  let wrapped = 0;
  for (const name of ["Veličina slova", "Kretanje", "Kontrast", "Razmak redaka i slova"]) {
    const group = main.getByRole("group", { name, exact: true });
    for (const button of await group.getByRole("button").all()) {
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => group.evaluate((root) => {
        const pad = root.querySelector(":scope > span")!.getBoundingClientRect();
        const on = root.querySelector('[aria-pressed="true"]')!.getBoundingClientRect();
        return Math.max(Math.abs(pad.top - on.top), Math.abs(pad.left - on.left), Math.abs(pad.width - on.width), Math.abs(pad.height - on.height));
      })).toBeLessThan(1.5);
    }
    if (await group.evaluate((root) => new Set([...root.querySelectorAll("button")].map((b) => b.offsetTop)).size > 1)) wrapped += 1;
  }
  // The case itself: without a switch on two rows this test would prove nothing.
  expect(wrapped).toBeGreaterThan(0);
  await page.setViewportSize({ width: 320, height: 740 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
