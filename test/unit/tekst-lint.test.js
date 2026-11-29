// tekst-lint (WEB-TEKST-LINT): izvlačenje literala, pravila, osnovica i stanje repozitorija.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  extractStrings, lintSource, napraviOsnovicu, noviNalazi, nadiDatoteke, lintRepo, brojPoPravilu,
} from '../../scripts/tekst-lint/lint.mjs';

const root = new URL('../../', import.meta.url).pathname;
const rjecnik = JSON.parse(readFileSync(new URL('../../scripts/tekst-lint/rjecnik.json', import.meta.url), 'utf8'));
const pravila = (src) => lintSource(src, 'x/messages.hr.ts', rjecnik).map((n) => n.pravilo);

test('extractStrings: vrijednosti, ključevi, predlošci, komentari i uvozi', () => {
  const src = [
    'import { a } from "./a";',
    '// "komentar"',
    '/* "blok" */',
    'export const m = {',
    '  "kljuc": "Vrijednost",',
    '  b: `Korak ${n > 1 ? "dva" : "jedan"} od ${z}`,',
    '  c: x ? "da" : "ne",',
    "  d: 'jednostruki \\' znak',",
    '} as const;',
  ].join('\n');
  const s = extractStrings(src);
  assert.deepEqual(s.map((x) => [x.value, x.key, x.line]), [
    ['kljuc', true, 5], ['Vrijednost', false, 5],
    ['dva', false, 6], ['jedan', false, 6], ['Korak \u0001 od \u0001', false, 6],
    ['da', false, 7], ['ne', false, 7], ["jednostruki ' znak", false, 8],
  ]);
});

test('pravilo engleski', () => {
  assert.deepEqual(pravila('export const m = { a: "Save", b: "lorem ipsum", c: "Spremi", d: "Errors", e: "TODO: prevedi" };'),
    ['engleski', 'engleski', 'engleski']);
});

test('pravilo ravni-navodnici', () => {
  assert.deepEqual(pravila("export const m = { a: 'Kaže \"da\"', b: \"Kaže „da”\" };"), ['ravni-navodnici']);
});

test('pravilo tri-tocke', () => {
  assert.deepEqual(pravila('export const m = { a: "Sprema se...", b: "Sprema se…" };'), ['tri-tocke']);
});

test('pravilo razmaci', () => {
  assert.deepEqual(pravila('export const m = { a: "Dva  razmaka", b: "Razmak prije točke .", c: "Dobro: da, ne." };'), ['razmaci', 'razmaci']);
  assert.deepEqual(pravila('export const m = { a: `Korak ${n} od ${m}` };'), []);
});

test('pravilo rjecnik: zabranjena inačica, ne množina kanonskog izraza', () => {
  assert.deepEqual(pravila('export const m = { a: "Moji zadaci", b: "Predavanje rada", c: "Pohrana teksta" };'),
    ['rjecnik:predavanj→predaja', 'rjecnik:pohran→spremi']);
});

test('osnovica: poznati nalaz ne pada, novi i višak padaju, pomak retka ne računa', () => {
  const prije = lintSource('export const m = { a: "Pohrana" };', 'f.ts', rjecnik);
  const osnovica = napraviOsnovicu(prije);
  const poslije = lintSource('\n\nexport const m = { a: "Pohrana" };', 'f.ts', rjecnik);
  assert.deepEqual(noviNalazi(poslije, osnovica), []);
  const visak = lintSource('export const m = { a: "Pohrana", b: "Pohrana", c: "Save" };', 'f.ts', rjecnik);
  assert.deepEqual(noviNalazi(visak, osnovica).map((n) => n.pravilo).sort(), ['engleski', 'rjecnik:pohran→spremi']);
});

test('repozitorij: nalazi sve messages.hr.ts i nema novih nalaza prema osnovici', () => {
  const datoteke = nadiDatoteke(root);
  assert.ok(datoteke.length > 200, `nađeno ${datoteke.length} datoteka`);
  assert.ok(datoteke.every((f) => /^(packages|src)\/.*messages\.hr\.ts$/.test(f)));
  const osnovica = JSON.parse(readFileSync(new URL('../../scripts/tekst-lint/postojece.json', import.meta.url), 'utf8'));
  const nalazi = lintRepo(root, rjecnik);
  assert.deepEqual(noviNalazi(nalazi, osnovica).map((n) => `${n.datoteka}:${n.redak} ${n.pravilo}`), []);
  assert.ok(Object.keys(brojPoPravilu(nalazi)).every((p) => ['engleski', 'ravni-navodnici', 'tri-tocke', 'razmaci', 'rjecnik'].includes(p)));
});

test('cli: izlaz 0 na čistom stanju', () => {
  const ok = spawnSync('node', ['scripts/tekst-lint/cli.mjs'], { cwd: root, encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /nema novih nalaza/);
});
