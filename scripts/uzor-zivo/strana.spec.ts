// pnpm test:uzor-zivo: funkcije koje mjere stranicu, na malim izmišljenim stranicama. Ne treba ni aplikaciju ni poslužitelj.
import { expect, test, type Page } from "@playwright/test";

import { kontrole, mjeriUcinak, pocniUcinak, raspored, stanje, ucinak } from "./strana.mjs";

const mjeri = async (page: Page, html: string) => { await page.setViewportSize({ width: 400, height: 600 }); await page.setContent(`<body style="margin:0"><main>${html}</main></body>`); return page.evaluate(raspored, "main"); };
const DUGO = "Vrlo dugi naziv kolegija koji nikako ne stane u jedan redak uskog zaslona";

test("prelijevanje i odrezan tekst se nalaze i imenuju", async ({ page }) => {
  expect(await mjeri(page, `<h1 style="white-space:nowrap">${DUGO}</h1>`)).toEqual(["stranica se vodoravno pomiče", expect.stringContaining("<h1> „Vrlo dugi")]);
  expect(await mjeri(page, `<div style="display:contents"><p style="white-space:nowrap;overflow:hidden">${DUGO}</p></div>`)).toEqual([expect.stringMatching(/<p>.*vodoravno je odrezan/)]);
  expect(await mjeri(page, `<p style="height:20px;overflow:hidden;line-height:20px">${DUGO}</p>`)).toEqual([expect.stringMatching(/odozdo je odrezan/)]);
  expect(await mjeri(page, `<p style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${DUGO}</p>`)).toEqual([expect.stringMatching(/trotočkom/)]);
  expect(await mjeri(page, `<div style="height:300px;overflow-y:auto" role="dialog"><p style="white-space:nowrap">${DUGO}</p></div>`)).toEqual([expect.stringMatching(/širi je od zaslona/)]);
});

test("ispravan raspored nema nalaza", async ({ page }) => {
  expect(await mjeri(page, `<h1>${DUGO}</h1><p title="${DUGO}" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${DUGO}</p>
    <div style="overflow-x:auto"><table><tr><td style="white-space:nowrap">${DUGO}</td></tr></table></div>
    <span style="position:absolute;width:1px;height:1px;overflow:hidden;white-space:nowrap">${DUGO}</span>
    <h2 style="overflow:hidden;line-height:1.1;margin:0;font-size:40px">Đđ Žg</h2>`)).toEqual([]);
});

test("stanje razlikuje učitavanje s porukom i bez nje", async ({ page }) => {
  const uz = async (html: string) => { await page.setContent(`<main>${html}</main>`); return page.evaluate(stanje, "main"); };
  expect(await uz('<p role="status">Učitavanje popisa…</p>')).toMatchObject({ ima: true, ucitava: ["Učitavanje popisa…"], porukaUcitavanja: true });
  expect(await uz('<div aria-busy="true" style="width:20px;height:20px"></div>')).toMatchObject({ ucitava: ["(bez teksta) <div>"], porukaUcitavanja: false });
  expect(await uz('<p role="alert">Nije uspjelo.</p><button>Pokušaj ponovno</button>')).toMatchObject({ ucitava: [], upozorenja: ["Nije uspjelo."], gumbi: ["Pokušaj ponovno"] });
});

test("mrtva kontrola nema učinka, živa ima", async ({ page }) => {
  await page.setContent(`<main><button>Mrtav</button><button onclick="document.querySelector('output').textContent='da'">Živ</button>
    <button onclick="this.style.opacity='0.9'">Samo svoj stil</button><input type="checkbox" aria-label="Kvačica"><button disabled>Ne</button><output></output></main>`);
  const popis = await page.evaluate(kontrole, ["main", kontrole.izbor]);
  expect(popis.map((k) => [k.kljuc, k.onemogucena])).toEqual([["button:Mrtav", false], ["button:Živ", false], ["button:Samo svoj stil", false], ["checkbox:Kvačica", false], ["button:Ne", true]]);
  const klik = async (i: number) => {
    await page.evaluate(kontrole, ["main", kontrole.izbor]);
    await page.evaluate(pocniUcinak, i);
    await page.evaluate(mjeriUcinak);
    await page.locator("button,input").nth(i).click();
    return page.evaluate(ucinak);
  };
  expect(await klik(0)).toEqual([]);
  expect(await klik(1)).toEqual(["promjena na stranici"]);
  expect(await klik(2)).toEqual([]);
  expect(await klik(3)).toEqual(["samo vlastita kvačica"]);
});
