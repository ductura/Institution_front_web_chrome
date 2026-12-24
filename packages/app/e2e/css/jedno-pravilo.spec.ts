// In the whole app only one CSS rule applies to one thing (Daniel, 22. 12. 2026.). On every screen, in both themes, on a
// computer and on a phone, no two stylesheets may give one element different values with equal weight.
// When this fails: decide which rule holds and delete the other. If the losing rule is a shared part's own and other
// screens need it, let the shared part read the value from a custom property (as --seg-h, --btn-radius, --pin-size) and
// set that property on the screen. Do not make one of the two selectors heavier.
import { expect, test, type Page } from "@playwright/test";

import { setTheme, settle } from "../a11y/check";
import { SCREENS } from "../a11y/screens";
import { DOCUMENT, withheldWork } from "../fixtures/withheld-work";
import { otvori } from "../viz/otvori";
import { cssTies } from "./pravila";

const WINDOWS = [{ width: 1250, height: 900 }, { width: 390, height: 844 }];

const EDITOR = /radni-prostor\/[^/]+$|nastavi-pisati/;

async function noTies(page: Page): Promise<void> {
  for (const theme of ["dark", "light"] as const) {
    await setTheme(page, theme);
    for (const size of WINDOWS) {
      await page.setViewportSize(size);
      await settle(page);
      expect.soft(await page.evaluate(cssTies), `${theme}, ${size.width} px`).toEqual([]);
    }
  }
}

for (const screen of SCREENS) {
  test(`one CSS rule per property: ${screen.name}`, async ({ page }) => {
    await page.setViewportSize(WINDOWS[0]!);
    await otvori(page, screen, "puno");
    // The editor's own sheet and panels appear once the document is read.
    if (EDITOR.test(screen.path)) await page.locator('.ProseMirror[contenteditable="true"]').first().waitFor();
    await noTies(page);
  });
}

// The full scenario above holds one submitted version, so its comparison shows no compared text.
test("one CSS rule per property: the comparison of two versions", async ({ page }) => {
  await page.setViewportSize(WINDOWS[0]!);
  await withheldWork(page);
  await page.goto(`/aplikacija/nastavnik/rad/${DOCUMENT}/usporedba`);
  await page.getByText("Novi odlomak.").first().waitFor();
  await noTies(page);
});

test.describe("the check itself", () => {
  const sample = (css: string) => `<!doctype html><html lang="hr"><title>Proba</title><style>${css}</style>
    <main class="page"><p class="aaaaaa_row bbbbbb_person">Tekst</p></main></html>`;

  test("reports two files that set one property with equal weight, also through a shorthand with var()", async ({ page }) => {
    await page.setContent(sample(".aaaaaa_row { padding: 4px } .bbbbbb_person { padding-top: 6px }"));
    expect(await page.evaluate(cssTies)).toEqual([{
      property: "padding-top", element: "p.aaaaaa_row bbbbbb_person",
      wins: ".bbbbbb_person { 6px }", loses: ".aaaaaa_row { 4px }",
    }]);
    await page.setContent(sample(":root { --a: 4px; --b: 6px } .aaaaaa_row { padding: var(--a) } .bbbbbb_person { padding: var(--b) }"));
    expect(await page.evaluate(cssTies)).toHaveLength(4);
    await page.setContent(sample(".page p { margin: 0 } .aaaaaa_row:is(p, i) { margin: 2px }"));
    expect((await page.evaluate(cssTies)).map((tie) => tie.loses)).toEqual(Array(4).fill(".page p { 0px }"));
  });

  test("stays quiet for equal values, unequal weight, one file and media that does not apply", async ({ page }) => {
    for (const css of [
      ".aaaaaa_row { min-width: 0 } .bbbbbb_person { min-width: var(--none, 0px) }",
      ".aaaaaa_row { color: red } p.bbbbbb_person { color: blue }",
      ":where(.page) .aaaaaa_row { color: red } .page .bbbbbb_person { color: blue }",
      ".aaaaaa_row { color: red } .aaaaaa_row { color: blue }",
      ".aaaaaa_row { color: red } @media (max-width: 10px) { .bbbbbb_person { color: blue } }",
      ".aaaaaa_row { color: red !important } .bbbbbb_person { color: blue }",
    ]) {
      await page.setContent(sample(css));
      expect(await page.evaluate(cssTies), css).toEqual([]);
    }
  });
});
