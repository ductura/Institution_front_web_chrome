import { expect, test, type Page } from "@playwright/test";
import { SCREENS } from "./a11y/screens";
import { otvori } from "./viz/otvori";

async function openStudentPalette(page: Page) {
  const search = page.getByRole("navigation", { name: "Studentska navigacija" })
    .getByRole("button", { name: "Pretraga", exact: true });
  await expect(search).toBeVisible();
  await search.press("Enter");
}

for (const path of ["/student/moji-zadaci", "/nastavnik/moji-kolegiji", "/ustanova/korisnici", "/operater/mjerila-pilota"]) {
  test("shell search opens and closes at phone width on " + path, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await otvori(page, SCREENS.find(screen => screen.path === path)!, "puno");
    const open = () => path === "/student/moji-zadaci" ? openStudentPalette(page) : page.keyboard.press("Control+k");
    if (path === "/student/moji-zadaci") {
      // The task list owns Ctrl/Cmd+K. The dock opens the separate global palette.
      const local = page.locator('main input[aria-keyshortcuts~="Control+K"]');
      await expect(local).toBeVisible();
      await page.keyboard.press("Control+k");
      await expect(local).toBeFocused();
      await expect(page.getByRole("dialog", { name: "Pretraga" })).toBeHidden();
      await page.keyboard.press("Tab");
    }
    await open();
    const dialog = page.getByRole("dialog", { name: "Pretraga" });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("input")).toBeFocused();
    await expect(dialog.getByRole("option").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await open();
    await dialog.getByRole("button", { name: "Zatvori pretragu" }).click();
    await expect(dialog).toBeHidden();
  });
}

test("Back restores the teacher's filtered list and expanded course", async ({ page }) => {
  await otvori(page, SCREENS.find(screen => screen.path === "/nastavnik/moji-kolegiji")!, "puno");
  await page.getByText("Upravljanje kolegijima", { exact: true }).click();
  const search = page.getByRole("searchbox", { name: "Pretraži popis" });
  const first = page.locator("section[data-appearance-card] > button[aria-expanded]").first();
  await search.fill("Kolegij A");
  await expect(first).toHaveAttribute("aria-expanded", "true");
  const soon = page.getByRole("button", { name: /^S rokom/ });
  await soon.click();
  const tasks = page.locator("section[data-appearance-card] summary").filter({ hasText: "Zadaci" }).first();
  await tasks.click();
  const submissions = page.getByRole("link", { name: /^Predaje za/ }).first();
  await expect(submissions).toBeVisible();
  const link = page.locator("section[data-appearance-card] a[href]:visible").first();
  const href = await link.getAttribute("href");
  await link.click();
  await expect(page).toHaveURL(url => url.pathname === href?.split("?")[0]);
  await page.goBack();
  await expect(search).toHaveValue("Kolegij A");
  await expect(soon).toHaveAttribute("aria-pressed", "true");
  await expect(submissions).toBeVisible();
  await expect(first).toHaveAttribute("aria-expanded", "true");
});

test("month preview is temporary, selection survives a change of view", async ({ page }) => {
  await otvori(page, { name: "Moj tjedan", path: "/student/moj-tjedan", role: "student" }, "puno");
  const calendar = page.getByRole("button", { name: "Kalendar", exact: true });
  await calendar.click();
  const day = page.locator('button[aria-controls="month-agenda"]').nth(14);
  const agenda = page.locator("#month-agenda");
  const previous = await agenda.innerText();
  await day.hover();
  await expect(agenda).not.toHaveText(previous);
  await expect(day).toHaveAttribute("aria-pressed", "false");
  await day.click();
  const selectedLabel = await day.getAttribute("aria-label");
  await day.press("PageDown");
  await expect(day).not.toHaveAttribute("aria-label", selectedLabel!);
  await expect(day).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(day).toHaveAttribute("aria-label", selectedLabel!);
  await expect(day).toBeFocused();
  await page.getByRole("button", { name: "Tjedan", exact: true }).click();
  await calendar.click();
  await expect(day).toHaveAttribute("aria-pressed", "true");
});

test("column preferences survive refresh on the institution list", async ({ page }) => {
  await otvori(page, { name: "Pokrivenost", path: "/ustanova/pokrivenost-profila", role: "institution_admin" }, "puno");
  const picker = page.locator("main details").filter({ has: page.locator("summary", { hasText: "Stupci" }) }).first();
  const first = picker.getByRole("checkbox").first();
  await picker.locator("summary").click();
  await first.uncheck();
  await first.press("Escape");
  await expect(picker.locator("summary")).toBeFocused();
  await expect(first).toBeHidden();
  await page.reload();
  await picker.locator("summary").click();
  await expect(first).not.toBeChecked();
  await picker.getByRole("button", { name: "Prikaži sve stupce" }).click();
  await expect(first).toBeChecked();
});

