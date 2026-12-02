// WEB-PR-SNIMKE: one side of a before/after pass. STRANA=prije shoots the base build, STRANA=poslije the
// branch build, both over the screens of viz-out/prije-poslije/odabir.json (odaberi.ts), at 390 and 1280 px,
// light and dark. VIZ_URL is the running host. Shots go to viz-out/prije-poslije/<strana>/<slug>/<tema>-<px>.png;
// slozi.ts puts the two sides together. Not a gate: nothing here compares.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "@playwright/test";

import { setTheme } from "../a11y/check";
import { SCREENS } from "../a11y/screens";
import { otvori } from "./otvori";
import { SCENARIJ } from "./pairs";
import { slug } from "./slug";
import { SIRINE, STRANE, TEME_PP, mapaSnimki, type Strana } from "./prijeposlije";

const STRANA = process.env.STRANA as Strana;
if (!STRANE.includes(STRANA)) throw new Error(`STRANA mora biti prije ili poslije, dobiveno: ${process.env.STRANA}`);
const OUT = resolve(import.meta.dirname, "../../viz-out/prije-poslije");
const odabir = JSON.parse(readFileSync(resolve(OUT, "odabir.json"), "utf8")) as { ekrani: { name: string; novo: boolean }[] };
const MASK = "[data-viz-mask]";

for (const { name, novo } of odabir.ekrani) {
  const screen = SCREENS.find((s) => s.name === name);
  if (screen === undefined) throw new Error(`ekran ${name} nije u e2e/a11y/screens.ts`);
  // A screen the base does not have has no "before": the page says so instead of shooting its 404.
  if (STRANA === "prije" && novo) continue;
  for (const width of SIRINE) {
    test(`${name} · ${width} · ${STRANA}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await otvori(page, screen, SCENARIJ);
      for (const tema of TEME_PP) {
        await setTheme(page, tema);
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: mapaSnimki(OUT, STRANA, slug(name), tema, width), fullPage: true, mask: [page.locator(MASK)] });
      }
    });
  }
}
