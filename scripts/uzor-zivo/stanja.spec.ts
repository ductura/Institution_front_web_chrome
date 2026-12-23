// pnpm uzor:stanja: zaslon bez podataka, sa sporim, neuspjelim i dugim odgovorima te neuspjelo spremanje. Uvijek uz lažni API.
import { test, type Page, type TestInfo } from "@playwright/test";

import { setTheme } from "../../packages/app/e2e/a11y/check";
import { bazen, izvedi, lokator, opis, opseg, otvoriLazno, procitajStanje, SESIJA, spremno, zakljuci, zapisi, type Presretni, type Promet, type Radnja } from "./pokretac";
import { bezIda, isti, jeGreska, jePonovi, jeUspjeh, noviRedci, popuni, produlji } from "./pravila.mjs";
import { raspored } from "./strana.mjs";

const SIRINE = [1440, 400];
const KVAROVI: Record<string, Presretni> = {
  "greška 500": (route) => route.fulfill({ status: 500, json: { error: "internal", code: "internal", messageKey: "errors.internal", status: 500 } }),
  "zabrana 403": (route) => route.fulfill({ status: 403, json: { error: "forbidden", code: "forbidden", messageKey: "errors.forbidden", status: 403 } }),
  "prekid mreže": (route) => route.abort("connectionreset"),
};
const v = { jedinstveno: "proba" };
type Stanje = Awaited<ReturnType<typeof procitajStanje>>;

/** Ono što mora vrijediti u svakom stanju: nije prazno, ne učitava bez kraja, nema grešaka, ništa ne viri, u obje teme. */
async function opce(info: TestInfo, gdje: string, page: Page, promet: Promet): Promise<Stanje> {
  const nalaz = (t: string, g = gdje) => zapisi(info, "nalaz", `${g} » ${t}`);
  const s = await procitajStanje(page);
  if (!s.ima || s.tekst.trim().length < 3) nalaz("zaslon je prazan");
  if (s.ucitava.length > 0) nalaz(`učitavanje ne prestaje i kad su svi odgovori stigli: ${s.ucitava.join(", ")}`);
  for (const tema of ["dark", "light"] as const) {
    await setTheme(page, tema);
    for (const r of await page.evaluate(raspored, opseg)) nalaz(r, `${gdje}, ${tema === "dark" ? "tamna" : "svijetla"}`);
  }
  for (const g of new Set(promet.greske)) nalaz(`neuhvaćena greška: ${g}`);
  zapisi(info, "izvedeno", gdje);
  return s;
}
/** Svaki posao ima svoju stranicu; pad jednoga ne skriva ostale. */
const poslovi = (info: TestInfo, popis: readonly (readonly [string, () => Promise<void>])[]) => bazen(popis, 3, async ([gdje, radi]) => {
  try { await radi(); } catch (e) { zapisi(info, "neprovjereno", `${gdje}: ${(e as Error).message.split("\n")[0]}`); }
});

