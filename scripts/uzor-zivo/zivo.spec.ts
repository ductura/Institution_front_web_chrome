// pnpm uzor:zivo: svaka radnja iz opisa kroz sučelje, zahtjev, osvježavanje i prazan preglednik; zatim kontrole bez učinka.
import { randomUUID } from "node:crypto";

import { test, type Page } from "@playwright/test";

import { bazen, izvedi, lokator, naStogu, opis, opseg, otvoriLazno, prazanPreglednik, prijaviNaStog, Promet, spremno, zakljuci, zapisi, type Trajno, type Vrijednosti } from "./pokretac";
import { isti, ispitanoKontrola, popuni, zastoPrije } from "./pravila.mjs";
import { kontrole, mjeriUcinak, pocniUcinak, ucinak } from "./strana.mjs";

type Kontrola = ReturnType<typeof kontrole>[number];

/** null: kontrole nema ili joj se stanje ne može pročitati. To nije „ne vrijedi”. */
async function vrijedi(page: Page, t: Trajno, v: Vrijednosti) {
  if (t.tekst !== undefined) return (await page.locator(opseg).getByText(popuni(t.tekst, v)).filter({ visible: true }).count()) > 0;
  const l = lokator(page, t.kontrola!, v);
  if ((await l.count()) !== 1) return null;
  if (t.vrijednost !== undefined) return (await l.evaluate((e) => (e instanceof HTMLSelectElement ? e.selectedOptions[0]?.label : (e as HTMLInputElement).value))) === popuni(t.vrijednost, v);
  const [stisnuto, ukljuceno] = await Promise.all([l.getAttribute("aria-pressed"), l.isChecked().catch(() => null)]);
  const je = stisnuto === null ? ukljuceno : stisnuto === "true";
  return je === null ? null : je === t.ukljuceno;
}
async function postane(page: Page, t: Trajno, v: Vrijednosti, ms = 10_000) {
  for (const kraj = Date.now() + ms; Date.now() < kraj; await page.waitForTimeout(150)) if (await vrijedi(page, t, v)) return true;
  return false;
}

for (const radnja of opis.radnje ?? []) {
  test(`radnja: ${radnja.ime}`, async ({ browser }, info) => {
    const nalaz = (t: string) => zapisi(info, "nalaz", `radnja „${radnja.ime}”: ${t}`);
    const neprovjereno = (t: string) => zapisi(info, "neprovjereno", `radnja „${radnja.ime}”: ${t}`);
    const sto = radnja.trajno.tekst ?? radnja.trajno.kontrola!;
    const jedinstveno = randomUUID().slice(0, 8);
    let page: Page, promet: Promet, v: Vrijednosti = {}, kontekst;
    if (naStogu) {
      ({ kontekst, page, v } = await prijaviNaStog(browser));
      promet = new Promet(page);
      await page.goto(`/aplikacija${popuni(opis.putanja, v)}`);
      await spremno(page, promet);
    } else ({ kontekst, page, promet } = await otvoriLazno(browser));
    v = { ...v, jedinstveno };
    try {
      if (radnja.pripremi !== undefined && await vrijedi(page, radnja.trajno, v) === true) {
        await izvedi(page, radnja.pripremi, v);
        await promet.mirno();
        if (naStogu) { await page.reload(); await spremno(page, promet); }
      }
      const zasto = zastoPrije(await vrijedi(page, radnja.trajno, v));
      if (zasto !== null) { neprovjereno(`„${popuni(sto, v)}” ${zasto}`); return; }
      const od = promet.svi.length;
      let zadnji: string;
      try { zadnji = await izvedi(page, radnja.koraci, v); } catch (e) { nalaz((e as Error).message); return; }
      const nadji = () => promet.svi.slice(od).find((z) => isti(radnja.zahtjev, z.metoda, z.putanja));
      for (const kraj = Date.now() + 10_000; Date.now() < kraj && !nadji()?.status; ) await page.waitForTimeout(50);
      const poslan = nadji();
      if (poslan === undefined) {
        const drugi = promet.svi.slice(od).filter((z) => z.metoda !== "GET").map((z) => `${z.metoda} ${z.putanja}`);
        nalaz(`nakon ${zadnji} nije poslan ${radnja.zahtjev}${drugi.length ? ` (poslano: ${drugi.join(", ")})` : "; promjena je ostala samo u pregledniku"}`); return;
      }
      if (poslan.status === null || poslan.status >= 300) { nalaz(`${radnja.zahtjev} nije uspio (${poslan.status ?? "bez odgovora"})`); return; }
      if (radnja.uTijelu !== false && radnja.koraci.some((k) => k.tekst?.includes("{jedinstveno}")) && !poslan.tijelo.includes(jedinstveno)) nalaz(`${radnja.zahtjev} ne nosi upisani tekst`);
      if (naStogu) {
        await promet.mirno();
        await page.reload();
        const osvjezeno = await postane(page, radnja.trajno, v);
        const prazan = await prazanPreglednik(browser, kontekst);
        const druga = await prazan.newPage();
        await druga.goto(page.url());
        const svjeze = await postane(druga, radnja.trajno, v);
        await prazan.close();
        const cilj = `„${popuni(sto, v)}”`;
        if (!osvjezeno) nalaz(`${zadnji.replace("koraka", "nakon koraka")}: ${cilj} nije ostalo nakon osvježavanja, iako je ${radnja.zahtjev} vratio ${poslan.status}`);
        if (osvjezeno && !svjeze) nalaz(`${cilj} vidi se samo u istom pregledniku; poslužitelj ga ne vraća (ostalo je u localStorage ili IndexedDB)`);
        if (!osvjezeno && svjeze) zapisi(info, "napomena", `${cilj} vidi se u praznom pregledniku, ali ne nakon osvježavanja`);
      }
      for (const g of promet.greske) nalaz(`neuhvaćena greška: ${g}`);
      zapisi(info, "izvedeno", `radnja „${radnja.ime}”: ${radnja.zahtjev} ${poslan.status}, ${naStogu ? "provjereno nakon osvježavanja i u praznom pregledniku" : "trajnost nije ispitana (lažni API)"}`);
    } finally { await kontekst.close(); zakljuci(info); }
  });
}

