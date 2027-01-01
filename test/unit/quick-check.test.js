import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, inputs, nearbyTests } from '../../scripts/ci/quick-check.mjs';

test('preview handles TSX, module syntax and YAML with duplicate keys', () => {
  assert.deepEqual(check('a.tsx', 'const a = <p>tekst</p>'), []);
  assert.deepEqual(check('a.mts', 'export const ok: boolean = true;'), []);
  assert.ok(check('a.ts', 'const a = ;').length);
  assert.ok(check('a.js', 'function f( {').length);
  assert.ok(check('ci.yml', 'name: a\nname: b').length);
  assert.deepEqual(check('ci.yml', 'on: [push]\njobs: {}'), []);
});

test('paths stay literal even across spaces and newlines', () => {
  const source = ['a b.ts', 'c\nd.cts', 'module.mjs', 'a.tsx', 'c.yaml'];
  assert.deepEqual(inputs([...source, 'image.png', 'docs/snimke/a.ts', '']), source);
});

test('nearby tests are literal, unique and bounded independently of the full suite', () => {
  const paths = ['x.ts', 'x.test.ts', 'y.tsx', 'bad;name.ts'].map(p => 'packages/app/src/' + p);
  assert.deepEqual(nearbyTests(paths, f => f.endsWith('.test.ts')),
    ['./src/x.dom.test.ts', './src/x.test.ts', './src/y.dom.test.ts', './src/y.test.ts']);
  assert.equal(nearbyTests(paths, () => true).length, 4);
  assert.deepEqual(nearbyTests(paths, () => false), []);
});
