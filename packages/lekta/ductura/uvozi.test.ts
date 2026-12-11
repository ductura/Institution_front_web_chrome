// @vitest-environment happy-dom
// Svaki modul paketa se ucitava: uvoz koji vodi izvan paketa (granica paketa) pada ovdje, a ne tek u
// aplikaciji. Izuzeti su samo moduli koje ni Lekta ne smije dati pregledniku (data/classification.json
// u Lekti: PRIVATE-IP, bundle forbidden) jer vuku tajne podatke koji nisu u paketu.
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const PKG = join(import.meta.dirname, "..");
function moduli(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return moduli(p);
    return /\.ts$/.test(e.name) && !/\.(test|spec)\.ts$/.test(e.name) ? [relative(PKG, p).split(sep).join("/")] : [];
  });
}

/** Ne ucitavaju se, isto kao u Lektinu pregledniku: verifikacijski sloj i recept popravka (ledger, registar izvora). */
const IZVAN = new Map<string, string>([
  ["src/verification/verification-registry.ts", "uvozi data/sources/source-registry.json i data/verification/ledger.json (tajni podaci, nisu u paketu)"],
  ["src/repair/recipe.ts", "uvozi verification-registry (u Lekti PRIVATE-IP, samo skripte i testovi)"],
]);

describe("moduli paketa se ucitavaju", () => {
  const svi = moduli(join(PKG, "src")).sort();

  it("svaki modul osim izuzetih, a izuzeti stvarno ne mogu bez tajnih podataka", async () => {
    const pali: string[] = [];
    for (const m of svi) {
      try {
        await import(/* @vite-ignore */ join(PKG, m));
        if (IZVAN.has(m)) pali.push(`${m}: ucitao se, makni ga s popisa izuzetih`);
      } catch (e) {
        if (!IZVAN.has(m)) pali.push(`${m}: ${(e as Error).message.split("\n")[0]}`);
      }
    }
    expect(pali).toEqual([]);
    expect(svi.length).toBeGreaterThan(150);
  }, 120_000);
});
