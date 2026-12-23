// Playwrightov izvjestitelj: skuplja zapise testova i ispisuje jednu presudu (pravila.mjs).
import { readFileSync } from "node:fs";

import { presuda, sazmi } from "./pravila.mjs";

export default class Ispis {
  constructor() { Object.assign(this, { nalaz: [], neprovjereno: [], napomena: [], izvedeno: [], testova: 0, pocetak: Date.now() }); }
  printsToStdio() { return true; }
  onBegin(_, suite) { this.testova = suite.allTests().length; }
  onStdOut(dio) { process.stdout.write(dio); }
  onError(e) { this.neprovjereno.push(`pokretanje: ${e.message?.split("\n")[0]}`); }
  onTestEnd(test, rezultat) {
    const zapisi = (vrsta) => rezultat.annotations.filter((a) => a.type === vrsta).map((a) => a.description);
    for (const vrsta of ["nalaz", "neprovjereno", "napomena", "izvedeno"]) this[vrsta].push(...zapisi(vrsta));
    const objasnjeno = zapisi("nalaz").length + zapisi("neprovjereno").length > 0;
    if (rezultat.status !== "passed" && (!objasnjeno || rezultat.status !== "failed")) this.neprovjereno.push(`${test.title}: ${rezultat.status}, ${rezultat.error?.message?.split("\n")[0] ?? "bez poruke"}`);
    if (rezultat.status === "passed" && zapisi("izvedeno").length === 0) this.neprovjereno.push(`${test.title}: ništa nije izvedeno`);
  }
  onEnd() {
    const opis = JSON.parse(readFileSync(process.env.UZOR_OPIS, "utf8"));
    const stog = process.env.UZOR_POSLUZITELJ === "stog", provjera = process.env.UZOR_PROVJERA;
    const p = presuda({ provjera, posluzitelj: stog ? "stog" : "lazni", izvedeno: this.izvedeno.length, ocekivano: Math.max(1, this.testova), nalazi: this.nalaz, neprovjereno: this.neprovjereno, napomena: this.napomena.length, radnji: opis.radnje?.length ?? 0 });
    const popis = (naslov, x) => { if (x.length > 0) console.log(`\n${naslov}\n${sazmi(x).map((r) => `  - ${r}`).join("\n")}`); };
    console.log(`\nuzor:${provjera} · ${opis.ime} (${opis.putanja})`);
    console.log(`Poslužitelj: ${provjera === "stanja" ? "lažni API (vektori ugovora)" : stog ? "stvarni stog za radnje, lažni API za klikove po kontrolama" : "lažni API (vektori ugovora), ništa se ne sprema"}`);
    popis("Izvedeno", this.izvedeno); popis("Napomene", this.napomena); popis("Neprovjereno", this.neprovjereno); popis("Nalazi", this.nalaz);
    console.log(`\n${p.tekst} · ${Math.round((Date.now() - this.pocetak) / 1000)} s`);
    return { status: p.ok ? "passed" : "failed" };
  }
}
