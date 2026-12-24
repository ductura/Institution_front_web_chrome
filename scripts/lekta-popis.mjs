#!/usr/bin/env node
// Popis "Lekta ima, Ductura ne koristi" (LEKTA-MOTOR, DAN-1635).
//
//   node scripts/lekta-popis.mjs                    ponovno zapiši POPIS.md
//   node scripts/lekta-popis.mjs --lekta <putanja>  prije toga osvježi i popis modula izvan paketa (s pribijenog commita)
//
// Što se koristi čita se iz koda: od svake datoteke Ducture izvan packages/lekta prate se uvozi kroz paket. Modul do
// kojeg se ne dođe nije u uporabi. Opis (što radi, gdje bi bio, korist, trud, zadatak) ili razlog zašto se ne prenosi
// piše čovjek u opisi.json. lekta-sinkron.mjs --primijeni osvježava popis pri svakom izdanju, a
// test/unit/lekta-popis.test.js pada kad modul nema opisa, kad opis više nema modula ili kad je POPIS.md zastario.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAKET = "packages/lekta";
const POPIS = `${PAKET}/ductura/popis`;
const ULAZI = ["packages", "src", "app", "catalog"];
const PRESKOCI = new Set(["node_modules", "dist", "coverage"]);
const KOD = /\.(?:[cm]?[jt]sx?)$/;
const TEST = /\.(?:test|spec)\.|\.d\.m?ts$/;

const citaj = (root, p) => fs.readFileSync(path.join(root, p), "utf8");
function datoteke(root, dir, out = []) {
  if (!fs.existsSync(path.join(root, dir))) return out;
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (PRESKOCI.has(e.name)) continue;
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) datoteke(root, p, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
}

