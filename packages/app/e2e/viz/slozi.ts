// WEB-PR-SNIMKE: puts the "prije" and "poslije" shots together: a diff image per shot pair and one page,
// viz-out/prije-poslije/index.html. Run from packages/app: node e2e/viz/slozi.ts <grana>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

import { SIRINE, STRANE, TEME_PP, mapaSnimki, stranicaHtml, type Mjerenje, type Stavka } from "./prijeposlije.ts";
import { slug } from "./slug.ts";
import { razlika } from "./razlika.ts";

const OUT = resolve(import.meta.dirname, "../../viz-out/prije-poslije");
const odabir = JSON.parse(readFileSync(resolve(OUT, "odabir.json"), "utf8")) as
  { baza: string; razlog: string; datoteke: string[]; ekrani: { name: string; novo: boolean }[] };

const browser = await chromium.launch();
const page = await browser.newPage();
const stavke: Stavka[] = [];
for (const { name, novo } of odabir.ekrani) {
  const s = slug(name);
  const mjerenja: Mjerenje[] = [];
  for (const tema of TEME_PP) for (const sirina of SIRINE) {
    const [prije, poslije] = STRANE.map((strana) => mapaSnimki(OUT, strana, s, tema, sirina)) as [string, string];
    const ima = { prije: existsSync(prije), poslije: existsSync(poslije) };
    let posto: number | null = null;
    if (ima.prije && ima.poslije) {
      const png = mapaSnimki(OUT, "prije", s, tema, sirina).replace("/prije/", "/razlika/");
      mkdirSync(resolve(png, ".."), { recursive: true });
      posto = (await razlika(page, poslije, prije, { png, json: png.replace(/\.png$/, ".json") })).posto;
    }
    mjerenja.push({ tema, sirina, ...ima, posto });
  }
  stavke.push({ name, slug: s, novo, mjerenja });
}
await browser.close();
writeFileSync(resolve(OUT, "index.html"), stranicaHtml(stavke, {
  baza: odabir.baza, grana: process.argv[2] ?? "grana", razlog: odabir.razlog, datoteke: odabir.datoteke, vrijeme: new Date().toISOString(),
}));
const razl = stavke.filter((s) => s.mjerenja.some((m) => (m.posto ?? 0) > 0)).length;
console.log(`PR-snimke: ${stavke.length} ekrana, ${razl} s razlikom: ${resolve(OUT, "index.html")}`);
