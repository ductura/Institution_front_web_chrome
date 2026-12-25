import { expect, test, type Page } from "@playwright/test";
import { SCREENS } from "./a11y/screens";
import { otvori } from "./viz/otvori";

// ED-OGL-13: the editor's controls move as the sample paper's do. Both pages are open in the same browser and the
// computed styles are compared, so a rule that wins over the sample's fails here whatever file it stands in.
const RAIL = ["Dodaj poglavlje", "Pronađi alat", "Struktura rada", "Moje bilješke", "Povijest rada", "Prikaz"];
const NAMES = [...RAIL, "Predaj rad", "Prikaži ili sakrij sadržaj", "Podebljano", "Kurziv", "Navod", "Umetni", "Prikaži ili sakrij alate"];

const read = (page: Page) => page.evaluate((names) => Object.fromEntries(names.map((name) => {
  const found = [...document.querySelectorAll<HTMLElement>("button, a, summary")].find((e) =>
    e.offsetWidth > 0 && (e.getAttribute("aria-label") ?? e.innerText).replace(/\s+/gu, " ").trim().startsWith(name));
  if (!found) return [name, null];
  const { transitionProperty, transitionDuration, borderRadius } = getComputedStyle(found);
  return [name, { transitionProperty, transitionDuration, borderRadius }];
})), NAMES);

async function open(page: Page, which: "sample" | "editor") {
  if (which === "sample") {
    await page.goto("/aplikacija/ogledni-rad");
    await page.locator("#writing h2").first().waitFor();
    return;
  }
  await otvori(page, SCREENS.find((s) => s.name === "student: radni prostor")!, "puno");
  await page.locator('.ProseMirror[contenteditable="true"]').first().waitFor();
}

test("the editor's controls change colour and are rounded as in the sample paper", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, "sample");
  const sample = await read(page);
  for (const name of NAMES) expect(sample[name], name).not.toBeNull();
  await open(page, "editor");
  await expect.poll(() => read(page)).toEqual(sample);

  await page.getByRole("button", { name: "Preskoči vodič" }).click();
  const bold = page.getByRole("button", { name: "Podebljano", exact: true }).first();
  await bold.hover();
  await page.mouse.down();
  await expect(bold).toHaveCSS("filter", "brightness(0.91)");
  await page.mouse.up();

  await page.evaluate(() => { document.documentElement.dataset.animation = "off"; });
  expect((await read(page))["Podebljano"]?.transitionDuration).toBe("0s");
  await page.evaluate(() => { delete document.documentElement.dataset.animation; });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [name, style] of Object.entries(await read(page))) expect(style?.transitionProperty, name).toBe("none");
});

// Every control of the bars, also where the two name it differently: [the sample's name, the editor's]. The style control is named by the current style,
// so it is found by its action.
const ROUNDED: readonly (readonly [string, string])[] = [
  ["Poništi", "Poništi"], ["Ponovi", "Ponovi"], ["Stil odlomka", "[data-toolbar-action=block]"], ["Podebljano", "Podebljano"], ["Kurziv", "Kurziv"],
  ["Svi alati i naredbe", "Svi alati i naredbe"], ["Pisanje bez ometanja", "Fokus"], ["Dodaj poglavlje", "Dodaj poglavlje"],
];
const WIDE: typeof ROUNDED = [["Pisanje", "Pisanje"], ["Čitanje", "Čitanje"], ["Izvoz rada", "Preuzmi kao Word"], ["Promijeni temu", "Prebaci na svijetlu temu"]];
const NARROW: typeof ROUNDED = [["Sadržaj i alati", "Sadržaj i alati"]];

const radii = (page: Page, names: string[]) => page.evaluate((wanted) => wanted.map((name) => {
  const found = [...document.querySelectorAll<HTMLElement>("button, select")].filter((e) => e.offsetWidth > 0
    && (name.startsWith("[") ? e.matches(name) : (e.getAttribute("aria-label") ?? e.innerText).replace(/\s+/gu, " ").trim() === name));
  return found.length === 0 ? "none" : [...new Set(found.map((e) => getComputedStyle(e).borderRadius))].join(", ");
}), names);

for (const [width, controls] of [[1440, [...ROUNDED, ...WIDE]], [390, [...ROUNDED, ...NARROW]]] as const) {
  test(`every control of the bars is rounded as in the sample paper at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, "sample");
    const sample = await radii(page, controls.map(([name]) => name));
    expect(sample).not.toContain("none");
    await open(page, "editor");
    const said = (found: string[]) => Object.fromEntries(controls.map(([, name], i) => [name, found[i]]));
    await expect.poll(async () => said(await radii(page, controls.map(([, name]) => name)))).toEqual(said(sample));
  });
}

test("a select in the editor keeps the browser's arrow, as in the sample paper", async ({ page }) => {
  // Bare selects of both pages: a rule that takes the arrow away, or paints over a drawn one, shows here.
  const arrow = () => page.evaluate(() => {
    const select = document.querySelector("select:not([class])") ?? document.body.appendChild(document.createElement("select"));
    const { appearance, backgroundImage } = getComputedStyle(select);
    return { appearance, backgroundImage };
  });
  await open(page, "sample");
  await page.evaluate(() => document.querySelector<HTMLElement>('[data-act="structure"]')!.click());
  await page.locator("#modal select").first().waitFor();
  const sample = await arrow();
  expect(sample).toEqual({ appearance: "auto", backgroundImage: "none" });
  await open(page, "editor");
  expect(await arrow()).toEqual(sample);
});
