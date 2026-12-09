// SIG-TAJNE-WEB: environment files, keys and the Vercel project folder stay
// out of the repository. .gitignore keeps them out of `git add`, and this test
// fails if one is tracked anyway (forced add, or an older commit). Run with
// npm run test:helpers (CI job test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));

/** Template files that document variables without values and may be tracked. */
const ALLOWED = new Set(['.env.example']);

/** Tracked paths that hold, or are named like, secrets. */
export function secretPaths(paths) {
  return paths.filter((path) => {
    const name = path.split('/').pop();
    if (ALLOWED.has(name)) return false;
    return name.startsWith('.env') || /\.(pem|key)$/i.test(name) || path.split('/').includes('.vercel');
  });
}

test('secretPaths names env files, keys and .vercel, but not the example', () => {
  assert.deepEqual(
    secretPaths([
      '.env', '.env.local', 'packages/app/.env.production.local', '.env.example', 'packages/app/.env.example',
      'certs/tls.pem', 'certs/signing.KEY', '.vercel/project.json', 'src/env.ts', 'docs/keys.md', 'src/client/key.ts',
    ]),
    ['.env', '.env.local', 'packages/app/.env.production.local', 'certs/tls.pem', 'certs/signing.KEY', '.vercel/project.json'],
  );
});

test('no env file, key or .vercel folder is tracked', () => {
  const r = spawnSync('git', ['ls-files', '-z'], { cwd: root });
  assert.equal(r.status, 0, `git ls-files: ${r.stderr}`);
  const tracked = String(r.stdout).split('\0').filter(Boolean);
  assert.ok(tracked.length > 0, 'git ls-files listed nothing');
  assert.deepEqual(secretPaths(tracked), []);
});

test('.gitignore ignores env files, keys and .vercel but keeps the example', () => {
  const lines = readFileSync(join(root, '.gitignore'), 'utf8').split(/\r?\n/).map((l) => l.trim());
  for (const rule of ['.env*', '!.env.example', '.vercel/', '*.pem', '*.key']) {
    assert.ok(lines.includes(rule), `.gitignore lacks ${rule}`);
  }
});

test('git itself ignores a local env file and keeps the example', () => {
  const r = spawnSync('git', ['check-ignore', '--no-index', '-v', '.env.local', '.vercel/project.json', 'certs/tls.pem'], { cwd: root });
  assert.equal(r.status, 0, `git check-ignore: ${r.stderr}`);
  const kept = spawnSync('git', ['check-ignore', '--no-index', '.env.example'], { cwd: root });
  assert.equal(kept.status, 1, '.env.example must not be ignored');
});
