// WEB-LEKTA-HRDICT: hrvatski rjecnik hr-dict uz Lektine provjere pravopisa. Prava JS provjera (dict/spell,
// LEKTA-PRAVOPIS-PREBACI umjesto hunspell-asm) i pravi rjecnik iz dict/, bez lazne zamjene; rjecnik je
// nepromijenjen, dopune su zasebna datoteka.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ukloniDucturaAdaptere } from "./adapteri.ts";
import { HR_DICT_DATOTEKE, procitajDopune, stvoriHrCheckerFactory, stvoriProvjeru } from "../dict/pogon.ts";

const DICT = join(import.meta.dirname, "..", "dict");
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const citaj = async (datoteka: string) => new Uint8Array(readFileSync(join(DICT, datoteka)));

afterEach(() => {
  ukloniDucturaAdaptere();
  vi.resetModules();
});

describe("rjecnik hr-dict je nepromijenjen i s licencom", () => {
  it("hr_HR.aff i hr_HR.dic imaju SHA-256 izvornog OpenOffice rjecnika (53711 rijeci)", () => {
    expect(sha(readFileSync(join(DICT, "hr_HR.aff")))).toBe("230a7f0ca65159ecf8f3eea4afd79f7436415e83129b1d6b2424892074d8194d");
    expect(sha(readFileSync(join(DICT, "hr_HR.dic")))).toBe("fb436f3a758cd4faf9ef4cd5c2e6e2a1e3abe535ee183095a2f59fd18dad0731");
    expect(readFileSync(join(DICT, "hr_HR.dic"), "utf8").split("\n")[0]).toBe("53711");
  });

  it("uz rjecnik su tekst licence i atribucija, a isti rjecnik je naveden u THIRD-PARTY-NOTICES", () => {
    const licenca = readFileSync(join(DICT, "DICTIONARY-LICENSE.txt"), "utf8");
    expect(licenca).toMatch(/Denis Lackovic/);
    expect(licenca).toMatch(/LGPL\/SISSL/);
    expect(licenca).toMatch(/GNU LESSER GENERAL PUBLIC LICENSE\s+Version 2\.1/);
    const napomene = readFileSync(join(import.meta.dirname, "..", "..", "..", "THIRD-PARTY-NOTICES.md"), "utf8");
    expect(napomene).toMatch(/hr-dict/);
    expect(napomene).toMatch(/packages\/lekta\/dict\/DICTIONARY-LICENSE\.txt/);
  });

  it("dopune se citaju kao jedan unos po retku, bez komentara i dvostrukih", () => {
    expect(procitajDopune("# k\n\nDuctura\r\n  Lekta \nDuctura\nkurikul/238\n")).toEqual(["Ductura", "Lekta", "kurikul/238"]);
    // Pogon cita samo dvije nepromijenjene datoteke rjecnika; dopune su zaseban modul (hr-dopune.ts).
    expect(Object.values(HR_DICT_DATOTEKE)).toEqual(["./hr_HR.aff", "./hr_HR.dic"]);
  });
});

