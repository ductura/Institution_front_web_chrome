#!/usr/bin/env node
// Sinkronizacija packages/lekta/ s pribijenog Lektina commita (samo čitanje Lekte).
//
//   node scripts/lekta-sinkron.mjs --lekta <putanja-do-Lekta-repoa> [--sha <commit>] [--primijeni]
//
// Bez --primijeni samo ispisuje razlike (dodano / promijenjeno / uklonjeno), nakon što se na doslovni pin
// primijeni packages/lekta/PRILAGODBE.patch (jedine izmjene Lektina koda; vidi README).
//   --zapisi-prilagodbe   ponovno zapiši PRILAGODBE.patch iz razlike pin -> trenutni paket
//   --pristine <dir>      zapiši doslovni pin (bez prilagodbi) u <dir> i stani
// S --primijeni prepisuje packages/lekta/src, packages/lekta/tests i LEKTA-PIN.json.
// Bez --sha koristi commit iz packages/lekta/LEKTA-PIN.json ("ponovno pribija").
// Lekta se nikad ne mijenja: čita se samo `git ls-tree` i `git show`.
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { zapisi, zapisiIzvan } from "./lekta-popis.mjs";
import { primijeniPrilagodbe } from "./lekta-prilagodbe.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PKG = path.join(ROOT, "packages", "lekta");
const PIN = path.join(PKG, "LEKTA-PIN.json");
// Prilagodbe: jedine izmjene Lektina koda u paketu (granica "čista logika": bez mreže, workera, eval i
// refleksije koje skener no-direct-api prijavljuje). Zapisane su kao zakrpa nad doslovnim pinom, pa se
// paket uvijek može ponovno složiti iz pina + zakrpe, a razlike prema Lekti ostaju vidljive i pregledive.
const PATCH = path.join(PKG, "PRILAGODBE.patch");
// Zamjene: datoteke koje Ductura stavlja preko Lektine u cijelosti (ductura/zamjene/<putanja u paketu>), jer zakrpa
// mora imati i uklonjene retke, a Lektin URL i ključ backenda se ne smiju pojaviti nigdje u paketu (README, "Prilagodbe").
const ZAMJENE = path.join(PKG, "ductura", "zamjene");

// Što ulazi u paket (putanje u Lekti). Bez *-page.ts, bez hr-dict, bez Supabasea.
const DIR_PREFIXES = [
  "src/analysis/",
  "src/audits/",
  "src/tools/",
  "src/citations/",
  "src/core/",
  "src/title-pages/",
  "src/history/",
  "src/repair/",
];
const FILES = [
  "src/docx/parser.ts",
  "src/docx/xml-dom-install.ts",
  "src/profiles/compose-profile.ts",
  "src/mentor/comment-tasks.ts",
  // Čisti tipovi i sanitizacija spremljene revizije (bez pohrane); history/revision-snapshot.ts ih izvozi.
  "src/session/revision-storage.ts",
  // Nazivi ustanova izvan Hrvatske, za profile pravila tih zemalja (postavke ih imenuju).
  "data/catalog/svijet-catalog.json",
];
const CODE = /\.(ts|json)$/;

export function ukljuceno(p) {
  if (p.includes("/hr-dict/")) return false; // licenca se još provjerava (odluka orkestratora)
  if (/-page\.ts$/.test(p)) return false;
  if (/(^|\/)(repair-pricing|pricing|pricing-copy-sync)\.(test\.)?ts$/.test(p)) return false;
  if (/supabase/i.test(p)) return false;
  if (p.includes("/__snapshots__/")) return false;
  if (FILES.includes(p)) return true;
  // Sintetski i javni JSON fixtureri; .docx radovi (moguće anonimizirani studentski) NE ulaze.
  if (/^tests\/fixtures\/(crossref|repair-contract-v1|repair-local-status-v1)\/[^/]+\.json$/.test(p)) return true;
  // Javni ključ za provjeru potpisa testnog ugovora (repair-contract-fixture.test.ts); nije tajna.
  if (p === "tests/fixtures/repair-contract-v1/public-key.spki.b64url") return true;
  if (/^data\/tools\/citation-specs\/verified\/[^/]+\.json$/.test(p)) return true;
  if (/^tests\/setup\/(xml-dom|web-storage|web-storage-guard)\.ts$/.test(p)) return true;
  return DIR_PREFIXES.some((d) => p.startsWith(d)) && CODE.test(p);
}

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const git = (repo, ...a) =>
  execFileSync("git", ["-C", repo, ...a], { maxBuffer: 1 << 28 });

