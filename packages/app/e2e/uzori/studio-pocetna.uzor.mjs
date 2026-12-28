// Prototip Studija je okvir koji čeka poruku svog roditelja. Ovdje roditelj glumi skriveni iframe, pa se prototip otvara kao cijela stranica.
import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { autor, naslov, odlomci } from "./studio-pocetna.podaci.mjs";

const studio60 = join(fileURLToPath(new URL("../../public/studio60", import.meta.url)));
// Prototip dijeli jezgru (style.css, studio/*.js, ikone) s aplikacijom; poslužuju se iz packages/app/public/studio60, a četiri datoteke prototipa iz docs/uzori.
const prototip = new Set(["studio.html", "studio-nastavnik.css", "studio-nastavnik.js", "znak.svg"]);

export default async (page, { tema }) => {
  await page.route("**/*", route => {
    const staza = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/(studio-nastavnik\/)?/, "");
    const datoteka = join(studio60, staza);
    if (!prototip.has(basename(staza)) && staza && existsSync(datoteka)) return route.fulfill({ path: datoteka });
    return route.continue();
  });
  const poglavlja = ["Uvod", "Metoda"].map((p, i) => ({
    id: "c" + i, title: p, depth: 0,
    blocks: odlomci.filter(o => o.poglavlje === p).map(o => ({ id: o.id, kind: "p", text: o.tekst, chapter: "c" + i, heading: p })),
  }));
  // Izvori prototipa su odlomci zadnjeg poglavlja; zadnje poglavlje ima dva, kao što naš rad ima dva izvora.
  const blokovi = poglavlja.flatMap(c => c.blocks);
  const model = {
    host: "teacher", key: "teacher-lana-3", teacher: true, canEdit: false, frozen: true, demo: false, title: naslov, author: autor, mentor: "Nastavnik",
    version: "Verzija 3", history: [{ title: "Verzija 3", version: "3", when: "12. 12." }], chapters: poglavlja, blocks: blokovi, rules: [], workTitles: [naslov],
    sources: poglavlja.at(-1).blocks.map(b => ({ id: b.id, name: b.text, who: b.text.split(/[,(]/)[0].trim(), year: "" })),
  };
  await page.addInitScript(([tema, model]) => {
    let lazni;
    Object.defineProperty(window, "parent", { configurable: true, get() {
      if (!lazni) {
        const f = document.createElement("iframe");
        f.hidden = true;
        document.documentElement.append(f);
        lazni = f.contentWindow;
        const poruka = { studio: "otvori", model, theme: tema, paper: "light", anchor: { id: model.blocks[0].id, quote: "", offset: 0 }, alat: "home" };
        // Poruka mora poći iz prozora okvira da bi e.source bio roditelj.
        lazni.window.eval(`addEventListener("message", e => { if (e.data?.studio === "spreman") top.postMessage(${JSON.stringify(poruka)}, "*"); })`);
      }
      return lazni;
    } });
  }, [tema, model]);
};