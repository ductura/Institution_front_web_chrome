// SIG-CSP-WEB: scripts/ci/middleware-manifest.mjs, run by CI after the build, fails when the page
// middleware is missing from packages/app's build or its matchers miss a page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { parseDocument } from 'yaml';
import { problemsOf } from '../../scripts/ci/middleware-manifest.mjs';

// The two regexps Next 16.5 compiled from src/middleware.ts's matcher under basePath /aplikacija
// (read from a local `pnpm run build`).
const PAGES = String.raw`^\/aplikacija(?:\/(_next\/data\/[^/]{1,}))?(?:\/((?!api\/|code-run\/|_next\/static\/|favicon\.ico$).*))(\.json|\.rsc|\.segments\/.+\.segment\.rsc)?[\/#\?]?$`;
const BASE = String.raw`^\/aplikacija(?:\/(_next\/data\/[^/]{1,}))?(?:\/(\/?index|\/?index\.json|\/?index(?:\.rsc|\.segments\/.+\.segment\.rsc)))?[\/#\?]?$`;
const manifest = (regexps) => ({ version: 3, middleware: { '/': { matchers: regexps.map((regexp) => ({ regexp })) } } });

test('passes a build whose middleware reaches every page and the bare base', () => {
  assert.deepEqual(problemsOf(manifest([PAGES, BASE])), []);
});

test('fails a build without the middleware', () => {
  assert.deepEqual(problemsOf({ version: 3, middleware: {} }), ['no middleware in the build manifest']);
  assert.deepEqual(problemsOf({}), ['no middleware in the build manifest']);
  assert.deepEqual(problemsOf(manifest([])), ['the middleware has no matchers']);
});

test('fails when the bare base is left out', () => {
  assert.deepEqual(problemsOf(manifest([PAGES])), ['the middleware does not reach /aplikacija']);
});

test('fails when the middleware reaches what has a policy of its own', () => {
  const problems = problemsOf(manifest(['^\/aplikacija(?:\/.*)?$']));
  assert.ok(problems.includes('the middleware reaches /aplikacija/code-run/frame.html, which has a policy of its own'));
  assert.ok(problems.includes('the middleware reaches /aplikacija/api/v1/me, which has a policy of its own'));
});

test('CI runs the check right after the build', () => {
  const ci = parseDocument(readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8')).toJS();
  const steps = Object.values(ci.jobs).find((job) => (job.steps ?? []).some((s) => s.name === 'Build')).steps;
  const build = steps.findIndex((s) => s.name === 'Build');
  assert.equal(steps[build + 1]?.run, 'node scripts/ci/middleware-manifest.mjs');
});

test('the command exits non-zero on a bad build and prints ok on a good one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mw-manifest-'));
  const script = new URL('../../scripts/ci/middleware-manifest.mjs', import.meta.url);
  const run = (content) => {
    const file = join(dir, `${Math.random().toString(36).slice(2)}.json`);
    writeFileSync(file, JSON.stringify(content));
    return spawnSync(process.execPath, [fileURLToPath(script), file], { encoding: 'utf8' });
  };
  const bad = run({ version: 3, middleware: {} });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /no middleware in the build manifest/);
  const good = run(manifest([PAGES, BASE]));
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /middleware-manifest: ok/);
  const missing = spawnSync(process.execPath, [fileURLToPath(script), join(dir, 'missing.json')], { encoding: 'utf8' });
  assert.notEqual(missing.status, 0);
});
