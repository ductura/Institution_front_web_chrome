// Paket je Lekta s pribijenog commita: svaka datoteka u src, tests i data ima isti SHA-256 kao na pinu
// (LEKTA-PIN.json, "izvor", zapisuje ga scripts/lekta-sinkron.mjs), osim datoteka koje PRILAGODBE.patch
// mijenja ili dodaje ("prilagodbe"). Rucna izmjena Lektine datoteke mimo zakrpe ovdje pada.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const PKG = join(import.meta.dirname, "..");
const pin = JSON.parse(readFileSync(join(PKG, "LEKTA-PIN.json"), "utf8")) as {
  sha: string;
  files: number;
  prilagodbe: string[];
  izvor: Record<string, string>;
};

function datoteke(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? datoteke(join(dir, e.name)) : [relative(PKG, join(dir, e.name)).split(sep).join("/")]);
}
const PAKET = ["src", "tests", "data"].flatMap((top) => datoteke(join(PKG, top))).sort();
const sha256 = (p: string) => createHash("sha256").update(readFileSync(join(PKG, p))).digest("hex");

describe("paket je doslovni Lektin pin uz popisane prilagodbe", () => {
  it("pin je puni commit, a broj datoteka odgovara paketu", () => {
    expect(pin.sha).toMatch(/^[0-9a-f]{40}$/);
    expect(PAKET).toHaveLength(pin.files);
  });

  it("svaka neprilagodena datoteka ima SHA-256 Lektine datoteke s pina", () => {
    const prilagodbe = new Set(pin.prilagodbe);
    const razlike = PAKET.filter((p) => !prilagodbe.has(p) && pin.izvor[p] !== sha256(p));
    expect(razlike).toEqual([]);
  });

  it("prilagodbe su tocno datoteke iz PRILAGODBE.patch, a izmijenjene se stvarno razlikuju od Lekte", () => {
    const zakrpa = readFileSync(join(PKG, "PRILAGODBE.patch"), "utf8");
    const uZakrpi = [...new Set([...zakrpa.matchAll(/^diff --git a\/[ab]\/(\S+) b\/b\/\S+$/gm)].map((m) => m[1]))];
    // Zamjene u cijelosti (ductura/zamjene/<putanja>) nisu u zakrpi, a paket ih ima bajt za bajt.
    const ZAMJENE = join(PKG, "ductura", "zamjene");
    const zamjene = datoteke(ZAMJENE).map((p) => relative("ductura/zamjene", p).split(sep).join("/"));
    for (const p of zamjene) expect(readFileSync(join(PKG, p)).equals(readFileSync(join(ZAMJENE, p))), p).toBe(true);
    expect(pin.prilagodbe).toEqual([...new Set([...uZakrpi, ...zamjene])].sort());
    for (const p of pin.prilagodbe) {
      expect(PAKET, p).toContain(p);
      if (pin.izvor[p]) expect(sha256(p), p).not.toBe(pin.izvor[p]);
    }
    // Od Lekte v2.2.18 mreza, analitika, pravopis i tipovi rada idu kroz Lektine ulaze (setNetworkTransport,
    // setHrCheckerFactory, report/work-types.ts; ductura/adapteri.ts), a Codex nalazi su ispravljeni uzvodno.
    // Ostaju: zamjene bez URL-a backenda (config/deployment.ts, njegov test), bez zadanog mreznog poziva
    // (config/network.ts: nepostavljen prijenos je zatvoren) i bez Lektinog rjecnika i WASM-a
    // (spellcheck-default-loader.ts), bez Katedre (katedra-capture.ts, analyze-docx-client.ts) i FileReader umjesto
    // data: URL-a (analyze-docx.ts). Zadnji Codex ispravak (jedno pojavljivanje se broji jednom) Lekta ima od v2.2.28.
    // link-doi-fixer.test.ts: citanje teksta iz w:t umjesto brisanja oznaka; nestaje kad ga Lekta ispravi uzvodno.
    // legal-footnote-repair-fixer.test.ts isto tako. author-year.ts: izraz za broj glasila bez kvadratnog trajanja (CodeQL).
    // Two property-test files use the asynchronous fast-check 5 API in this workspace.
    expect(pin.prilagodbe).toEqual([
      "src/analysis/analyze-docx-client.ts",
      "src/analysis/analyze-docx.ts",
      "src/audits/spellcheck-default-loader.ts",
      "src/citations/author-year.ts",
      "src/config/deployment.ts",
      "src/config/network.ts",
      "src/integration/katedra-capture.ts",
      "src/repair/legal-footnote-repair-fixer.test.ts",
      "src/repair/link-doi-fixer.test.ts",
      "src/repair/repair.property.test.ts",
      "tests/helpers/repair-arbitraries.ts",
      "tests/tool-analytics.test.ts",
    ]);
  });

  it("nigdje u paketu (ni u zakrpi ni u zamjenama) nema URL-a ni ključa Lektina backenda", () => {
    const ZAMJENE = join(PKG, "ductura", "zamjene");
    const sve = [...PAKET, "PRILAGODBE.patch", "README.md", ...datoteke(ZAMJENE)];
    const pogodak = sve.filter((p) => /zrrjttizjyfcxmcpgzml|eyJhbGciOi/.test(readFileSync(join(PKG, p), "utf8")));
    expect(pogodak).toEqual([]);
  });

  it("nema datoteke koja nije ni s pina ni iz zakrpe, i nema Lektine datoteke koja fali", () => {
    const poznate = new Set([...Object.keys(pin.izvor), ...pin.prilagodbe]);
    expect(PAKET.filter((p) => !poznate.has(p))).toEqual([]);
    expect(Object.keys(pin.izvor).filter((p) => !PAKET.includes(p))).toEqual([]);
  });
});