test("Back restores the administrator's status filter", async ({ page }) => {
  await otvori(page, SCREENS.find(screen => screen.path === "/ustanova/korisnici")!, "puno");
  const confirmed = page.getByRole("main").getByRole("button", { name: "Potvrđeni", exact: true });
  await confirmed.click();
  await page.locator('a[href="/aplikacija/ustanova/kolegiji"]:visible').first().click();
  await expect(page).toHaveURL(/ustanova\/kolegiji/);
  await page.goBack();
  await expect(confirmed).toHaveAttribute("aria-pressed", "true");
});

test("administrator can search by surname first and clear the list on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await otvori(page, SCREENS.find(screen => screen.path === "/ustanova/korisnici")!, "puno");
  const list = page.locator('[data-group-scope="admin-roles"]');
  const field = list.getByRole("searchbox", { name: "Pretraži popis" });
  await field.fill("Horvat   ana");
  await expect(list.getByText("Ana Horvat", { exact: true }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await field.fill("Horvat nepostojeće");
  await expect(list.getByText("Nema rezultata za ovaj odabir.")).toBeVisible();
  await list.getByRole("button", { name: "Očisti pretragu" }).click();
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
});

test("clearing an empty result keeps the administrator's status on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await otvori(page, SCREENS.find(screen => screen.path === "/ustanova/korisnici")!, "puno");
  const list = page.locator('[data-group-scope="admin-roles"]');
  const confirmed = list.getByRole("button", { name: "Potvrđeni", exact: true });
  const field = list.getByRole("searchbox", { name: "Pretraži popis" });
  await confirmed.click();
  await field.fill("nema takvog korisnika");
  const reset = list.getByRole("button", { name: "Izbriši upit" });
  await expect(reset).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await reset.click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("");
  await expect(confirmed).toHaveAttribute("aria-pressed", "true");
  await expect(reset).toHaveCount(0);
});

test("an unbroken course query fits on a narrow phone and Escape clears it", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await otvori(page, SCREENS.find(screen => screen.path === "/student/moji-kolegiji")!, "puno");
  const field = page.getByLabel("Traži među kolegijima", { exact: true });
  await field.fill("abc".repeat(60));
  const enrol = page.getByRole("button", { name: "Upiši ga kodom" });
  await expect(enrol).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await field.press("Escape");
  await expect(enrol).toBeHidden();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("");
});

test("keyboard users can leave the phone menu and clear an empty search", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await otvori(page, SCREENS.find(s => s.path === "/student/moji-zadaci")!, "puno");
  const menu = page.getByRole("navigation", { name: "Studentska navigacija" }).getByRole("button", { name: "Profil", exact: true });
  await menu.press("Enter");
  await expect(page.getByRole("link", { name: "Moj profil", exact: true })).toBeFocused();
  await expect(page.locator("aside a[href]:focus")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await openStudentPalette(page);
  const dialog = page.getByRole("dialog", { name: "Pretraga" });
  const input = dialog.locator("input");
  await input.fill("nepostojeci-upit-1234567");
  await dialog.getByRole("button", { name: "Očisti upit" }).click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(dialog.getByRole("option").first()).toBeVisible();
});

test("global search stays inside the visible area above the phone keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await otvori(page, SCREENS.find(s => s.path === "/student/moji-zadaci")!, "puno");
  await expect(page.getByRole("navigation", { name: "Studentska navigacija" })).toBeVisible();
  await openStudentPalette(page);
  const dialog = page.getByRole("dialog", { name: "Pretraga" });
  const input = dialog.locator("input");
  const result = dialog.getByRole("option").first();
  await expect(result).toBeVisible();
  // A virtual keyboard can pan and shrink the visual viewport without changing the layout viewport.
  for (const [height, offsetTop] of [[320, 65], [720, 0]] as const) {
    await page.evaluate(({ height, offsetTop }) => {
      const viewport = window.visualViewport!;
      Object.defineProperties(viewport, { height: { configurable: true, value: height }, offsetTop: { configurable: true, value: offsetTop } });
      viewport.dispatchEvent(new Event("resize"));
      viewport.dispatchEvent(new Event("scroll"));
    }, { height, offsetTop });
    for (const part of [dialog, input, result]) {
      await expect.poll(async () => {
        const box = await part.boundingBox();
        return !!box && box.y >= offsetTop && box.y + box.height <= offsetTop + height + 1;
      }).toBe(true);
    }
    await expect(input).toBeFocused();
  }
});

test("the operator can reach every role filter without panning on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await otvori(page, { name: "Aktivne sesije", path: "/operater/aktivne-sesije", role: "operator" }, "puno");
  const roles = page.getByRole("group", { name: "Uloga", exact: true });
  const students = roles.getByRole("button", { name: "Studenti" });
  await expect(students).toBeVisible();
  for (const button of await roles.getByRole("button").all()) {
    const box = await button.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  }
  await students.click();
  await expect(students).toHaveAttribute("aria-pressed", "true");
});