const lekta = arg("--lekta") ?? process.env.LEKTA_REPO;
if (!lekta) {
  console.error("Treba --lekta <putanja> ili LEKTA_REPO.");
  process.exit(2);
}
const pin = fs.existsSync(PIN) ? JSON.parse(fs.readFileSync(PIN, "utf8")) : null;
const sha = git(lekta, "rev-parse", "--verify", `${arg("--sha") ?? pin?.sha}^{commit}`)
  .toString()
  .trim();

const list = git(lekta, "ls-tree", "-r", "--name-only", sha).toString().split("\n").filter(Boolean);
// Tekstualne datoteke se normaliziraju na LF (CI zabranjuje CRLF u indeksu); sadržaj je inače doslovan.
const read = (p) => {
  const buf = git(lekta, "show", `${sha}:${p}`);
  return /\.(ts|json)$/.test(p) ? Buffer.from(buf.toString("utf8").replace(/\r\n/g, "\n")) : buf;
};
const inTree = new Set(list);
// Prijelazna zatvorenost: čiste ovisnosti (src/**, tests/helpers/**, data/**) koje navedene
// datoteke uvoze. Granica paketa: UI, integracije, auth, sesija, analitika i tajni podaci
// ostaju vani; uvozi prema njima ostaju neriješeni i ispisuju se kao "Izvan paketa".
// Komercijalni dio (cjenik, naplata, referral) nije u paketu.
const VANI = [/(^|\/)(repair-pricing|pricing|referral[^/]*)\.(test\.)?ts$/, /^src\/ui\/(?!(repair-items|repair-accepted-values|mentor-override|mentor-repair-support|toc-offer)\.ts$)/, /^src\/(integration|auth|session|analytics|referral)\//, /^data\/(profiles\/verified-profiles\.json|verification\/ledger\.json|sources\/source-registry\.json)$/];
const importRe = /(?:from|import)\s*\(?\s*['"](\.[^'"?]+)(?:\?[^'"]*)?['"]/g;
const resolveIn = (from, spec) => {
  const b = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  return [b, `${b}.ts`, `${b}/index.ts`, b.replace(/\.js$/, ".ts")].find((c) => inTree.has(c));
};
const srcSet = new Set(list.filter(ukljuceno));
const izvanPaketa = new Map();
const queue = [...srcSet];
while (queue.length) {
  const f = queue.pop();
  if (!f.endsWith(".ts")) continue;
  // Uvozi samo tipova ("import type") brišu se pri izvođenju, pa ne ulaze u zatvorenost.
  const bezTipova = read(f).toString("utf8").replace(/import\s+type\s[^;]*?from\s*['"][^'"]+['"]/gs, "");
  for (const m of bezTipova.matchAll(importRe)) {
    const r = resolveIn(f, m[1]);
    if (!r) { if (!/\.(aff|dic)$/.test(m[1])) izvanPaketa.set(`${f} -> ${m[1]}`, 1); continue; }
    if (srcSet.has(r)) continue;
    if (VANI.some((re) => re.test(r)) || r.includes("/hr-dict/")) { izvanPaketa.set(`${f} -> ${r}`, 1); continue; }
    if (/^(src|tests\/helpers|data)\//.test(r)) { srcSet.add(r); queue.push(r); }
  }
}
const srcFiles = [...srcSet].sort();
const importsOf = (buf) =>
  [...buf.toString("utf8").matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)].map((m) => m[1]);

// Lektini testovi iz tests/: samo oni čiji se relativni uvozi razrješavaju unutar paketa.
const have = new Set(srcFiles);
const resolves = (from, spec, extraOk) => {
  const b = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  return [b, `${b}.ts`, `${b}/index.ts`, b.replace(/\.js$/, ".ts")].some((c) => have.has(c) || extraOk.has(c));
};
const testCandidates = list.filter((p) => /^tests\/[^/]+\.test\.ts$/.test(p));
const helperOk = new Set();
const tests = [];
for (const t of testCandidates) {
  const imps = importsOf(read(t));
  if (imps.length && imps.every((i) => resolves(t, i, helperOk)) && imps.some((i) => i.startsWith("../src/"))) tests.push(t);
}

// Test ostaje izvan paketa ako treba stvarne radove, Supabase, skripte, UI ili esbuild.
const IZVAN_TESTA = /fixtures\/(docx|docx-word|docx-authored|intake|real-corpus|agents|deploy-drift|osv|pr-intake|preflight)|real-corpus|laya|supabase\/|['"`.\/]scripts\/|src\/ui\/(?!repair)|\besbuild\b|import\.meta\.glob/;
// Jedini testovi koji ostaju izvan paketa, svaki s razlogom (ispisuje se skriptom i stoji u opisu PR-a).
// Svi drugi Lektini testovi za module u paketu ulaze; izbacuju se samo oni koji ne mogu proći ili bi
// se prazno preskočili jer treba ono što nije u paketu.
const OVISE_O_IZVANA = new Map([
  ["tests/benchmark-fixture.test.ts", "čita data/benchmark/lekta-benchmark-v1.json (nije u paketu)"],
  ["tests/citation-quote-locator.test.ts", "stvarni .docx (fixtures/docx-authored), nikad stvarni radovi"],
  ["tests/citation-specs.test.ts", "čita data/sources/source-registry.json (tajni registar, ne ide u preglednik)"],
  ["tests/pbf-predlozak-2026.test.ts", "čita službeni predložak iz data/sources/pbf (snimke izvora se ne prenose)"],
  ["tests/repair-anchor-collision.test.ts", "stvarni .docx (fixtures/docx)"],
  ["tests/repair-element-anchor.test.ts", "stvarni .docx (fixtures/docx)"],
  ["tests/repair-package-integrity.test.ts", "prolazi sve .docx fixtureove (nisu preneseni)"],
  ["tests/repair-contract-adapter.test.ts", "uvozi verification-registry.ts, koji treba tajni source-registry.json i ledger.json"],
  ["tests/repair-contract-request-policy.test.ts", "isto: verification-registry.ts treba tajni registar"],
  ["tests/repair-z36-recept-dozvola.test.ts", "isto: verification-registry.ts treba tajni registar"],
  ["tests/l1-core-identitet.test.ts", "čita .docx fixture koji se ne prenose; isti slučajevi bez njih su u ductura/jezgra.test.ts"],
  ["tests/evaluate-formatting.test.ts", "describe.skipIf bez .docx fixturea: prazno bi se preskočio"],
  ["tests/evaluate-structure.test.ts", "describe.skipIf bez .docx fixturea: prazno bi se preskočio"],
  ["tests/profile-no-mutation.test.ts", "describe.skipIf bez .docx fixturea: prazno bi se preskočio"],
]);
const odbijeniTestovi = [];
const jeTest = (p) => /\.test\.ts$/.test(p);
for (const p of [...srcFiles]) {
  if (jeTest(p) && (OVISE_O_IZVANA.has(p) || IZVAN_TESTA.test(read(p).toString("utf8")))) { odbijeniTestovi.push(p); srcSet.delete(p); }
}
for (const p of [...tests]) {
  if (OVISE_O_IZVANA.has(p) || IZVAN_TESTA.test(read(p).toString("utf8"))) { odbijeniTestovi.push(p); tests.splice(tests.indexOf(p), 1); }
}
const wanted = new Map();
for (const p of srcSet) wanted.set(p, read(p));
for (const p of tests) wanted.set(p, read(p));
// Zlatni zapisi koje ti testovi čitaju (toMatchFileSnapshot) dolaze s pina. Bez njih bi ih Vitest lokalno sam zapisao iz
// paketa, a u CI-ju pao. Samo tekst i JSON pod imenom *-golden; snimke .docx radova (__snapshots__) ostaju vani.
for (const [t, buf] of [...wanted].filter(([p]) => jeTest(p))) {
  for (const m of buf.toString("utf8").matchAll(/toMatchFileSnapshot\(\s*['"](\.[^'"]+)['"]/g)) {
    const zlatni = path.posix.normalize(path.posix.join(path.posix.dirname(t), m[1]));
    if (!inTree.has(zlatni) || !/^tests\/fixtures\/[^/]+-golden\.(txt|json)$/.test(zlatni)) throw new Error(`${t}: zlatni zapis ${zlatni} nije u Lekti ili nije dopušten`);
    wanted.set(zlatni, read(zlatni));
  }
}

// Doslovni pin (prije prilagodbi) za --pristine i --zapisi-prilagodbe.
const pristine = new Map(wanted);
const writeTree = (dir, files) => {
  for (const [p, buf] of files) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), buf);
  }
};
const readTree = (dir) => {
  const out = new Map();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else out.set(path.relative(dir, f).split(path.sep).join("/"), fs.readFileSync(f));
    }
  };
  walk(dir);
  return out;
};
const zamjene = () => (fs.existsSync(ZAMJENE) ? readTree(ZAMJENE) : new Map());
const packageFiles = () => {
  const out = new Map();
  for (const top of ["src", "tests", "data"]) {
    const d = path.join(PKG, top);
    if (!fs.existsSync(d)) continue;
    for (const [p, buf] of readTree(d)) out.set(`${top}/${p}`, buf);
  }
  return out;
};
if (process.argv.includes("--zapisi-prilagodbe")) {
  // Zakrpa = razlika između doslovnog pina i trenutnog paketa (samo src, tests, data).
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lekta-prilagodbe-"));
  const zam = zamjene();
  writeTree(path.join(tmp, "a"), new Map([...pristine].filter(([p]) => !zam.has(p))));
  writeTree(path.join(tmp, "b"), new Map([...packageFiles()].filter(([p]) => !zam.has(p))));
  let diff = "";
  try {
    execFileSync("git", ["diff", "--no-index", "--no-color", "--binary", "a", "b"], { cwd: tmp, maxBuffer: 1 << 28 });
  } catch (e) {
    if (e.status !== 1) throw e;
    diff = e.stdout.toString("utf8");
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  // Prazan nepromijenjen redak bez razmaka: `git apply` ga prima, a `git diff --check` u CI-ju ne pada.
  if (diff) fs.writeFileSync(PATCH, diff.replace(/^ $/gm, ""));
  else fs.rmSync(PATCH, { force: true });
  console.log(diff ? `Zapisano ${path.relative(ROOT, PATCH)}` : "Nema prilagodbi: paket je doslovan pin.");
  process.exit(0);
}
if (arg("--pristine")) {
  writeTree(path.resolve(arg("--pristine")), pristine);
  console.log(`Doslovni pin zapisan u ${arg("--pristine")} (${pristine.size} datoteka).`);
  process.exit(0);
}
let prilagodbe = 0;
if (fs.existsSync(PATCH)) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lekta-primjena-"));
  writeTree(tmp, pristine);
  // U kopiji pina, nikad u Lekti; paket i pin se pišu tek poslije.
  try {
    primijeniPrilagodbe(PATCH, tmp);
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    console.error(`${process.env.GITHUB_ACTIONS ? "::error::" : ""}${e.message}`);
    process.exit(1);
  }
  wanted.clear();
  for (const [p, buf] of readTree(tmp)) wanted.set(p, buf);
  fs.rmSync(tmp, { recursive: true, force: true });
  prilagodbe = (fs.readFileSync(PATCH, "utf8").match(/^diff --git /gm) ?? []).length;
}
for (const [p, buf] of zamjene()) { wanted.set(p, buf); prilagodbe += 1; }

