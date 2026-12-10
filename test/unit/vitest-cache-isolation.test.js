// ZEL-WEB-VITEST-CACHE-ENOENT: Vitest 5 keeps one transformed-module cache for the whole pnpm workspace
// (node_modules/.vitest-cache at the workspace root) and clears it when the lockfile hash it finds next to the
// package differs from the one stored in it. A package with its own install and lockfile always finds another
// hash, so in one `pnpm -r run test` it cleared the cache under the other packages' running tests (ENOENT).
// Every such package must keep its module cache inside its own install.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname } from 'node:path';

const root = new URL('../../', import.meta.url);
const ownLockfiles = execFileSync('git', ['ls-files', '*pnpm-lock.yaml', '*package-lock.json', '*yarn.lock'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && f.includes('/'));

test('the package with its own lockfile is known', () => {
  assert.ok(ownLockfiles.includes('src/client/pnpm-lock.yaml'), ownLockfiles.join(', '));
});

test('every package with its own lockfile keeps its Vitest module cache inside its own install', () => {
  for (const lockfile of ownLockfiles) {
    const dir = dirname(lockfile);
    const pkg = JSON.parse(readFileSync(new URL(`${dir}/package.json`, root), 'utf8'));
    if (!/\bvitest\b/.test(pkg.scripts?.test ?? '')) continue;
    const config = ['vitest.config.ts', 'vitest.config.mts', 'vitest.config.js', 'vitest.config.mjs']
      .map((name) => new URL(`${dir}/${name}`, root))
      .find((url) => existsSync(url));
    assert.ok(config, `${dir} runs vitest and needs a vitest config`);
    const text = readFileSync(config, 'utf8');
    assert.match(text, /fsModuleCachePath:\s*"node_modules\/\.vitest-cache"/, `${dir} shares the workspace module cache`);
    assert.doesNotMatch(text, /fsModuleCache:\s*false/, `${dir} keeps the module cache on`);
  }
});
