// CRNI-DIJALOZI (Daniel, 25 Dec 2026): in the dark theme floating dialogs use dialog glass, while navigation stays on the near-black ground
// (--menu-ground), never on grey. The test runs every command of "Svi alati", so a new window is measured without being
// named here; one that takes its own colour fails. UREDIVAC-CRNO (26 Dec 2026): the parts inside the windows, the rail and
// the panels are measured too, so a grey card, field or button fails as well. Every value is invented.
import { SCREENS } from "./a11y/screens";
import { greySurfaces } from "./fixtures/grey-surfaces";
import { skipGuide } from "./fixtures/guide";
import { pixels } from "./fixtures/pixels";
import { expect, test, type Page } from "./fixtures/test";
import { otvori } from "./viz/otvori";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const PARTS = 6;
// The provenance report lives under the same assignment URL, but it is a separate page.
const inEditor = (page: Page) => new URL(page.url()).pathname === `/aplikacija${work.path}`;

async function openWork(page: Page, scenario: "puno" | "prototip" = "puno") {
  await otvori(page, work, scenario);
  expect(inEditor(page)).toBe(true);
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
  probe.style.background = "var(--dialog-fill), var(--dialog-base)";
  const glass = getComputedStyle(probe).backgroundColor;
  const gradient = getComputedStyle(probe).backgroundImage;
  probe.remove();
  return [...document.querySelectorAll<HTMLElement>('dialog[open], [role="dialog"], [role="alertdialog"], [role="menu"]')]
    .filter((el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && el.getBoundingClientRect().width > 0)
    .map((el) => {
      const style = getComputedStyle(el);
      const title = document.getElementById(el.getAttribute("aria-labelledby") ?? "")?.textContent;
      return {
        name: (el.getAttribute("aria-label") ?? title ?? el.id).trim(), colour: style.backgroundColor, image: style.backgroundImage,
        matchesMaterial: el.matches("[data-window]")
          ? style.backgroundColor === glass && style.backgroundImage === gradient
          : style.backgroundColor === ground && !/gradient/u.test(style.backgroundImage.replaceAll("rgba(0, 0, 0, 0)", "").replace(/linear-gradient\([, ]*\)/gu, "")),
      };
    });
});

test("the palette opens the provenance report outside the editor", async ({ page }) => {
  await openWork(page);
  await openTools(page);
  const option = page.getByRole("dialog", { name: "Svi alati" }).getByRole("option")
    .filter({ has: page.locator("b").filter({ hasText: /^Izmjene i podrijetlo$/u }) });
  await expect(option).not.toHaveAttribute("aria-disabled", "true");
  await option.click();
  await expect(page).toHaveURL(url => url.pathname === `/aplikacija${work.path}/podrijetlo-teksta`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]')).toHaveCount(0);
});

for (let part = 0; part < PARTS; part += 1) test(`editor windows use the expected dark material (${part + 1}/${PARTS})`, async ({ page }) => {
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
    if (inEditor(page)) grey.push(...(await greySurfaces(page)).map((part) => `${command}: ${part}`));
    for (const found of await windows(page)) {
      if (process.env.POPIS) seen.set(found.name, `${found.colour} ${found.image.slice(0, 60)} <- ${command}`);
      if (!found.matchesMaterial) grey.push(`${command}: ${found.name} ${found.colour} ${found.image}`);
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
    if ((await windows(page)).length > 0 || !inEditor(page) || !(await editing.isVisible())) await openWork(page);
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
    expect((await windows(page)).filter((found) => !found.matchesMaterial), name).toEqual([]);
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

for (const [width, height] of [[1440, 900], [390, 844]] as const) test(`every part of the editor is the same black on the screen, and the sheet another (${width})`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await page.addInitScript(() => localStorage.setItem("ductus.sheetTheme", "dark"));
  await openWork(page, "prototip");
  const shell = page.locator("[data-work-experience]");
  const phone = width === 390;
  const parts = {
    header: shell.locator("> [data-editor-chrome]").first(),
    tools: page.locator("[data-above-sheet]"),
    bottom: phone ? page.locator("[data-student-dock]") : shell.locator("> div").filter({ has: page.locator("[data-status-bar]") }),
    ...(phone ? {} : { left: page.locator("aside").first(), right: page.locator("aside").last(), stage: page.locator("[data-work-scroll]") }),
  };
  const line = "1px solid rgb(85, 86, 82)";
  for (const [name, part] of Object.entries(parts)) {
    // The sheet lies on the space round it, so that space is measured in the gap on its left.
    if (name === "stage") {
      const [space, sheet] = [(await part.boundingBox())!, (await page.locator("article.sheet").boundingBox())!];
      const gap = await page.evaluateHandle((box) => {
        const el = document.body.appendChild(document.createElement("i"));
        el.id = "gap";
        el.style.cssText = `position:fixed;pointer-events:none;left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px`;
        return el;
      }, { x: space.x, y: space.y, width: sheet.x - space.x, height: space.height });
      expect(await pixels(page, page.locator("#gap")), name).toEqual({ main: "rgb(25, 26, 26)", tints: 0 });
      await gap.evaluate((el) => el.remove());
      continue;
    }
    const { main, tints } = await pixels(page, part);
    expect(main, name).toBe("rgb(25, 26, 26)");
    // Only the soft edges of letters and icons may be near the ground; a blur or a shadow tints far more.
    expect(tints, name).toBeLessThan(0.02);
  }
  expect((await pixels(page, page.locator("article.sheet h1, article.sheet .ProseMirror p").first())).main).toBe("rgb(34, 35, 35)");
  // The lines between the parts are one colour; a hidden panel takes its line with it.
  await expect(parts.tools).toHaveCSS("border-bottom", line);
  await expect(parts.bottom).toHaveCSS("border-top", line);
  if (phone) return;
  await expect(parts.left!).toHaveCSS("border-right", line);
  await expect(parts.right!).toHaveCSS("border-left", line);
  await page.locator('[data-side-toggle="right"]').click();
  await expect(parts.right!).toBeHidden();
});

for (const sheet of ["dark", "light"] as const) for (const width of [1440, 390]) test(`the quote in Mentor is as black as the dark sheet (${width}, ${sheet} sheet)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await page.addInitScript((value) => localStorage.setItem("ductus.sheetTheme", value), sheet);
  await openWork(page, "prototip");
  if (width === 390) await page.getByRole("button", { name: "Mentor", exact: true }).last().click();
  const quote = page.locator("[data-card-quote]:visible").first();
  const look = async () => {
    await expect(quote).toHaveCSS("background-color", "rgb(34, 35, 35)");
    await expect(quote).toHaveCSS("color", "rgb(243, 239, 230)");
    await expect(quote).toHaveCSS("box-shadow", "none");
    // One thin line all round, so none stands beside the quote.
    for (const side of ["top", "right", "bottom", "left"]) await expect(quote).toHaveCSS(`border-${side}`, "1px solid rgb(71, 72, 68)");
  };
  await look();
  await quote.evaluate((el) => el.scrollIntoView({ block: "center" })); // clear of the foot of the panel
  // On a phone the panel slides in first.
  await expect.poll(async () => (await pixels(page, quote)).main).toBe("rgb(34, 35, 35)");
  await quote.hover();
  await look();
  expect(await greySurfaces(page)).toEqual([]);
  // The measure itself: a quote on light paper is found.
  await quote.evaluate((el) => { el.style.transition = "none"; el.style.setProperty("background", "#fdfcf8", "important"); });
  expect(await greySurfaces(page)).toHaveLength(1);
});