const dest = (p) => path.join(PKG, p);
const existing = [];
for (const top of ["src", "tests", "data"]) {
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      e.isDirectory() ? walk(f) : existing.push(path.relative(PKG, f).split(path.sep).join("/"));
    }
  };
  walk(path.join(PKG, top));
}

const dodano = [], promijenjeno = [], uklonjeno = [];
for (const [p, buf] of wanted) {
  if (!fs.existsSync(dest(p))) dodano.push(p);
  else if (!fs.readFileSync(dest(p)).equals(buf)) promijenjeno.push(p);
}
for (const p of existing) if (!wanted.has(p)) uklonjeno.push(p);

console.log(`Lekta commit: ${sha}${pin ? (pin.sha === sha ? " (isti kao pin)" : ` (pin: ${pin.sha})`) : " (nema pina)"}`);
console.log(`Datoteke u paketu: ${wanted.size} (doslovni pin: src ${srcSet.size}, tests ${tests.length}; prilagodbe: ${prilagodbe} datoteka u PRILAGODBE.patch)`);
console.log(`Izvan paketa (neriješeni uvozi, Otvoreno): ${izvanPaketa.size}`);
for (const k of [...izvanPaketa.keys()].slice(0, 40)) console.log(`! ${k}`);
console.log(`Testovi izvan paketa (trebaju stvarne radove, Supabase, UI ili skripte): ${odbijeniTestovi.length}`);
for (const [p, razlog] of OVISE_O_IZVANA) console.log(`  - ${p}: ${razlog}`);
console.log(`Dodano: ${dodano.length}, promijenjeno: ${promijenjeno.length}, uklonjeno: ${uklonjeno.length}`);
for (const [n, a] of [["+", dodano], ["~", promijenjeno], ["-", uklonjeno]]) for (const p of a.slice(0, 50)) console.log(`${n} ${p}`);

