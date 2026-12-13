// crta-lint (LINT-BEZ-LIJEVE-CRTE): pravilo bez obojene lijeve crte na karticama i citatima.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  lintCss, procijeni, lintRepo, noviNalazi, provjeriIznimke, zastarjeleIznimke,
} from '../../scripts/crta-lint/lint.mjs';

const root = new URL('../../', import.meta.url).pathname;
const iznimke = JSON.parse(readFileSync(new URL('../../scripts/crta-lint/iznimke.json', import.meta.url), 'utf8'));
const razlozi = (css) => lintCss(css).map((n) => `${n.svojstvo}:${n.razlog}`);

test('obojena lijeva crta pada, i fizička i logička', () => {
  assert.deepEqual(razlozi('.a { border-left: 3px solid var(--accent); }'), ['border-left:obojena']);
  assert.deepEqual(razlozi('.a { border-inline-start: 1px solid #b8962e; }'), ['border-inline-start:obojena']);
  assert.deepEqual(razlozi('.a { border-left: 1px solid var(--cmt); }'), ['border-left:obojena']);
});

test('debela neutralna crta (citat) pada, razdjelnik od 1px ne', () => {
  assert.deepEqual(razlozi('.q { border-left: 2px solid var(--rule); }'), ['border-left:debela']);
  assert.deepEqual(razlozi('.q { border-inline-start: 0.25rem solid var(--rule-2); }'), ['border-inline-start:debela']);
  assert.deepEqual(razlozi('.d { border-left: 1px solid var(--rule); }'), []);
  assert.deepEqual(razlozi('.d { border-inline-start: 1px solid var(--glass-rim); }'), []);
  assert.deepEqual(razlozi('.d { border-inline-start: 0.8px solid var(--line-2); }'), []);
});

test('izostavljena širina je medium (3px) pa pada, a bez stila obruba nema', () => {
  assert.deepEqual(razlozi('.q { border-left: solid var(--rule); }'), ['border-left:debela']);
  assert.deepEqual(razlozi('.q { border-inline-start: solid; }'), ['border-inline-start:debela']);
  assert.deepEqual(razlozi('.q { border-left: var(--rule); }'), []);
});

test('nadjačavanje boje (-color) pada samo ako je obojeno', () => {
  assert.deepEqual(razlozi('.a { border-left-color: var(--ink); }'), ['border-left-color:obojena']);
  assert.deepEqual(razlozi('.a { border-left-color: var(--rule); }'), []);
});

test('uklanjanje crte i druge strane su dopušteni', () => {
  assert.deepEqual(razlozi('.a { border-left: 0; }'), []);
  assert.deepEqual(razlozi('.a { border-left: none; }'), []);
  assert.deepEqual(razlozi('.a { border-inline-start: 0 solid red; }'), []);
  assert.deepEqual(razlozi('.a { border-right: 3px solid red; border-top: 3px solid red; border-left-width: 3px; }'), []);
});

test('komentari se ne čitaju, a broj retka i selektor su točni', () => {
  const css = '/* border-left: 3px solid red; */\n.a {\n  color: red;\n  border-left: 3px solid var(--warn) !important;\n}\n';
  const n = lintCss(css);
  assert.equal(n.length, 1);
  assert.equal(n[0].line, 4);
  assert.equal(n[0].selektor, '.a');
});

test('procijeni: zbijeni zapis s bojom na početku', () => {
  assert.equal(procijeni('short', 'solid 3px red'), 'obojena');
  assert.equal(procijeni('short', '2px dashed currentColor'), 'debela');
  assert.equal(procijeni('short', '1.5px solid currentColor'), null);
});

test('noviNalazi: iznimka vrijedi do svog broja, višak je novi nalaz', () => {
  const n = (d) => ({ datoteka: d, line: 1, svojstvo: 'border-left', vrijednost: '', razlog: 'obojena', selektor: '.a' });
  const ex = [{ datoteka: 'a.css', broj: 1 }];
  assert.equal(noviNalazi([n('a.css')], ex).length, 0);
  assert.equal(noviNalazi([n('a.css'), n('a.css')], ex).length, 1);
  assert.equal(noviNalazi([n('b.css')], ex).length, 1);
  assert.equal(zastarjeleIznimke([], ex).length, 1);
});

test('provjeriIznimke: odbija iznimku bez razloga, s krivom vrstom ili dvostruku', () => {
  const ok = { datoteka: 'a.css', broj: 1, vrsta: 'nije-kartica', razlog: 'Dovoljno dug razlog.' };
  assert.deepEqual(provjeriIznimke([ok]), []);
  assert.equal(provjeriIznimke([{ ...ok, razlog: '' }]).length, 1);
  assert.equal(provjeriIznimke([{ ...ok, vrsta: 'x' }]).length, 1);
  assert.equal(provjeriIznimke([ok, ok]).length, 1);
});

test('stanje repozitorija: iznimke.json je ispravan, bez novih nalaza i bez zastarjelih unosa', () => {
  assert.deepEqual(provjeriIznimke(iznimke), []);
  const nalazi = lintRepo(root);
  assert.deepEqual(noviNalazi(nalazi, iznimke), []);
  assert.deepEqual(zastarjeleIznimke(nalazi, iznimke), [], 'smanji ili ukloni iznimku koja više ne vrijedi');
});

test('cli: izlaz 0 na čistom stanju, a pnpm tekst:lint ga uključuje', () => {
  const r = spawnSync('node', ['scripts/crta-lint/cli.mjs'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts['tekst:lint'], /crta-lint\/cli\.mjs/);
});