/** Putanje koje kod uvozi: import/export from, import(), require() i new URL(..., import.meta.url) za radnike. */
export function uvozi(kod) {
  // Prvo jednoredni komentari: "// (src/history/*)" bi inače otvorio blok-komentar i progutao prave uvoze.
  const cist = kod
    .replace(/(^|\s)\/\/.*$/gm, "$1")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(?:import|export)\s+type\s[^;"'`]*from\s*["'][^"']+["']/g, "");
  const re = /(?:\bfrom|\bimport|\brequire)\s*\(?\s*["'`]([^"'`]+)["'`]|new URL\(\s*["'`]([^"'`]+)["'`]\s*,\s*import\.meta\.url/g;
  return [...cist.matchAll(re)].map((m) => (m[1] ?? m[2]).replace(/\?.*$/, ""));
}

/** Moduli paketa (putanje kao u Lekti) do kojih nijedan Ducturin kod izvan testova ne dolazi. */
export function neiskoristeni(root = ROOT) {
  const paket = JSON.parse(citaj(root, `${PAKET}/package.json`));
  const postoji = (b) =>
    [b, `${b}.ts`, `${b}/index.ts`, b.replace(/\.js$/, ".ts")].find((c) => fs.existsSync(path.join(root, c)) && fs.statSync(path.join(root, c)).isFile());
  const izIzvoza = (podputanja) => {
    for (const [kljuc, cilj] of Object.entries(paket.exports ?? {})) {
      const [prije, poslije] = kljuc.split("*");
      if (poslije === undefined ? podputanja === kljuc : podputanja.startsWith(prije)) {
        return postoji(path.posix.join(PAKET, cilj.replaceAll("*", () => podputanja.slice(prije.length))));
      }
    }
  };
  const razrijesi = (iz, sto) => {
    if (sto.startsWith(".")) return postoji(path.posix.join(path.posix.dirname(iz), sto));
    if (sto.startsWith(`${paket.name}/`)) return izIzvoza(`.${sto.slice(paket.name.length)}`);
  };
  const uPaketu = (p) => p?.startsWith(`${PAKET}/`);
  const red = [];
  for (const p of ULAZI.flatMap((d) => datoteke(root, d))) {
    if (uPaketu(p) || !KOD.test(p) || TEST.test(p)) continue;
    const kod = citaj(root, p);
    if (kod.includes("lekta")) red.push(...uvozi(kod).map((u) => razrijesi(p, u)).filter(uPaketu));
  }
  const zivi = new Set();
  while (red.length) {
    const p = red.pop();
    if (zivi.has(p)) continue;
    zivi.add(p);
    if (KOD.test(p)) red.push(...uvozi(citaj(root, p)).map((u) => razrijesi(p, u)).filter(uPaketu));
  }
  return datoteke(root, `${PAKET}/src`)
    .filter((p) => p.endsWith(".ts") && !TEST.test(p) && !zivi.has(p))
    .map((p) => p.slice(PAKET.length + 1))
    .sort();
}

/** Opis vrijedi za točnu putanju ili za mapu ("src/core/"); najdulja podudarnost pobjeđuje. */
export function razvrstaj(moduli, opisi) {
  const skupine = opisi.map((o) => ({ ...o, nadeni: [] }));
  const bezOpisa = [];
  for (const m of moduli) {
    let naj = null;
    for (const s of skupine) for (const p of s.moduli) {
      if ((p === m || (p.endsWith("/") && m.startsWith(p))) && p.length > (naj?.p.length ?? 0)) naj = { s, p };
    }
    if (naj) naj.s.nadeni.push({ modul: m, po: naj.p });
    else bezOpisa.push(m);
  }
  const visak = skupine.flatMap((s) => s.moduli.filter((p) => !s.nadeni.some((n) => n.po === p)));
  return { skupine, bezOpisa, visak };
}

const KORIST = ["velika", "srednja", "mala"];
const TRUD = ["mali", "srednji", "velik"];

/** Pogreške u samim opisima; prazan popis znači da je opisi.json ispravan. */
export function pogreske(opisi) {
  return opisi.flatMap((o) => {
    const ime = o.moduli?.[0] ?? "(bez modula)";
    if (!o.moduli?.length || !o.sto) return [`${ime}: treba "moduli" i "sto"`];
    if (o.razlog) return [];
    if (!o.gdje || !o.zadatak) return [`${ime}: treba "gdje" i "zadatak", ili "razlog" zašto se ne prenosi`];
    return KORIST.includes(o.korist) && TRUD.includes(o.trud) ? [] : [`${ime}: korist je ${KORIST.join("/")}, trud ${TRUD.join("/")}`];
  });
}

export function prikaz({ skupine, bezOpisa }, pin) {
  const celija = (t) => String(t).replace(/[\\|]/g, "\\$&");
  const ime = (s) => s.moduli.map((m) => `\`${m}\``).join(", ");
  const zive = skupine.filter((s) => s.nadeni.length);
  const zaUvesti = zive
    .filter((s) => !s.razlog)
    .sort((a, b) => KORIST.indexOf(a.korist) - KORIST.indexOf(b.korist) || TRUD.indexOf(a.trud) - TRUD.indexOf(b.trud));
  const neIde = zive.filter((s) => s.razlog);
  return [
    "# Lekta ima, Ductura ne koristi",
    "",
    `Lekta \`${pin.slice(0, 12)}\`. Ovu datoteku zapisuje \`scripts/lekta-popis.mjs\`; ne uređuje se rukom. Opisi su u \`opisi.json\`.`,
    "",
    ...(bezOpisa.length ? ["## Bez opisa", "", "Novi moduli koje treba opisati u `opisi.json`.", "", ...bezOpisa.map((m) => `- \`${m}\``), ""] : []),
    `## Za uvesti (${zaUvesti.length})`,
    "",
    "Redom po koristi za studenta, zatim po trudu.",
    "",
    "| Što radi | Gdje bi bilo u Ducturi | Korist | Trud | Zadatak | Moduli |",
    "| --- | --- | --- | --- | --- | --- |",
    ...zaUvesti.map((s) => `| ${[s.sto, s.gdje, s.korist, s.trud, s.zadatak, ime(s)].map(celija).join(" | ")} |`),
    "",
    `## Ne prenosi se (${neIde.length})`,
    "",
    "| Što je | Razlog | Modula | Moduli |",
    "| --- | --- | --- | --- |",
    ...neIde.map((s) => `| ${[s.sto, s.razlog, s.nadeni.length, ime(s)].map(celija).join(" | ")} |`),
    "",
  ].join("\n");
}

export function stanje(root = ROOT) {
  const opisi = JSON.parse(citaj(root, `${POPIS}/opisi.json`));
  const izvan = JSON.parse(citaj(root, `${POPIS}/izvan-paketa.json`));
  const pin = JSON.parse(citaj(root, `${PAKET}/LEKTA-PIN.json`)).sha;
  const podjela = razvrstaj([...neiskoristeni(root), ...izvan.moduli], opisi);
  return { ...podjela, opisi, izvan, pin, tekst: prikaz(podjela, pin) };
}

/** Moduli Lekte na pribijenom commitu koji nisu u paketu; samo putanje, bez sadržaja. */
export function zapisiIzvan(lekta, root = ROOT) {
  const { sha } = JSON.parse(citaj(root, `${PAKET}/LEKTA-PIN.json`));
  const moduli = execFileSync("git", ["-C", lekta, "ls-tree", "-r", "--name-only", sha, "src"], { encoding: "utf8", maxBuffer: 1 << 26 })
    .split("\n")
    .filter((p) => p.endsWith(".ts") && !TEST.test(p) && !fs.existsSync(path.join(root, PAKET, p)))
    .sort();
  fs.writeFileSync(path.join(root, POPIS, "izvan-paketa.json"), `${JSON.stringify({ sha, moduli }, null, 2)}\n`);
}

export function zapisi(root = ROOT) {
  const s = stanje(root);
  fs.writeFileSync(path.join(root, POPIS, "POPIS.md"), s.tekst);
  return s;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--lekta");
  if (i >= 0) zapisiIzvan(process.argv[i + 1]);
  const { bezOpisa, visak } = zapisi();
  for (const m of bezOpisa) console.log(`Bez opisa: ${m}`);
  for (const m of visak) console.log(`Opis bez modula: ${m}`);
  console.log(`Zapisano: ${POPIS}/POPIS.md`);
}