for (const sirina of SIRINE) {
  test(`čitanje, ${sirina} px`, async ({ browser }, info) => {
    const uz = (ime: string) => `${ime}, ${sirina} px`;
    const puno = await otvoriLazno(browser, {}, sirina);
    const redovno = await opce(info, uz("puni podaci"), puno.page, puno.promet);
    await puno.kontekst.close();
    const bez = await otvoriLazno(browser, { scenarij: "prazno" }, sirina);
    const prazno = await opce(info, uz("bez podataka"), bez.page, bez.promet);
    const lose = noviRedci(redovno.tekst, prazno.tekst).find(jeGreska);
    if (lose !== undefined) zapisi(info, "nalaz", `${uz("bez podataka")} » kad podataka nema, zaslon javlja grešku: „${lose}”`);
    await bez.kontekst.close();
    const kvar = ([ime, presretni]: [string, Presretni]) => [uz(ime), async () => {
      const o = await otvoriLazno(browser, { presretni }, sirina);
      const s = await opce(info, uz(`sva čitanja: ${ime}`), o.page, o.promet);
      const poruka = s.upozorenja.length > 0 || noviRedci(`${redovno.tekst}\n${prazno.tekst}`, s.tekst).some(jeGreska);
      if (!poruka) zapisi(info, "nalaz", `${uz(ime)} » nijedno čitanje nije uspjelo, a zaslon to ne kaže`);
      else if (ime !== "zabrana 403" && !s.gumbi.some(jePonovi)) zapisi(info, "nalaz", `${uz(ime)} » uz poruku o grešci nema gumba za ponovni pokušaj`);
      await o.kontekst.close();
    }] as const;
    await poslovi(info, [
      [uz("dugi nazivi"), async () => {
        const o = await otvoriLazno(browser, { scenarij: "dugi-tekst", mijenjaj: (t) => produlji(t) }, sirina);
        const s = await opce(info, uz("dugi nazivi"), o.page, o.promet);
        const odbijeno = noviRedci(redovno.tekst, s.tekst).filter(jeGreska);
        if (odbijeno.length > 0) zapisi(info, "neprovjereno", `${uz("dugi nazivi")}: zaslon je odbio produljeni odgovor („${odbijeno[0]}”)`);
        await o.kontekst.close();
      }],
      [uz("spori odgovori"), async () => {
        let pusti = () => {}, zadrzano = 0;
        const brana = new Promise<void>((r) => { pusti = r; });
        const o = await otvoriLazno(browser, { presretni: async (_r, _p, odgovori) => { zadrzano += 1; await brana; await odgovori(); } }, sirina, false);
        for (const kraj = Date.now() + 15_000; zadrzano === 0 && Date.now() < kraj; ) await o.page.waitForTimeout(50);
        if (zadrzano === 0) throw new Error("zaslon ništa ne čita s poslužitelja");
        let ceka = await procitajStanje(o.page);
        for (const kraj = Date.now() + 5_000; !ceka.porukaUcitavanja && Date.now() < kraj; ceka = await procitajStanje(o.page)) await o.page.waitForTimeout(150);
        if (!ceka.porukaUcitavanja) zapisi(info, "nalaz", `${uz("spori odgovori")} » ${ceka.tekst.trim() === "" ? "dok čeka, zaslon je prazan" : "dok čeka, zaslon ne kaže da učitava"}`);
        pusti();
        await spremno(o.page, o.promet);
        const s = await opce(info, uz("spori odgovori"), o.page, o.promet);
        const [visak, manjak] = [noviRedci(redovno.tekst, s.tekst), noviRedci(s.tekst, redovno.tekst)];
        if (visak.length + manjak.length > 0) zapisi(info, "nalaz", `${uz("spori odgovori")} » nakon sporog odgovora zaslon nije isti kao nakon brzog: ${manjak.length ? `nedostaje „${manjak[0]}”` : `višak „${visak[0]}”`}`);
        await o.kontekst.close();
      }],
      ...Object.entries(KVAROVI).map(kvar),
    ]);
    zakljuci(info);
  });

  test(`spremanje, ${sirina} px`, async ({ browser }, info) => {
    if (!opis.radnje?.length) return zapisi(info, "izvedeno", `spremanje, ${sirina} px: po opisu nema radnji`);
    await poslovi(info, opis.radnje.flatMap((radnja) => [...Object.keys(KVAROVI), "izvan mreže"].map((ime) => {
      const gdje = `„${radnja.ime}”, ${ime}, ${sirina} px`;
      return [gdje, () => neuspjeloSpremanje(radnja, ime, gdje)] as const;
    })));
    zakljuci(info);

    async function neuspjeloSpremanje(radnja: Radnja, ime: string, gdje: string) {
      const nalaz = (t: string) => zapisi(info, "nalaz", `${gdje} » ${t}`);
      let bezMreze = false, pogodeno = false;
      const o = await otvoriLazno(browser, { presretni: (route, putanja, odgovori) => {
        if (bezMreze) return route.abort("internetdisconnected");
        if (ime === "izvan mreže" || !isti(radnja.zahtjev, route.request().method(), putanja)) return undefined;
        pogodeno = true;
        return KVAROVI[ime]!(route, putanja, odgovori);
      } }, sirina);
      await izvedi(o.page, radnja.koraci.slice(0, -1), v);
      await o.promet.mirno(100);
      const prije = await procitajStanje(o.page);
      if (ime === "izvan mreže") { bezMreze = true; await o.kontekst.setOffline(true); }
      await izvedi(o.page, radnja.koraci.slice(-1), v);
      for (const kraj = Date.now() + 4_000; ime !== "izvan mreže" && !pogodeno && Date.now() < kraj; ) await o.page.waitForTimeout(50);
      if (ime !== "izvan mreže" && !pogodeno) throw new Error(`${radnja.zahtjev} nije poslan, pa neuspjeh nije ispitan`);
      await o.page.waitForTimeout(300);
      const smireno = await o.promet.mirno();
      const s = await opce(info, gdje, o.page, o.promet);
      const novi = noviRedci(prije.tekst, s.tekst);
      const uspjeh = novi.find(jeUspjeh);
      if (uspjeh !== undefined) nalaz(`javlja uspjeh iako spremanje nije uspjelo: „${uspjeh}”`);
      if (!novi.some(jeGreska) && !s.upozorenja.some((u) => !prije.upozorenja.includes(u))) nalaz("spremanje nije uspjelo, a zaslon to ne kaže");
      for (const k of radnja.koraci) if (k.upisi !== undefined && !(s.tekst + s.vrijednosti.join("\n")).includes(popuni(k.tekst!, v))) nalaz(`upisani tekst je izgubljen (${k.upisi})`);
      if (ime !== "zabrana 403") {
        const opet = await Promise.all(radnja.koraci.map((k) => k.klikni ?? k.ukljuci ?? k.iskljuci ?? k.odaberi).filter((k) => k !== undefined).map(async (k) => { const l = lokator(o.page, k, v).first(); return await l.count() > 0 && await l.isEnabled(); }));
        if (!opet.includes(true) && !s.gumbi.some(jePonovi)) nalaz("nakon neuspjeha nema načina za ponovni pokušaj");
      }
      if (!smireno) zapisi(info, "napomena", `${gdje}: zahtjevi se ne smiruju (stalno ponavljanje?)`);
      await o.kontekst.close();
    }
  });
}

