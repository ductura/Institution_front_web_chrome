import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const { parsirajArgumente, okvirEkrana, sazetak, prikaziZaSnimanje, SIRINE, ULOGA_PO_PUTU } = createRequire(import.meta.url)('../../scripts/dizajn-dokaz.cjs');
const izvor = readFileSync(new URL('../../packages/app/src/host/ljuska-po-ekranu.ts', import.meta.url), 'utf8');

test('širine su 1440, 1250, 1050 i 400', () => assert.deepEqual(SIRINE, [1440, 1250, 1050, 400]));

test('zadani ekrani pokrivaju oba okvira ljuske', () => {
  const { opcije } = parsirajArgumente([]);
  assert.deepEqual(new Set(opcije.ekrani.map((e) => okvirEkrana(izvor, e))), new Set(['side', 'none']));
});

test('okvir ekrana s parametrom i nepoznatog puta', () => {
  assert.equal(okvirEkrana(izvor, '/student/moji-kolegiji/abc-1'), 'side');
  assert.equal(okvirEkrana(izvor, '/nastavnik/rad/42'), 'none');
  assert.equal(okvirEkrana(izvor, '/ne-postoji'), '?');
});

test('loši argumenti se odbijaju', () => {
  assert.ok(parsirajArgumente(['--ekrani', 'student']).greska);
  assert.ok(parsirajArgumente(['--teme', 'plava']).greska);
  assert.ok(parsirajArgumente(['--nesto', 'x']).greska);
  assert.ok(parsirajArgumente(['--url']).greska);
});

test('sažetak je jedan redak i PAD kad ima nalaza', () => {
  const ok = sazetak({ snimke: 8, axe: 0, okviri: ['side', 'none'], pogreske: 0, izlaz: 'x' });
  assert.ok(!ok.includes('\n') && ok.startsWith('DIZAJN-DOKAZ OK'));
  assert.ok(sazetak({ snimke: 8, axe: 2, okviri: ['side'], pogreske: 0, izlaz: 'x' }).includes('PAD'));
});

test('uloga sesije po putu: admin i operater također imaju sesiju', () => {
  assert.equal(ULOGA_PO_PUTU('/ustanova/otvoreni-kolegiji'), 'institution_admin');
  assert.equal(ULOGA_PO_PUTU('/operater/mjerila-pilota'), 'operator');
  assert.equal(ULOGA_PO_PUTU('/operater/alati'), 'network_engineer');
  assert.equal(ULOGA_PO_PUTU('/prijava'), null);
});

test("mobile capture mode is optional and rejects unknown values", () => {
  assert.equal(parsirajArgumente([]).opcije.mobilni, "sirina");
  assert.equal(parsirajArgumente(["--mobilni", "sirina"]).opcije.mobilni, "sirina");
  assert.equal(parsirajArgumente(["--mobilni", "dodir"]).opcije.mobilni, "dodir");
  assert.ok(parsirajArgumente(["--mobilni", "desktop"]).greska);
  assert.ok(parsirajArgumente(["--mobilni"]).greska);
});

test("width-only capture preserves the original context at every reference width", () => {
  assert.deepEqual(prikaziZaSnimanje("sirina"), SIRINE.map((sirina) => ({
    sirina, oznaka: "", context: { viewport: { width: sirina, height: 900 } },
  })));
});

test("touch capture retains desktop contexts and adds the 400 and 320 px mobile contexts", () => {
  const ordinary = prikaziZaSnimanje("sirina");
  const touch = prikaziZaSnimanje("dodir");
  assert.deepEqual(touch.slice(0, 3), ordinary.slice(0, 3));
  assert.deepEqual(touch.slice(3), [
    { sirina: 400, oznaka: "-dodir", context: { viewport: { width: 400, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
    { sirina: 320, oznaka: "-dodir", context: { viewport: { width: 320, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  ]);
  assert.deepEqual(prikaziZaSnimanje("sirina"), ordinary, "opt-in mode never mutates the default widths");
});
