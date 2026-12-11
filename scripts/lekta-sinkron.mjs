#!/usr/bin/env node
// Sinkronizacija packages/lekta/ s pribijenog Lektina commita (samo čitanje Lekte).
//
//   node scripts/lekta-sinkron.mjs --lekta <putanja-do-Lekta-repoa> [--sha <commit>] [--primijeni]
//
// Bez --primijeni samo ispisuje razlike (dodano / promijenjeno / uklonjeno).
// S --primijeni prepisuje packages/lekta/src, packages/lekta/tests i LEKTA-PIN.json.
// Bez --sha koristi commit iz packages/lekta/LEKTA-PIN.json ("ponovno pribija").
// Lekta se nikad ne mijenja: čita se samo `git ls-tree` i `git show`.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PKG = path.join(ROOT, "packages", "lekta");
const PIN = path.join(PKG, "LEKTA-PIN.json");

// Što ulazi u paket (putanje u Lekti). Bez *-page.ts, bez hr-dict, bez Supabasea.
const DIR_PREFIXES = [
  "src/analysis/",
  "src/audits/",
  "src/tools/",
  "src/citations/",
  "src/title-pages/",
  "src/history/",
  "src/repair/",
];
const FILES = [
  "src/docx/parser.ts",
  "src/docx/xml-dom-install.ts",
  "src/profiles/compose-profile.ts",
  "src/mentor/comment-tasks.ts",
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
const VANI = [/(^|\/)(repair-pricing|pricing|referral[^/]*)\.(test\.)?ts$/, /^src\/ui\/(?!(repair-items|repair-accepted-values|mentor-override)\.ts$)/, /^src\/(integration|auth|session|analytics|referral)\//, /^data\/(profiles\/verified-profiles\.json|verification\/ledger\.json|sources\/source-registry\.json)$/];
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
// Testovi koji na pribijenom commitu ovise o onome što je izvan paketa (cjenik, Katedra, .docx
// fixtureri, tajni JSON, UI); vraćaju se kad se granica paketa riješi (vidi README, "Otvoreno").
const OVISE_O_IZVANA = new Set([
  "src/repair/section-insert.test.ts",
  "src/repair/toc-field.test.ts",
  "tests/analyze-docx-cancel.test.ts",
  "tests/analyze-docx-supersede.test.ts",
  "tests/analyze-docx-timeout.test.ts",
  "tests/benchmark-fixture.test.ts",
  "tests/citation-quote-locator.test.ts",
  "tests/citation-specs.test.ts",
  "tests/evaluate-formatting.test.ts",
  "tests/evaluate-structure.test.ts",
  "tests/measurements-tripwire.test.ts",
  "tests/profile-no-mutation.test.ts",
  "tests/repair-anchor-collision.test.ts",
  "tests/repair-contract-adapter.test.ts",
  "tests/repair-contract-fixture.test.ts",
  "tests/repair-contract-request-policy.test.ts",
  "tests/repair-element-anchor.test.ts",
  "tests/repair-package-integrity.test.ts",
  "tests/repair-z36-recept-dozvola.test.ts",
  "tests/work-type-estimate.test.ts",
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
console.log(`Datoteke u paketu: ${wanted.size} (src ${srcSet.size}, tests ${tests.length})`);
console.log(`Izvan paketa (neriješeni uvozi, Otvoreno): ${izvanPaketa.size}`);
for (const k of [...izvanPaketa.keys()].slice(0, 40)) console.log(`! ${k}`);
console.log(`Testovi izvan paketa (trebaju stvarne radove, Supabase, UI ili skripte): ${odbijeniTestovi.length}`);
console.log(`Dodano: ${dodano.length}, promijenjeno: ${promijenjeno.length}, uklonjeno: ${uklonjeno.length}`);
for (const [n, a] of [["+", dodano], ["~", promijenjeno], ["-", uklonjeno]]) for (const p of a.slice(0, 50)) console.log(`${n} ${p}`);

if (process.argv.includes("--primijeni")) {
  for (const p of uklonjeno) fs.rmSync(dest(p));
  for (const [p, buf] of wanted) {
    fs.mkdirSync(path.dirname(dest(p)), { recursive: true });
    fs.writeFileSync(dest(p), buf);
  }
  fs.writeFileSync(PIN, JSON.stringify({ repo: "Lekta", sha, files: wanted.size }, null, 2) + "\n");
  console.log("Primijenjeno; pin zapisan u packages/lekta/LEKTA-PIN.json");
} else {
  console.log("Samo ispis razlika (dodaj --primijeni za prepisivanje).");
}