// Kad padne samo jedno čitanje, ostatak zaslona lako prikrije grešku kao „nema podataka”.
test("svako čitanje zasebno", async ({ browser }, info) => {
  // Čitanja ljuske (obavijesti, slika profila ...) rade se na svakoj stranici uloge; ovdje se ispituju samo čitanja zaslona.
  const [puno, bez, druga] = await Promise.all([otvoriLazno(browser), otvoriLazno(browser, { scenarij: "prazno" }), otvoriLazno(browser, { putanja: opis.putanja === "/profil" ? "/kako-radi" : "/profil" })]);
  const redovno = await procitajStanje(puno.page);
  const prazno = noviRedci(redovno.tekst, (await procitajStanje(bez.page)).tekst);
  await Promise.all([puno.kontekst.close(), bez.kontekst.close(), druga.kontekst.close()]);
  const citanjaOd = (p: Promet) => [...new Set(p.svi.filter((z) => z.metoda === "GET" && !SESIJA.test(z.putanja)).map((z) => bezIda(z.putanja)))];
  const ljuska = new Set(citanjaOd(druga.promet));
  const citanja = citanjaOd(puno.promet).filter((p) => !ljuska.has(p));
  const zajednicka = citanjaOd(puno.promet).filter((p) => ljuska.has(p));
  if (zajednicka.length > 0) zapisi(info, "napomena", `čitanja ljuske nisu ispitana zasebno: ${zajednicka.map((p) => p.replace("/api/v1/", "")).join(", ")}`);
  if (citanja.length === 0) zapisi(info, "neprovjereno", "zaslon ne čita ništa svoje s poslužitelja");
  await poslovi(info, citanja.map((putanja) => [putanja, async () => {
    const tiho = opis.tihaCitanja?.find((x) => isti(x.zahtjev, "GET", putanja));
    const o = await otvoriLazno(browser, { presretni: (route, p, odgovori) => (bezIda(p) === putanja && route.request().method() === "GET" ? KVAROVI["greška 500"]!(route, p, odgovori) : undefined) });
    const s = await opce(info, `ne uspije samo GET ${putanja}`, o.page, o.promet);
    const novi = noviRedci(redovno.tekst, s.tekst);
    // Rečenica koju zaslon piše i kad podataka nema nije poruka o grešci.
    const kaze = novi.some((r: string) => jeGreska(r) && !prazno.includes(r)) || s.upozorenja.some((u) => !redovno.upozorenja.includes(u));
    if (tiho !== undefined) zapisi(info, kaze ? "nalaz" : "napomena", kaze ? `GET ${putanja}: greška se vidi, a u tihaCitanja je; makni izuzetak` : `GET ${putanja}: neuspjeh se ne vidi, izuzeto: ${tiho.razlog}`);
    else if (!kaze) {
      const nestalo = noviRedci(s.tekst, redovno.tekst);
      if (novi.length + nestalo.length === 0) zapisi(info, "napomena", `GET ${putanja} » neuspjeh ovog čitanja ne mijenja ništa vidljivo`);
      else zapisi(info, "nalaz", `GET ${putanja} ne uspije, a zaslon to ne kaže (${[nestalo.length ? `nestaje „${nestalo[0]}”` : "", novi.length ? `umjesto toga piše „${novi[0]}”` : ""].filter(Boolean).join(", ")})`);
    }
    await o.kontekst.close();
  }] as const));
  zakljuci(info);
});