describe("Lektina pravopisna provjera na pravoj JS provjeri i hr-dict", () => {
  const ODLOMCI = [
    { index: 0, text: "Znanost i istraživanje čine osnovu svakog rada." },
    { index: 1, text: "Ovdje je jedna pogreška: rjecnk i znnost." },
  ];
  const poziv = async () => ({ status: 404, tijelo: null });

  it("bez pogona provjera javlja da nije dostupna (tekst nikamo ne ide)", async () => {
    const runner = await import("../src/audits/spellcheck-runner.ts");
    await expect(runner.runHrSpellcheck(ODLOMCI)).rejects.toThrow("Pravopisna provjera nije dostupna.");
  });

  it("ispravne (i flektirane) rijeci prolaze, pogresne se prijavljuju s prijedlozima", async () => {
    const { postaviDucturaAdaptere } = await import("./adapteri.ts");
    postaviDucturaAdaptere({ poziv, pravopis: stvoriHrCheckerFactory({ citaj: (d) => citaj(d.replace("./", "")) }) });
    const { runHrSpellcheck } = await import("../src/audits/spellcheck-runner.ts");
    const rez = await runHrSpellcheck(ODLOMCI);
    const rijeci = rez.findings.map((f: { word?: string }) => f.word);
    expect(rijeci).toEqual(expect.arrayContaining(["rjecnk", "znnost"]));
    expect(rijeci).not.toContain("znanost");
    expect(rijeci).not.toContain("istraživanje");
    expect(rez.findings.length).toBe(2);
  });

  it("dopuna iz zasebnog teksta prihvaca rijec koju rjecnik ne zna, a rjecnik ostaje isti", async () => {
    const tvornica = stvoriHrCheckerFactory({ citaj: (d) => citaj(d.replace("./", "")), dopune: "# test\nDucturaxyz\n" });
    const h = await tvornica();
    expect(h.correct("Ducturaxyz")).toBe(true);
    expect(h.correct("Ducturaxzy")).toBe(false);
    expect(sha(readFileSync(join(DICT, "hr_HR.dic")))).toBe("fb436f3a758cd4faf9ef4cd5c2e6e2a1e3abe535ee183095a2f59fd18dad0731");
  });

  it("bez zadanih dopuna tvornica ugradjuje nase dopune i cita samo aff i dic", async () => {
    const procitano: string[] = [];
    const h = await stvoriHrCheckerFactory({ citaj: (d) => (procitano.push(d), citaj(d.replace("./", ""))) })();
    expect(procitano.sort()).toEqual(["./hr_HR.aff", "./hr_HR.dic"]);
    expect(h.correct("validacijom")).toBe(true);
    expect(h.correct("validacijomm")).toBe(false);
  });

  it("kad se rjecnik ne moze procitati, provjera javlja gresku i ponovni pokusaj radi", async () => {
    let pokusaj = 0;
    const tvornica = stvoriHrCheckerFactory({
      citaj: (d) => (pokusaj++ < 2 ? Promise.reject(new Error("nema datoteke")) : citaj(d.replace("./", ""))),
    });
    const { postaviDucturaAdaptere } = await import("./adapteri.ts");
    postaviDucturaAdaptere({ poziv, pravopis: tvornica });
    const { runHrSpellcheck } = await import("../src/audits/spellcheck-runner.ts");
    await expect(runHrSpellcheck(ODLOMCI)).rejects.toThrow("nema datoteke");
    expect((await runHrSpellcheck(ODLOMCI)).findings.length).toBe(2);
  });
});

describe("stvoriProvjeru: provjera se stvara samo nad ucitanim datotekama rjecnika", () => {
  it("bez ucitane datoteke rjecnika javlja gresku i ne stvara provjeru", async () => {
    const aff = await citaj("hr_HR.aff");
    const dic = await citaj("hr_HR.dic");
    expect(() => stvoriProvjeru(undefined, undefined)).toThrow("Datoteka rjecnika nije ucitana.");
    expect(() => stvoriProvjeru(aff, undefined)).toThrow("Datoteka rjecnika nije ucitana.");
    expect(() => stvoriProvjeru(undefined, dic)).toThrow("Datoteka rjecnika nije ucitana.");
    // Prazni bajtovi isto nisu ucitan rjecnik.
    expect(() => stvoriProvjeru(new Uint8Array(), dic)).toThrow("Datoteka rjecnika nije ucitana.");
    expect(() => stvoriProvjeru(aff, new Uint8Array())).toThrow("Datoteka rjecnika nije ucitana.");
  });

  it("s obje ucitane datoteke daje provjeru, s dopunama", async () => {
    const provjera = stvoriProvjeru(await citaj("hr_HR.aff"), await citaj("hr_HR.dic"), ["Ducturaxyz"]);
    expect(provjera.spell("kuća")).toBe(true);
    expect(provjera.spell("Ducturaxyz")).toBe(true);
    expect(provjera.spell("kućaaa")).toBe(false);
  });
});
