// Izmisljeni tekstovi (nikad stvarni studentski radovi).
import { describe, expect, it } from "vitest";
import { profilProvjereCitata, provjeriCitate } from "./provjera-citata.ts";

// Odlomci su numerirani redom od 1, kao u parseru.
const lit = (...zapisi: string[]) => ["Literatura", ...zapisi].map((text) => ({ index: 0, text }));
const redom = (o: Array<{ index: number; text: string }>) => o.map((p, i) => ({ ...p, index: i + 1 }));

describe("provjeriCitate (FPZG)", () => {
  it("ispravan rad nema nalaza", () => {
    const o = [{ index: 1, text: "Kako navodi Horvat (2021), ritam pisanja je promjenjiv." }, ...lit("Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.")];
    const r = provjeriCitate(redom(o))!;
    expect(r.nalazi).toEqual([]);
    expect(r.imaLiteraturu).toBe(true);
  });

  it("javlja navod bez zapisa, zapis bez navoda i doslovni citat bez stranice", () => {
    const o = [
      { index: 1, text: "Tvrdnja je potvrdena (Novak, 2019)." },
      { index: 2, text: "„Ritam pisanja je promjenjiv i ovisi o temi“ (Horvat, 2021)." },
      ...lit("Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.", "Kovac, M. (2018). Nikad navedeni rad. Split: Izmisljena naklada."),
    ];
    const r = provjeriCitate(redom(o))!;
    expect(r.brojevi).toEqual({ navodBezZapisa: 1, zapisBezNavoda: 1, doslovniCitatBezStranice: 1 });
    expect(r.nalazi.map((n) => [n.vrsta, n.odlomak])).toEqual([
      ["navod-bez-zapisa", 1],
      ["doslovni-citat-bez-stranice", 2],
      ["zapis-bez-navoda", 5],
    ]);
  });

  it("doslovni citat sa stranicom prolazi, a rezultat nema postotka", () => {
    const o = [{ index: 1, text: "„Ritam pisanja je promjenjiv i ovisi o temi“ (Horvat, 2021, str. 14)." }, ...lit("Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.")];
    const r = provjeriCitate(redom(o))!;
    expect(r.brojevi.doslovniCitatBezStranice).toBe(0);
    expect(JSON.stringify(r)).not.toMatch(/%|postotak|percent/i);
  });

  it("bez literature ne tvrdi da navod nema zapis", () => {
    const r = provjeriCitate([{ index: 1, text: "Tvrdnja je potvrdena (Novak, 2019)." }])!;
    expect(r.imaLiteraturu).toBe(false);
    expect(r.brojevi.navodBezZapisa).toBe(0);
  });

  it("idempotentno i deterministicno; nepoznat profil se ne nagada", () => {
    const o = [{ index: 1, text: "Tvrdnja (Novak, 2019)." }, ...lit("Horvat, I. (2021). Rad. Zagreb: Izmisljena naklada.")];
    expect(provjeriCitate(redom(o))).toEqual(provjeriCitate(redom(o)));
    expect(provjeriCitate(redom(o), "nepostojeci")).toBeNull();
    expect(profilProvjereCitata("fpzg")?.requirePageForDirectQuotes).toBe(true);
  });

  it("zapis iste godine drugog autora ne skriva nedostajuci zapis", () => {
    const o = [{ index: 1, text: "Tvrdnja (Novak, 2021)." }, ...lit("Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.")];
    const r = provjeriCitate(redom(o))!;
    expect(r.brojevi.navodBezZapisa).toBe(1);
  });

  it("FPZG lokator s dvotockom je stranica", () => {
    const o = [{ index: 1, text: "„Ritam pisanja je promjenjiv i ovisi o temi“ (Horvat, 2021: 14)." }, ...lit("Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.")];
    expect(provjeriCitate(redom(o))!.brojevi.doslovniCitatBezStranice).toBe(0);
  });

  it("zapis s oznakom a/b koji je ispravno citiran nije zapis bez navoda", () => {
    const o = [{ index: 1, text: "Tvrdnja (Horvat, 2021a)." }, ...lit("Horvat, I. (2021a). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.")];
    const r = provjeriCitate(redom(o))!;
    expect(r.brojevi.zapisBezNavoda).toBe(0);
    expect(r.nalazi).toEqual([]);
  });

  it("visesmisleni kandidati (2021a i 2021b) se konzervativno ne prijavljuju kao necitirani", () => {
    const o = [{ index: 1, text: "Tvrdnja (Horvat, 2021a)." }, ...lit("Horvat, I. (2021a). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.", "Horvat, I. (2021b). Drugi izmisljeni rad. Zagreb: Izmisljena naklada.")];
    const r = provjeriCitate(redom(o))!;
    expect(r.brojevi.zapisBezNavoda).toBe(0);
  });

  it("narativni navod s lokatorom (str. i dvotocka) je citiran i nije zapis bez navoda", () => {
    for (const lokator of ["2021, str. 14", "2021: 14"]) {
      const o = [{ index: 1, text: `Kako navodi Horvat (${lokator}), ritam je promjenjiv.` }, ...lit("Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.")];
      expect(provjeriCitate(redom(o))!.nalazi).toEqual([]);
    }
  });

  it("narativni navod s lokatorom bez zapisa javlja navod-bez-zapisa", () => {
    const o = [{ index: 1, text: "Kako navodi Novak (2019, str. 3), ritam je promjenjiv." }, ...lit("Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.")];
    const r = provjeriCitate(redom(o))!;
    expect(r.nalazi.map((n) => n.vrsta).sort()).toEqual(["navod-bez-zapisa", "zapis-bez-navoda"]);
  });

  it("zadrzava dobivene indekse odlomaka (10, 20, 30)", () => {
    const ok = [
      { index: 10, text: "Kako navodi Horvat (2021), ritam je promjenjiv." },
      { index: 20, text: "Literatura" },
      { index: 30, text: "Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada." },
    ];
    expect(provjeriCitate(ok)!.nalazi).toEqual([]);
    const lose = [
      { index: 10, text: "Tvrdnja (Novak, 2019)." },
      { index: 20, text: "Literatura" },
      { index: 30, text: "Kovac, M. (2018). Nikad navedeni rad. Split: Izmisljena naklada." },
    ];
    expect(provjeriCitate(lose)!.nalazi.map((n) => [n.vrsta, n.odlomak])).toEqual([["navod-bez-zapisa", 10], ["zapis-bez-navoda", 30]]);
  });

  it("doslovni citat uz narativni navod s lokatorom ne trazi stranicu", () => {
    const o = [{ index: 1, text: "Horvat (2021, str. 14) tvrdi: „Ritam pisanja je promjenjiv i ovisi o temi“." }, ...lit("Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.")];
    expect(provjeriCitate(redom(o))!.brojevi.doslovniCitatBezStranice).toBe(0);
  });

  const LIT = "Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.";
  it("lokator drugog navoda ne sakriva doslovni citat bez stranice (isto pojavljivanje teksta)", () => {
    const o = [{ index: 1, text: "„Ritam pisanja je promjenjiv i ovisi o temi“ Horvat (2021). Drugdje Horvat (2021, str. 14) potvrđuje tvrdnju." }, ...lit(LIT)];
    const r = provjeriCitate(redom(o))!;
    expect(r.brojevi.doslovniCitatBezStranice).toBe(1);
  });

  it("narativni lokator s dva autora prepoznaje stranicu", () => {
    const o = [{ index: 1, text: "„Ritam pisanja je promjenjiv i ovisi o temi“ Horvat i Novak (2021, str. 14)." }, ...lit("Horvat, I. i Novak, M. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.")];
    expect(provjeriCitate(redom(o))!.brojevi.doslovniCitatBezStranice).toBe(0);
  });

  const H20 = "Horvat, I. (2020). Prvi izmisljeni rad. Zagreb: Izmisljena naklada.";
  const vrste = (tekst: string, ...zapisi: string[]) => provjeriCitate(redom([{ index: 1, text: tekst }, ...lit(...zapisi)]))!.nalazi.map((n) => n.vrsta);

  it("sklonjeno prezime u narativnom navodu se uskladuje s literaturom", () => {
    expect(vrste("Prema Horvatu (2021), ritam je promjenjiv.", LIT)).toEqual([]);
    expect(vrste("S Horvatom (2021) se slaze i drugi autor.", LIT)).toEqual([]);
  });
  it("sklonjeno prezime bez zapisa u literaturi i dalje je navod bez zapisa", () => {
    expect(vrste("Prema Novaku (2021), ritam je promjenjiv.", LIT).sort()).toEqual(["navod-bez-zapisa", "zapis-bez-navoda"]);
  });
  it("doslovni citat iza narativnog navoda trazi stranicu, a s lokatorom prolazi", () => {
    expect(vrste("Horvat (2021) tvrdi: „Ritam pisanja je promjenjiv i ovisi o temi“.", LIT)).toEqual(["doslovni-citat-bez-stranice"]);
    expect(vrste("Horvat (2021) tvrdi: „Ritam pisanja je promjenjiv i ovisi o temi“ (str. 14).", LIT)).toEqual([]);
    expect(vrste("Horvat (2021) tvrdi da je „ritam“ promjenjiv.", LIT)).toEqual([]);
  });
  it("doslovni citat uklopljen u recenicu (bez dvotocke) trazi stranicu", () => {
    expect(vrste("Horvat (2021) piše „Ritam pisanja je promjenjiv i ovisi o temi“.", LIT)).toEqual(["doslovni-citat-bez-stranice"]);
    expect(vrste("Horvat (2021) piše „Ritam pisanja je promjenjiv i ovisi o temi“ (str. 14).", LIT)).toEqual([]);
  });
  it("grupirane godine s lokatorom ne stvaraju lazne nalaze", () => {
    expect(vrste("Tvrdnja (Horvat, 2020, 2021, str. 14).", H20, LIT)).toEqual([]);
    expect(vrste("Tvrdnja (Horvat, 2020, 2021: 14).", H20, LIT)).toEqual([]);
    expect(vrste("Horvat (2020, 2021, str. 14) navodi isto.", H20, LIT)).toEqual([]);
    expect(vrste("Tvrdnja (Horvat, 2020, 2021, str. 14).", LIT)).toEqual(["navod-bez-zapisa"]);
  });
  it("godine odvojene tockom-zarezom cuvaju lokator", () => {
    expect(vrste("Tvrdnja (Horvat, 2020; 2021, str. 14).", H20, LIT)).toEqual([]);
    expect(vrste("Tvrdnja (Horvat, 2020; 2021: 14).", H20, LIT)).toEqual([]);
    expect(vrste("Tvrdnja (Horvat, 2020; 2021, str. 14).", H20)).toEqual(["navod-bez-zapisa"]);
  });
  it("grupirane godine uz istog autora ostaju sve ocuvane", () => {
    expect(vrste("Tvrdnja (Horvat, 2020, 2021).", H20, LIT)).toEqual([]);
    expect(vrste("Tvrdnja (Horvat, 2020; 2021).", H20, LIT)).toEqual([]);
    expect(vrste("Horvat (2020, 2021) navodi isto.", H20, LIT)).toEqual([]);
    expect(vrste("Tvrdnja (Horvat, 2020, 2021).", LIT)).toEqual(["navod-bez-zapisa"]);
  });
  it("sklonjeno prezime s lokatorom uz godinu uskladuje se s literaturom", () => {
    expect(vrste("Prema Horvatu (2021, str. 14), ritam je promjenjiv.", LIT)).toEqual([]);
    expect(vrste("Prema Horvatu (2021: 14), ritam je promjenjiv.", LIT)).toEqual([]);
    expect(vrste("Prema Novaku (2021, str. 14), ritam je promjenjiv.", LIT).sort()).toEqual(["navod-bez-zapisa", "zapis-bez-navoda"]);
  });
  it("grupirane godine uz vise autora cuvaju sve autore", () => {
    const HN = "Horvat, I., i Novak, P. (2020). Zajednicki izmisljeni rad. Zagreb: Izmisljena naklada.";
    const HN21 = "Horvat, I., i Novak, P. (2021). Drugi zajednicki rad. Zagreb: Izmisljena naklada.";
    expect(vrste("Horvat i Novak (2020, 2021) navode isto.", HN, HN21)).toEqual([]);
  });

  it("puni zavrsni navod istog izvora s lokatorom ne daje nalaz, a bez lokatora ili drugi izvor daje", () => {
    const zapis = "Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.";
    const brojiNalaze = (tekst: string) =>
      provjeriCitate(redom([{ index: 1, text: tekst }, ...lit(zapis)]))!.brojevi.doslovniCitatBezStranice;
    const citat = "Horvat (2021) pi\u0161e \u201eRitam pisanja je promjenjiv i ovisi o temi\u201c";
    expect(brojiNalaze(`${citat} (Horvat, 2021, str. 14).`)).toBe(0);
    expect(brojiNalaze(`${citat} (Horvat, 2021: 14).`)).toBe(0);
    expect(brojiNalaze(`${citat} (Horvat, 2021).`)).toBe(1);
    expect(brojiNalaze(`${citat} (Novak, 2019, str. 14).`)).toBe(1);
  });

  it("zavrsni navod drugog autora iste godine ne daje stranicu narativnom citatu", () => {
    const H = "Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.";
    const N = "Novak, M. (2021). Drugi rad o ritmu. Split: Izmisljena naklada.";
    const drugi = redom([{ index: 1, text: "Horvat (2021) piše „Ritam pisanja je promjenjiv i ovisi o temi“ (Novak, 2021, str. 14)." }, ...lit(H, N)]);
    expect(provjeriCitate(drugi)!.nalazi.map((n) => n.vrsta)).toEqual(["doslovni-citat-bez-stranice"]);
    const isti = redom([{ index: 1, text: "Horvat (2021) piše „Ritam pisanja je promjenjiv i ovisi o temi“ (Horvat, 2021, str. 14)." }, ...lit(H)]);
    expect(provjeriCitate(isti)!.nalazi).toEqual([]);
  });

  it("zavrsni navod usporedjuje cijela prezimena: Horvatic nije Horvat", () => {
    const H = "Horvat, I. (2021). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.";
    const citat = "Horvat (2021) pi\u0161e \u201eRitam pisanja je promjenjiv i ovisi o temi\u201c";
    const brojiNalaze = (tekst: string) => provjeriCitate(redom([{ index: 1, text: tekst }, ...lit(H)]))!.brojevi.doslovniCitatBezStranice;
    expect(brojiNalaze(`${citat} (Horvati\u0107, 2021, str. 14).`)).toBe(1);
    expect(brojiNalaze(`${citat} (Horvat, 2021, str. 14).`)).toBe(0);
  });

  it("grupa godina bez zareza iza autora ostaje uz autora i iza tocke-zareza", () => {
    const H = (g: string) => `Horvat, I. (${g}). Ritam pisanja u radovima. Zagreb: Izmisljena naklada.`;
    const oba = redom([{ index: 1, text: "Tvrdnja (Horvat 2020; 2021)." }, ...lit(H("2020"), H("2021"))]);
    expect(provjeriCitate(oba)!.nalazi).toEqual([]);
    const jedan = redom([{ index: 1, text: "Tvrdnja (Horvat 2020; 2021)." }, ...lit(H("2020"))]);
    expect(provjeriCitate(jedan)!.nalazi.map((n) => n.vrsta)).toEqual(["navod-bez-zapisa"]);
  });
});
