// Mreza ostaje zatvorena u aplikaciji (DAN-1657, Lekta v2.2.18).
//
// U Lekti prijenos koji nije postavljen znaci `globalThis.fetch` (src/config/network.ts), a pravopis kroz
// spellcheck-lekta dinamicki ucitava Lektin rjecnik i WASM (spellcheck-default-loader). Ductura zato zatvara sve
// cetiri mrezne tocke tek uvozom ductura/adapteri.ts. Ovaj test cuva da nijedan uvoz paketa iz aplikacije
// (packages/app/src i src/components, ukljucujuci module-workere) ne dosegne te module, osim kroz
// ductura/adapteri.ts. Novi uvoz koji ih dosegne mora prvo uvesti ductura/adapteri.ts.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const PKG = join(import.meta.dirname, "..");
const WEB = join(PKG, "..", "..");
const APP_DIRS = [join(WEB, "packages", "app", "src"), join(WEB, "packages", "app", "app"), join(WEB, "src", "components")];
const MREZA = ["src/config/network.ts", "src/audits/spellcheck-default-loader.ts"];
const ADAPTERI = "ductura/adapteri.ts";

const izPaketa = (abs: string) => relative(PKG, abs).split(sep).join("/");
const SPEC = /(?:from|import)\s*\(?\s*['"]([^'"?]+)(?:\?[^'"]*)?['"]|new\s+URL\(\s*['"](\.[^'"]+)['"]\s*,\s*import\.meta\.url/g;
const EXPORTS = JSON.parse(readFileSync(join(PKG, "package.json"), "utf8")).exports as Record<string, string>;

function bezTipova(tekst: string): string {
  return tekst.replace(/import\s+type\s[^;]*?from\s*['"][^'"]+['"]/gs, "");
}

function datoteka(abs: string): string | undefined {
  return [abs, `${abs}.ts`, `${abs}/index.ts`, abs.replace(/\.js$/, ".ts")].find((c) => existsSync(c) && statSync(c).isFile());
}

/** Razrijesi specifikator iz datoteke `od` (apsolutna putanja); vraca apsolutnu putanju ili undefined. */
function razrijesi(od: string, spec: string): string | undefined {
  if (spec.startsWith(".")) return datoteka(join(dirname(od), spec));
  if (spec === "@ductura/lekta" || spec.startsWith("@ductura/lekta/")) {
    const kljuc = `.${spec.slice("@ductura/lekta".length)}`;
    for (const [k, v] of Object.entries(EXPORTS)) {
      if (k === kljuc) return datoteka(join(PKG, v));
      if (k.endsWith("/*") && kljuc.startsWith(k.slice(0, -1))) return datoteka(join(PKG, v.replace("*", kljuc.slice(k.length - 1))));
    }
  }
  return undefined;
}

function specifikatori(abs: string): string[] {
  return [...bezTipova(readFileSync(abs, "utf8")).matchAll(SPEC)].map((m) => m[1] ?? m[2]);
}

/** Moduli paketa koje aplikacija izravno uvozi (relativno u packages/lekta ili kroz @ductura/lekta). */
function ulaziAplikacije(): string[] {
  const ulazi = new Set<string>();
  const hodaj = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== "node_modules") hodaj(p); continue; }
      if (!/\.(m?[jt]sx?)$/.test(e.name) || /\.(test|spec)\.[mc]?[jt]sx?$/.test(e.name)) continue;
      for (const s of specifikatori(p)) {
        const r = razrijesi(p, s);
        if (r && !relative(PKG, r).startsWith("..")) ulazi.add(r);
      }
    }
  };
  for (const d of APP_DIRS) if (existsSync(d)) hodaj(d);
  return [...ulazi];
}

/** Zatvorenost uvoza unutar paketa; vraca lanac do prvog mreznog modula ili null. */
function lanacDoMreze(ulaz: string): string[] | null {
  const od = new Map<string, string | null>([[ulaz, null]]);
  const red = [ulaz];
  let adapteri = false;
  let pogodak: string | null = null;
  while (red.length) {
    const f = red.shift()!;
    const kljuc = izPaketa(f);
    if (kljuc === ADAPTERI) { adapteri = true; continue; }
    if (MREZA.includes(kljuc)) { pogodak ??= f; continue; }
    if (!/\.(m?[jt]s)$/.test(f)) continue;
    for (const s of specifikatori(f)) {
      const r = razrijesi(f, s);
      if (r && !relative(PKG, r).startsWith("..") && !od.has(r)) { od.set(r, f); red.push(r); }
    }
  }
  if (!pogodak || adapteri) return null;
  const lanac: string[] = [];
  for (let x: string | null = pogodak; x; x = od.get(x) ?? null) lanac.unshift(izPaketa(x));
  return lanac;
}

describe("mreza ostaje zatvorena u aplikaciji", () => {
  it("nijedan uvoz paketa iz aplikacije ne dosegne Lektinu zadanu mrezu ni zadani pravopis", () => {
    const ulazi = ulaziAplikacije();
    expect(ulazi.length).toBeGreaterThan(5);
    const otvoreni = ulazi.map(lanacDoMreze).filter((l): l is string[] => l !== null).map((l) => l.join(" > "));
    expect(otvoreni).toEqual([]);
  });

  it("cuvar prepoznaje put do mreze i put kroz adaptere (kontrola)", () => {
    expect(lanacDoMreze(join(PKG, "src", "tools", "tool-ui.ts"))).toEqual([
      "src/tools/tool-ui.ts",
      "src/tools/tool-analytics.ts",
      "src/config/network.ts",
    ]);
    expect(lanacDoMreze(join(PKG, "src", "audits", "spellcheck-lekta.ts"))?.at(-1)).toBe("src/audits/spellcheck-default-loader.ts");
    expect(lanacDoMreze(join(PKG, "dict", "pogon.ts"))).toBeNull();
    expect(posix.basename(ADAPTERI)).toBe("adapteri.ts");
  });
});
