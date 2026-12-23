// Prototip koji u repou nije gotov nego ga slaže njegova skripta (npr. studio-nastavnik/napravi.cjs).
// Ulazi se vade s prikovanih commita u privremenu mapu, skripta se ondje pokrene, a rezultat je izvor kao i svaki drugi.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";

import { greskeGradnje } from "./kopija.mjs";

const datoteke = (mapa, prefiks = "") => readdirSync(join(mapa, prefiks), { withFileTypes: true })
  .flatMap((u) => (u.isDirectory() ? datoteke(mapa, `${prefiks}${u.name}/`) : u.isFile() ? [prefiks + u.name] : []));

/**
 * @param {{ skripta: string, ulazi: string[], argumenti?: string[], drugi?: Record<string, { repo: string, commit: string, ulazi: string[] }> }} gradnja
 * @param {(repo: string, commit: string) => { popis: Function, citaj: Function }} izvorZa
 * @returns izvor s `zatvori()`, koji briše privremenu mapu
 */
export async function izGradnje(gradnja, { repo, commit }, izvorZa) {
  const greske = greskeGradnje(gradnja);
  if (greske.length > 0) throw new Error(greske.join("\n"));
  const privremena = realpathSync(mkdtempSync(join(tmpdir(), "uzor-gradnja-")));
  const zatvori = () => rmSync(privremena, { recursive: true, force: true });
  try {
    const izvadi = async (ime, izvor, ulazi) => {
      for (const ulaz of ulazi) {
        const popis = await izvor.popis(ulaz);
        if (popis.length === 0) throw new Error(`gradnja: u izvoru nema „${ulaz}”`);
        for (const p of popis) {
          const cilj = join(privremena, ime, p);
          if (!cilj.startsWith(join(privremena, ime) + sep) || !cilj.startsWith(privremena + sep)) throw new Error(`gradnja: „${p}” izlazi iz privremene mape`);
          mkdirSync(dirname(cilj), { recursive: true });
          writeFileSync(cilj, await izvor.citaj(p));
        }
      }
    };
    await izvadi("izvor", izvorZa(repo, commit), gradnja.ulazi);
    for (const [ime, d] of Object.entries(gradnja.drugi ?? {})) await izvadi(ime, izvorZa(d.repo, d.commit), d.ulazi);
    const argumenti = (gradnja.argumenti ?? []).map((a) => a.replace(/\{([\w-]+)\}/g, (_, ime) => join(privremena, ime)));
    // Skripta smije čitati i pisati samo privremenu mapu i ne dobiva varijable okoline (tokene). Mrežu to ne zatvara.
    try {
      execFileSync(process.execPath, ["--permission", `--allow-fs-read=${privremena}`, `--allow-fs-write=${privremena}`, join(privremena, "izvor", gradnja.skripta), ...argumenti], {
        cwd: dirname(join(privremena, "izvor", gradnja.skripta)), env: process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}, stdio: ["ignore", "pipe", "pipe"], timeout: 120_000,
      });
    } catch (e) {
      throw new Error(`gradnja: ${gradnja.skripta} nije uspjela: ${String(e.stderr || e.message).trim().split("\n").slice(-8).join("\n")}`);
    }
    const mapa = join(privremena, "izvor");
    return {
      async popis(putanja) { return datoteke(mapa).filter((p) => p === putanja || p.startsWith(`${putanja}/`)).sort(); },
      async citaj(putanja) { return readFileSync(join(mapa, putanja)); },
      zatvori,
    };
  } catch (e) {
    zatvori();
    throw e;
  }
}
