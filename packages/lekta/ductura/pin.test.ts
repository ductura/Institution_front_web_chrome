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
    // Prilagodbe su adapteri (mreza, analitika, pravopis), zamjene bez Katedre, cjenika i URL-a backenda, dvije uklonjene upotrebe (globalni zapis, data: URL) i ispravci Codex nalaza (bibliography-enrichment, revision-snapshot, workflow-controller, source-cross-check-client, submission-metadata-fixer, link-doi-fixer, consistency-structure, verify-existence, cross-file-submission-consistency, import-references; testovi u ductura/codex-nalazi.test.ts).
    expect(pin.prilagodbe).toEqual([
      "src/analysis/analyze-docx-client.ts",
      "src/analysis/analyze-docx.ts",
      "src/analysis/consistency-structure.ts",
      "src/analysis/cross-file-submission-consistency.ts",
      "src/analysis/source-cross-check-client.ts",
      "src/audits/spellcheck-runner.ts",
      "src/citations/bibliography-enrichment.ts",
      "src/citations/import-references.ts",
      "src/citations/verify-existence.ts",
      "src/config/deployment.ts",
      "src/history/revision-snapshot.ts",
      "src/integration/ductura-adapteri.ts",
      "src/integration/katedra-capture.ts",
      "src/repair/link-doi-fixer.ts",
      "src/repair/submission-metadata-fixer.ts",
      "src/repair/workflow-controller.ts",
      "src/report/pricing.ts",
      "src/tools/tool-analytics.ts",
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
