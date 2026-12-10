// ZEL-WEB-CI-INSTALL-DEPS: the browser's system packages are installed through one script that retries a runner
// whose apt sources lack the Ubuntu archive, and the retry never turns a real failure into a pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
const script = readFileSync(new URL('../../scripts/ci/pw-install-deps.sh', import.meta.url), 'utf8');

const steps = (name) => {
  const out = [];
  let at = 0;
  for (;;) {
    const start = ci.indexOf(`      - name: ${name}\n`, at);
    if (start === -1) return out;
    const next = ci.indexOf('\n      - ', start + 1);
    out.push(ci.slice(start, next === -1 ? undefined : next));
    at = start + 1;
  }
};

test('every cached-browser job installs the system packages through the retrying script', () => {
  const found = steps('Browser system dependencies (browser cached)');
  assert.equal(found.length, 3, 'catalog ui, catalog behaviour and app jobs');
  for (const s of found) {
    assert.match(s, /run: bash scripts\/ci\/pw-install-deps\.sh @ductura\/(catalog|app)$/m);
    assert.doesNotMatch(s, /continue-on-error|\|\| true/);
  }
  assert.doesNotMatch(ci, /exec playwright install-deps/, 'no step calls install-deps around the script');
});

test('the script retries a bounded number of times and fails the step when every try fails', () => {
  assert.match(script, /^set -uo pipefail$/m);
  assert.match(script, /tries="\$\{PW_DEPS_TRIES:-3\}"/);
  assert.match(script, /pnpm --filter "\$filter" exec playwright install-deps chromium/);
  assert.match(script, /exit 0\n/);
  assert.match(script, /::error title=Browser system dependencies::failed after \$tries tries"\nexit 1\n$/);
});

test('the extra apt source is the signed public Ubuntu archive and is added only after a failure', () => {
  assert.match(script, /Signed-By: \/usr\/share\/keyrings\/ubuntu-archive-keyring\.gpg/);
  assert.match(script, /http:\/\/archive\.ubuntu\.com\/ubuntu/);
  assert.doesNotMatch(script, /trusted=yes|allow-insecure|AllowUnauthenticated/i);
  const loop = script.slice(script.indexOf('for try in'));
  assert.ok(loop.indexOf('install-deps chromium') < loop.indexOf('add_ubuntu_archive'), 'first try uses the runner sources');
});

// Runs the real script with stub pnpm, sudo, dpkg, apt-get and sleep first on PATH. The stub pnpm fails until
// call number `passOn` (0 = never passes) and counts its calls.
const run = (passOn) => {
  const dir = mkdtempSync(join(tmpdir(), 'pw-deps-'));
  const bin = join(dir, 'bin');
  const sources = join(dir, 'sources');
  mkdirSync(bin, { recursive: true });
  mkdirSync(sources);
  const stub = (name, body) => writeFileSync(join(bin, name), `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 });
  stub('pnpm', `n=$(( $(cat "${dir}/calls" 2>/dev/null || echo 0) + 1 )); echo $n > "${dir}/calls"; [ ${passOn} -ne 0 ] && [ $n -ge ${passOn} ]`);
  stub('sudo', 'exec "$@"');
  stub('dpkg', 'echo amd64');
  stub('apt-get', 'echo "http://example.invalid stub"');
  stub('sleep', 'exit 0');
  writeFileSync(join(dir, 'os-release'), 'VERSION_CODENAME=stub\n');
  const r = spawnSync('bash', [new URL('../../scripts/ci/pw-install-deps.sh', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), '@ductura/app'], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, PW_DEPS_WAIT: '0', PW_DEPS_SOURCES_DIR: sources, PW_DEPS_OS_RELEASE: join(dir, 'os-release') },
  });
  const calls = Number(readFileSync(join(dir, 'calls'), 'utf8'));
  const added = readdirSync(sources);
  const source = added.length ? readFileSync(join(sources, added[0]), 'utf8') : '';
  rmSync(dir, { recursive: true, force: true });
  return { status: r.status, calls, added, source, out: r.stdout + r.stderr };
};

test('a first-try success adds no apt source', () => {
  const r = run(1);
  assert.equal(r.status, 0, r.out);
  assert.equal(r.calls, 1);
  assert.deepEqual(r.added, []);
});

test('fail, fail, pass ends green after three tries and one added source', () => {
  const r = run(3);
  assert.equal(r.status, 0, r.out);
  assert.equal(r.calls, 3);
  assert.deepEqual(r.added, ['zz-ductura-ubuntu-archive.sources']);
  assert.match(r.source, /Suites: stub stub-updates stub-backports/);
  assert.match(r.out, /installed on try 3 of 3/);
});

test('three failures fail the step after exactly three tries', () => {
  const r = run(0);
  assert.equal(r.status, 1, r.out);
  assert.equal(r.calls, 3);
  assert.match(r.out, /failed after 3 tries/);
});
