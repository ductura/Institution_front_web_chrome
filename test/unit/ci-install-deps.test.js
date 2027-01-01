// ZEL-WEB-CI-INSTALL-DEPS, ZEL-WEB-CI-INSTALL-WITH-DEPS: every step that installs the browsers' system packages
// through apt runs one script that retries a runner whose apt sources lack the Ubuntu archive, and the retry never
// turns a real failure into a pass.
import { channels } from '../../scripts/ci/functional-browsers.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parse } from 'yaml';

const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
const script = readFileSync(new URL('../../scripts/ci/pw-install-deps.sh', import.meta.url), 'utf8');
const scriptPath = new URL('../../scripts/ci/pw-install-deps.sh', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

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

test('Chromium jobs use pinned preinstalled browsers matching the locked Playwright version', () => {
  const jobs = parse(ci).jobs;
  const lock = parse(readFileSync('pnpm-lock.yaml', 'utf8'));
  const versions = Object.keys(lock.packages).filter(k => k.startsWith('@playwright/test@'));
  assert.deepEqual(versions, ['@playwright/test@1.66.1']);
  for (const id of ['app', 'preglednik', 'ui-baselines', 'test']) {
    assert.equal(jobs[id].container.image, 'mcr.microsoft.com/playwright@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199');
    assert.equal(jobs[id].container.options, "--init --shm-size=2g");
    assert.equal(jobs[id].defaults.run.shell, 'bash');
    assert.ok(!jobs[id].steps.some(s => s.id === 'pw-cache' || s.run?.includes('pw-install-deps')));
  }
  assert.equal(steps('Browser system dependencies (browser cached)').length, 0);
  const stack = parse(readFileSync('.github/workflows/sistem.yml', 'utf8')).jobs.sistem;
  for (const name of ['Browser', 'Browser system dependencies (browser cached)']) {
    const step = stack.steps.find(s => s.name === name);
    assert.match(step.run, /^bash scripts\/ci\/pw-install-deps\.sh -/);
    assert.equal(step['continue-on-error'], undefined);
  }
});

test('install only real branded channels actually assigned by Playwright', () => {
  const report = (...names) => ({ suites: [{ suites: [{ specs: [
    { tests: names.map(projectName => ({ projectName })) },
  ] }] }] });
  assert.deepEqual(channels(report('chromium', 'firefox', 'webkit')), []);
  assert.deepEqual(channels(report('chrome', 'chrome')), ['chrome']);
  assert.deepEqual(channels(report('edge')), ['msedge']);
  assert.deepEqual(channels(report('edge', 'chrome')), ['chrome', 'msedge']);
  assert.throws(() => channels(report()), /Empty/);
  assert.throws(() => channels(report(undefined)), /Missing/);
  assert.throws(() => channels({ ...report('edge'), errors: [{}] }), /failed/);
  assert.doesNotMatch(ci, /exec playwright install\b|install --with-deps/);
});

test('the script retries a bounded number of times and fails the step when every try fails', () => {
  assert.match(script, /^set -uo pipefail$/m);
  assert.match(script, /tries="\$\{PW_DEPS_TRIES:-3\}"/);
  assert.match(script, /set -- install-deps chromium/);
  assert.match(script, /pnpm --filter "\$filter" exec playwright "\$@"/);
  assert.match(script, /exit 0\n/);
  assert.match(script, /::error title=Browser system dependencies::failed after \$tries tries"\nexit 1\n$/);
});

test('the extra apt source is the signed public Ubuntu archive and is added only after a failure', () => {
  assert.match(script, /Signed-By: \/usr\/share\/keyrings\/ubuntu-archive-keyring\.gpg/);
  assert.match(script, /http:\/\/archive\.ubuntu\.com\/ubuntu/);
  assert.doesNotMatch(script, /trusted=yes|allow-insecure|AllowUnauthenticated/i);
  const loop = script.slice(script.indexOf('for try in'));
  assert.ok(loop.indexOf('playwright "$@"') < loop.indexOf('add_ubuntu_archive'), 'first try uses the runner sources');
});

// Runs the real script with stub pnpm, sudo, dpkg, apt-get and sleep first on PATH. The stub pnpm fails until
// call number `passOn` (0 = never passes), counts its calls and records its arguments. The temporary directory is
// removed even when the run or a read throws.
const run = (passOn, { args = ['@ductura/app'], osRelease = 'VERSION_CODENAME=stub\n' } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'pw-deps-'));
  try {
    const bin = join(dir, 'bin');
    const sources = join(dir, 'sources');
    mkdirSync(bin, { recursive: true });
    mkdirSync(sources);
    const stub = (name, body) => writeFileSync(join(bin, name), `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 });
    stub('pnpm', `n=$(( $(cat "${dir}/calls" 2>/dev/null || echo 0) + 1 )); echo $n > "${dir}/calls"; echo "$*" >> "${dir}/args"; [ ${passOn} -ne 0 ] && [ $n -ge ${passOn} ]`);
    stub('sudo', 'exec "$@"');
    stub('dpkg', 'echo amd64');
    stub('apt-get', 'echo "http://example.invalid stub"');
    stub('sleep', 'exit 0');
    writeFileSync(join(dir, 'os-release'), osRelease);
    const r = spawnSync('bash', [scriptPath, ...args], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, PW_DEPS_WAIT: '0', PW_DEPS_SOURCES_DIR: sources, PW_DEPS_OS_RELEASE: join(dir, 'os-release') },
    });
    const calls = existsSync(join(dir, 'calls')) ? Number(readFileSync(join(dir, 'calls'), 'utf8')) : 0;
    const pnpmArgs = existsSync(join(dir, 'args')) ? readFileSync(join(dir, 'args'), 'utf8').trim().split('\n') : [];
    const added = readdirSync(sources);
    const source = added.length ? readFileSync(join(sources, added[0]), 'utf8') : '';
    return { status: r.status, calls, pnpmArgs, added, source, out: r.stdout + r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test('native Chromium only skips installation on a successful Playwright dependency probe', () => {
  const ready = run(1, { args: ['-'] });
  assert.equal(ready.status, 0);
  assert.deepEqual(ready.pnpmArgs, ['exec playwright install-deps --dry-run chromium']);
  const missing = run(2, { args: ['-'] });
  assert.equal(missing.status, 0);
  assert.deepEqual(missing.pnpmArgs, [...ready.pnpmArgs, 'exec playwright install-deps chromium']);
  assert.equal(run(0, { args: ['-'] }).status, 1);
});

test('a first-try success adds no apt source', () => {
  const r = run(1);
  assert.equal(r.status, 0, r.out);
  assert.equal(r.calls, 1);
  assert.deepEqual(r.pnpmArgs, ['--filter @ductura/app exec playwright install-deps chromium']);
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

test('install --with-deps passes its arguments through, for a package and for the root package', () => {
  const pkg = run(2, { args: ['@ductura/catalog', 'install', '--with-deps', 'chromium'] });
  assert.equal(pkg.status, 0, pkg.out);
  assert.deepEqual(pkg.pnpmArgs, Array(2).fill('--filter @ductura/catalog exec playwright install --with-deps chromium'));
  const root = run(1, { args: ['-', 'install', '--with-deps', 'chromium', 'firefox', 'webkit'] });
  assert.equal(root.status, 0, root.out);
  assert.deepEqual(root.pnpmArgs, ['exec playwright install --with-deps chromium firefox webkit']);
});

test('an os-release without VERSION_CODENAME adds no source but keeps the remaining tries', () => {
  const pass = run(3, { osRelease: 'NAME=stub\n' });
  assert.equal(pass.status, 0, pass.out);
  assert.equal(pass.calls, 3);
  assert.deepEqual(pass.added, []);
  assert.match(pass.out, /no VERSION_CODENAME/);
  const fail = run(0, { osRelease: 'NAME=stub\n' });
  assert.equal(fail.status, 1, fail.out);
  assert.equal(fail.calls, 3);
  assert.match(fail.out, /failed after 3 tries/);
});

test('root functional jobs cannot restore redundant browser or apt archives', () => {
  const job = parse(ci).jobs.test;
  assert.ok(!job.steps.some(s => s.id === 'apt-cache' || s.name === 'Browser cache'));
  assert.ok(job.steps.some(s => s.run === 'pnpm run test:functional --shard="${{ matrix.shard }}"'));
});
