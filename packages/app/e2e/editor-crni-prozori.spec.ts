// CRNI-DIJALOZI (Daniel, 25 Dec 2026): in the dark theme every window of the editor stands on the one near-black ground
// (--menu-ground), never on grey. The test runs every command of "Svi alati", so a new window is measured without being
// named here; one that takes its own colour fails. UREDIVAC-CRNO (26 Dec 2026): the parts inside the windows, the rail and
// the panels are measured too, so a grey card, field or button fails as well. Every value is invented.
import { SCREENS } from "./a11y/screens";
import { greySurfaces } from "./fixtures/grey-surfaces";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { otvori } from "./viz/otvori";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const PARTS = 6;

async function openWork(page: Page, scenario: "puno" | "prototip" = "puno") {
  await otvori(page, work, scenario);
  await skipGuide(page);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
}

async function openTools(page: Page) {
  await page.locator('.ProseMirror[contenteditable="true"]').first().click();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog", { name: "Svi alati" })).toBeVisible();
}

/** Every window on the screen: its name and the colour it really stands on. */
const windows = (page: Page) => page.evaluate(() => {
  const probe = document.createElement("i");
  probe.style.background = "var(--menu-ground)";
  (document.body ?? document.documentElement).append(probe);
  const ground = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return [...document.querySelectorAll<HTMLElement>('dialog[open], [role="dialog"], [role="alertdialog"], [role="menu"]')]
    .filter((el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && el.getBoundingClientRect().width > 0)
    .map((el) => {
      const style = getComputedStyle(el);
      const title = document.getElementById(el.getAttribute("aria-labelledby") ?? "")?.textContent;
      return {
        name: (el.getAttribute("aria-label") ?? title ?? el.id).trim(), colour: style.backgroundColor, image: style.backgroundImage,
        black: style.backgroundColor === ground && !/gradient/u.test(style.backgroundImage.replaceAll("rgba(0, 0, 0, 0)", "").replace(/linear-gradient\([, ]*\)/gu, "")),
      };
    });
});

for (let part = 0; part < PARTS; part += 1) test(`every window of the editor is black in the dark theme (${part + 1}/${PARTS})`, async ({ page }) => {
  test.setTimeout(240_000);
  await openWork(page);
  await openTools(page);
  const names = await page.getByRole("dialog", { name: "Svi alati" }).getByRole("option").evaluateAll((all) =>
    all.filter((el) => el.getAttribute("aria-disabled") !== "true").map((el) => el.querySelector("b")!.textContent!));
  expect(names.length).toBeGreaterThan(60);
  const seen = new Map<string, string>();
  const grey: string[] = [];
  const measure = async (command: string) => {
    // A command may lead to another page; only the editor and its windows are measured here.
    if (page.url().includes(work.path)) grey.push(...(await greySurfaces(page)).map((part) => `${command}: ${part}`));
    for (const found of await windows(page)) {
      if (process.env.POPIS) seen.set(found.name, `${found.colour} ${found.image.slice(0, 60)} <- ${command}`);
      if (!found.black) grey.push(`${command}: ${found.name} ${found.colour} ${found.image}`);
    }
  };
  await measure("Svi alati");
  for (const [index, name] of names.entries()) {
    if (index % PARTS !== part) continue;
    const tools = page.getByRole("dialog", { name: "Svi alati" });
    if (!(await tools.isVisible().catch(() => false))) await openTools(page);
    // "Pošalji mentoru" gets a number once an earlier tool left something to finish in the text.
    const named = new RegExp(`^${name.replace(/: \d+$/u, "").replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(: \\d+)?$`, "u");
    await tools.getByRole("option").filter({ has: page.locator("b").filter({ hasText: named }) }).first().click({ timeout: 5_000 });
    await page.waitForTimeout(350);
    await page.waitForLoadState();
    await measure(name);
    for (const glass of await page.locator("dialog[open] fieldset:not([class])").all()) await expect(glass, name).toHaveCSS("background-image", "none");
    if (process.env.POPIS && (await windows(page)).length > 0) await page.screenshot({ path: `${process.env.POPIS}/${index}.png` });
    const editing = page.locator('.ProseMirror[contenteditable="true"]').first();
    for (let i = 0; i < 3 && (await windows(page)).length > 0; i += 1) await page.keyboard.press("Escape");
    // A command that leaves the text (a reading view, another page) or a window that stays: start again from the work.
    if ((await windows(page)).length > 0 || !page.url().includes(work.path) || !(await editing.isVisible())) await openWork(page);
  }
  for (const [name, colour] of seen) console.log(`PROZOR|${name}|${colour}`);
  expect([...new Set(grey)]).toEqual([]);
});

test("no part of the editor is grey in the dark theme: the rail, the bar and the right panel", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openWork(page);
  const right = page.getByRole("complementary").last();
  for (const name of ["Mentor", "Izvori", "Pregled", "Rad", "Pomoćnik"]) {
    await right.getByRole("tab", { name: new RegExp(`^${name}`, "u") }).click();
    expect(await greySurfaces(page), name).toEqual([]);
  }
  // The measure itself: a grey card in the rail is found.
  await page.locator("button[data-rail-lead], [data-rail-faculty]").first().evaluate((el) => { el.style.transition = "none"; el.style.background = "#262726"; });
  expect(await greySurfaces(page)).toHaveLength(1);
});

test("a tool's own step on a phone has no grey: the size of a table", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openWork(page, "prototip");
  await openTools(page);
  await page.getByRole("dialog", { name: "Svi alati" }).getByRole("option").filter({ hasText: /^Tablica/u }).first().click();
  await expect(page.locator("[data-table-size] button").first()).toBeVisible();
  expect(await greySurfaces(page)).toEqual([]);
});

test("the panels of a phone stand on the same black, their feet too", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openWork(page);
  for (const name of ["Sadržaj", "Izvori", "Mentor", "Provjera"]) {
    await page.getByRole("button", { name, exact: true }).last().click();
    const panel = page.locator("dialog[data-drawer-side][open]");
    await expect(panel, name).toBeVisible();
    expect((await windows(page)).filter((found) => !found.black), name).toEqual([]);
    expect(await greySurfaces(page), name).toEqual([]);
    // A head or a foot of the panel: a part as wide as the panel, with its own ground.
    const own = await panel.evaluate((el) => [...el.querySelectorAll<HTMLElement>("*")]
      .filter((part) => part.checkVisibility() && part.getBoundingClientRect().width > el.getBoundingClientRect().width * 0.95)
      .map((part) => getComputedStyle(part).backgroundColor).filter((colour) => colour !== "rgba(0, 0, 0, 0)" && colour !== getComputedStyle(el).backgroundColor));
    expect(own, name).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
  }
});
