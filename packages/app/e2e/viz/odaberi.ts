// WEB-PR-SNIMKE: picks the screens a PR touches and writes viz-out/prije-poslije/odabir.json.
// Run from packages/app: node e2e/viz/odaberi.ts [baza] (base ref, default origin/main).
// VIZ_EKRANI accepts a JSON array of screen names (or a comma-separated list of simple names).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { citajEkrane, rucnaImenaEkrana, zahvaceniEkrani, type Odabir } from "./ekrani.ts";

const baza = process.argv[2] ?? "origin/main";
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const SCREENS = "packages/app/e2e/a11y/screens.ts";

const grana = citajEkrane(readFileSync(resolve(import.meta.dirname, "../a11y/screens.ts"), "utf8"));
let bazaIzvor = "";
try { bazaIzvor = git("show", `${baza}:${SCREENS}`); } catch { /* the base has no list: every screen is new */ }
const bazaImena = new Set(citajEkrane(bazaIzvor).map((e) => e.name));
const promijenjeno = git("diff", "--name-only", `${baza}...HEAD`).split("\n").filter(Boolean);

const rucno = rucnaImenaEkrana(process.env.VIZ_EKRANI ?? "");
let odabir: Odabir = zahvaceniEkrani(promijenjeno, grana, bazaImena);
if (rucno.length > 0) {
  const nepoznati = rucno.filter((n) => !grana.some((e) => e.name === n));
  if (nepoznati.length > 0) throw new Error(`VIZ_EKRANI: nema ekrana ${nepoznati.join(", ")} u ${SCREENS}`);
  odabir = { ekrani: grana.filter((e) => rucno.includes(e.name)).map((e) => ({ ...e, novo: !bazaImena.has(e.name) })), razlog: "podrucje", datoteke: ["VIZ_EKRANI"] };
}

const out = resolve(import.meta.dirname, "../../viz-out/prije-poslije");
mkdirSync(out, { recursive: true });
writeFileSync(resolve(out, "odabir.json"), JSON.stringify({ baza, promijenjeno: promijenjeno.length, ...odabir }, null, 1));
console.log(`PR-snimke: ${promijenjeno.length} promijenjenih datoteka, ${odabir.ekrani.length} ekrana (${odabir.razlog})`);
if (process.env.GITHUB_OUTPUT) {
  const imaPrije = odabir.ekrani.some((e) => !e.novo);
  writeFileSync(process.env.GITHUB_OUTPUT, `ima=${odabir.ekrani.length > 0}\nima_prije=${imaPrije}\n`, { flag: "a" });
}