if (process.argv.includes("--primijeni")) {
  for (const p of uklonjeno) fs.rmSync(dest(p));
  for (const [p, buf] of wanted) {
    fs.mkdirSync(path.dirname(dest(p)), { recursive: true });
    fs.writeFileSync(dest(p), buf);
  }
  // Manifest doslovnog pina: SHA-256 svake datoteke kakvu Lekta ima na pinu (tekst s LF), i popis datoteka
  // koje PRILAGODBE.patch mijenja ili dodaje. ductura/pin.test.ts drži paket uz manifest.
  const prilagodbeDatoteke = [...new Set([
    ...(fs.existsSync(PATCH) ? [...fs.readFileSync(PATCH, "utf8").matchAll(/^diff --git a\/[ab]\/(\S+) b\/b\/\S+$/gm)].map((m) => m[1]) : []),
    ...zamjene().keys(),
  ])].sort();
  const izvor = Object.fromEntries([...pristine].sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([p, buf]) => [p, crypto.createHash("sha256").update(buf).digest("hex")]));
  fs.writeFileSync(PIN, JSON.stringify({ repo: "Lekta", sha, files: wanted.size, prilagodbe: prilagodbeDatoteke, izvor }, null, 2) + "\n");
  console.log("Primijenjeno; pin zapisan u packages/lekta/LEKTA-PIN.json");
  // Popis "Lekta ima, Ductura ne koristi" prati izdanje; novi modul bez opisa ruši test/unit/lekta-popis.test.js.
  zapisiIzvan(lekta);
  for (const m of zapisi().bezOpisa) console.log(`Novi modul bez opisa (ductura/popis/opisi.json): ${m}`);
} else {
  console.log("Samo ispis razlika (dodaj --primijeni za prepisivanje).");
}