// Klikovi idu uvijek na lažni API: pritisnuti sve na stvarnom poslužitelju značilo bi i brisati i predavati.
for (const s of [{ ime: "početni zaslon", koraci: [] }, ...(opis.stanja ?? [])]) {
  test(`kontrole: ${s.ime}`, async ({ browser }, info) => {
    const otvori = async () => {
      const o = await otvoriLazno(browser);
      await izvedi(o.page, s.koraci, { jedinstveno: "proba" });
      await o.promet.mirno(100);
      return { ...o, popis: await o.page.evaluate(kontrole, [opseg, kontrole.izbor]) };
    };
    const prva = await otvori();
    await prva.kontekst.close();
    const izuzeci = new Map((opis.bezUcinka ?? []).map((x) => [x.kontrola, x.razlog]));
    const broj = { zive: 0, poveznice: 0, onemogucene: 0, izuzete: 0, odabrane: 0 };
    const zaKlik: Kontrola[] = [];
    for (const k of prva.popis) {
      if (k.onemogucena) { broj.onemogucene += 1; zapisi(info, "napomena", `${s.ime}: ${k.kljuc} » onemogućeno, nije ispitano`); }
      else if (k.href !== null && !/^(#?$|javascript:)/.test(k.href)) broj.poveznice += 1;
      else zaKlik.push(k);
    }
    await bazen(zaKlik, 3, async (k) => {
      const gdje = `${s.ime}: ${k.kljuc}`;
      const o = await otvori();
      try {
        if (o.popis[k.i]?.kljuc !== k.kljuc) return zapisi(info, "neprovjereno", `${gdje}: nakon ponovnog otvaranja nije na istom mjestu`);
        const l = (await o.page.evaluateHandle((i: number) => (window as unknown as { __uzorKontrole: HTMLElement[] }).__uzorKontrole[i]!, k.i)).asElement()!;
        const vanjski: string[] = [];
        for (const d of ["popup", "download", "filechooser", "dialog"] as const) o.page.on(d as "popup", (x: unknown) => { vanjski.push(d); if (d === "dialog") void (x as { dismiss(): Promise<void> }).dismiss(); });
        const adresa = o.page.url();
        await o.page.evaluate(pocniUcinak, k.i);
        await l.scrollIntoViewIfNeeded(); await l.hover({ timeout: 2_000 }).catch(() => undefined); await l.focus();
        await o.page.waitForTimeout(200);
        await o.page.evaluate(mjeriUcinak);
        const od = o.promet.svi.length;
        try {
          if (k.vrsta === "polje") {
            const tip = await l.getAttribute("type");
            const proba = { date: "2026-11-20", "datetime-local": "2026-11-20T10:00", time: "10:15", number: "7", email: "proba@primjer.invalid", month: "2026-11", week: "2026-W47", url: "https://primjer.invalid" }[tip ?? ""] ?? "proba";
            await l.fill(proba, { timeout: 2_000 });
            await o.page.waitForTimeout(80);
            if (await l.evaluate((e) => (e as HTMLInputElement).value ?? (e as HTMLElement).innerText.trim()) === proba) vanjski.push("prima unos");
            else if (o.promet.svi.length === od) return zapisi(info, "nalaz", `${gdje}: ne prima upisani tekst`);
          } else if (k.vrsta === "izbor") {
            const druga = await l.evaluate((e) => [...(e as HTMLSelectElement).options].findIndex((x, i) => i !== (e as HTMLSelectElement).selectedIndex && !x.disabled));
            if (druga < 0) return zapisi(info, "napomena", `${gdje}: ima samo jednu vrijednost, nije ispitana`);
            await l.selectOption({ index: druga }, { timeout: 2_000 });
            await o.page.waitForTimeout(80);
            // Vrijednost koja se vrati nakon zahtjeva dolazi iz lažnog odgovora, ne iz kontrole.
            if (await l.evaluate((e) => (e as HTMLSelectElement).selectedIndex) === druga) vanjski.push("prima odabir");
            else if (o.promet.svi.length === od) return zapisi(info, "nalaz", `${gdje}: ne prima odabir`);
          } else await l.click({ timeout: 2_500 });
        } catch { return zapisi(info, "nalaz", `${gdje}: klik ne dolazi do kontrole (prekrivena je ili se pomiče)`); }
        let uc: string[] = [];
        for (let i = 0; i < 8; i += 1) {
          await o.page.waitForTimeout(100);
          uc = [...vanjski, ...(o.page.url() !== adresa ? ["nova adresa"] : []), ...(o.promet.svi.length > od ? ["zahtjev"] : []), ...await o.page.evaluate(ucinak).catch(() => ["nova stranica"])];
          if (uc.length > 0) break;
        }
        for (const g of o.promet.greske) zapisi(info, "nalaz", `${gdje}: neuhvaćena greška: ${g}`);
        if (uc.length > 0) {
          broj.zive += 1;
          if (uc[0] === "samo vlastita kvačica") zapisi(info, "napomena", `${gdje}: mijenja samo svoju kvačicu`);
          if (izuzeci.has(k.kljuc)) zapisi(info, "nalaz", `${gdje}: ima učinak, a u bezUcinka je; makni izuzetak`);
        } else if (izuzeci.has(k.kljuc)) { broj.izuzete += 1; zapisi(info, "napomena", `${gdje}: bez učinka, izuzeto: ${izuzeci.get(k.kljuc)}`); }
        else if (k.odabrana) { broj.odabrane += 1; zapisi(info, "napomena", `${gdje} » već je odabrano, ponovni klik ne mijenja ništa; nije dokazano da radi`); }
        else zapisi(info, "nalaz", `${gdje}: klik nema nikakav učinak`);
      } catch (e) { zapisi(info, "neprovjereno", `${gdje}: ${(e as Error).message.split("\n")[0]}`); } finally { await o.kontekst.close(); }
    });
    if (prva.popis.length === 0) zapisi(info, "neprovjereno", `${s.ime}: u „${opseg}” nema nijedne kontrole`);
    else if (!ispitanoKontrola(broj)) zapisi(info, "neprovjereno", `${s.ime}: nijedna od ${prva.popis.length} kontrola nije ispitana (onemogućenih ${broj.onemogucene}, već odabranih ${broj.odabrane}); dodaj stanje u kojem se mogu kliknuti`);
    else zapisi(info, "izvedeno", `kontrole, ${s.ime} (lažni API): ${prva.popis.length} ukupno, ${broj.zive} s učinkom, ${broj.poveznice} poveznica s adresom, ${broj.onemogucene} onemogućenih, ${broj.izuzete} izuzetih`);
    zakljuci(info);
  });
}
