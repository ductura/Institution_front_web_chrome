// STG-SMOKE: the staging smoke stays read-only, by hand, and out of the other
// passes. Run with pnpm test:helpers (CI job test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseDocument } from 'yaml';

import { requestAllowed, safeLocation, stagingOrigin } from '../../e2e/staging-smoke/write-policy.mjs';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const dir = 'e2e/staging-smoke/';
const smokeFiles = readdirSync(new URL(dir, root)).map((name) => `${dir}${name}`);
const workflowText = read('.github/workflows/staging-smoke.yml');
const configText = read('playwright.staging-smoke.config.ts');

function workflow() {
  const doc = parseDocument(workflowText, { uniqueKeys: true });
  assert.equal(doc.errors.length, 0, doc.errors.map((e) => e.message).join('; '));
  return doc.toJS();
}

test('the workflow runs only by hand', () => {
  const on = workflow().on;
  assert.deepEqual(Object.keys(on), ['workflow_dispatch']);
});

test('the workflow and each job only read the repository', () => {
  const wf = workflow();
  assert.deepEqual(wf.permissions, { contents: 'read' });
  for (const [name, job] of Object.entries(wf.jobs)) {
    if (job.permissions === undefined) continue;
    assert.deepEqual(job.permissions, { contents: 'read' }, name);
  }
});

test('the workflow uploads nothing and keeps no credentials', () => {
  const steps = Object.values(workflow().jobs).flatMap((job) => job.steps);
  for (const step of steps) {
    assert.doesNotMatch(String(step.uses ?? ''), /upload|cache/i, String(step.uses));
    if (String(step.uses ?? '').startsWith('actions/checkout@')) assert.equal(step.with?.['persist-credentials'], false);
  }
  assert.doesNotMatch(workflowText, /\bsecrets\./);
});

test('the staging address comes from the input or a repository variable, through env', () => {
  const smoke = Object.values(workflow().jobs).flatMap((job) => job.steps).find((s) => s.name === 'Smoke');
  assert.equal(smoke.env.STAGING_URL, '${{ inputs.staging_url || vars.STAGING_URL }}');
  for (const step of Object.values(workflow().jobs).flatMap((job) => job.steps))
    assert.doesNotMatch(String(step.run ?? ''), /\$\{\{/, 'no expression inside run');
});

test('no address, password or key is written in the smoke', () => {
  for (const path of [...smokeFiles, 'playwright.staging-smoke.config.ts', '.github/workflows/staging-smoke.yml']) {
    const text = read(path);
    assert.doesNotMatch(text, /https?:\/\/[a-z0-9]/i, `${path}: address`);
    assert.doesNotMatch(text, /\b(password|passwd|lozinka|token|cookie)\s*[:=]/i, `${path}: credential`);
    assert.doesNotMatch(text, /\.(vercel\.app|onrender\.com)\b/i, `${path}: host`);
  }
});

test('the smoke files never match another Playwright pass', () => {
  const defaultMatch = /\.(spec|test)\.[cm]?[jt]sx?$/;
  for (const path of smokeFiles) {
    assert.doesNotMatch(path, defaultMatch, path);
    assert.doesNotMatch(path, /\.sistem\.ts$/, path);
  }
  assert.match(configText, /testDir: '\.\/e2e\/staging-smoke'/);
  assert.match(configText, /testMatch: '\*\*\/\*\.smoke\.ts'/);
});

test('the config keeps no trace, screenshot or video and blocks service workers', () => {
  for (const key of ['trace', 'screenshot', 'video']) assert.match(configText, new RegExp(`${key}: 'off'`), key);
  assert.match(configText, /serviceWorkers: 'block'/);
  assert.doesNotMatch(configText, /'html'/);
});

test('every smoke test runs behind the write guard', () => {
  const specs = smokeFiles.filter((p) => p.endsWith('.smoke.ts'));
  assert.ok(specs.length > 0);
  for (const path of specs) {
    const text = read(path);
    assert.match(text, /guardWrites\(context\)/, path);
    assert.match(text, /\{ auto: true \}/, path);
    assert.match(text, /expectNoWrites\(\)/, path);
  }
  const helper = read(`${dir}staging.ts`);
  assert.match(helper, /context\.route\('\*\*\/\*'/);
  assert.match(helper, /requestAllowed\(/);
  assert.match(helper, /route\.abort\(/);
});

test('the smoke sends no write of its own outside the browser', () => {
  // page.request and the request fixture pass around the route guard, so they may only read.
  for (const path of smokeFiles) {
    const text = read(path);
    assert.doesNotMatch(text, /\.(post|put|patch|delete|fetch)\(/, path);
    assert.doesNotMatch(text, /method:\s*['"](POST|PUT|PATCH|DELETE)/i, path);
  }
});

test('the guard lets reads through and only the provider sign-in button as a write', () => {
  const web = 'https://staging.example.test';
  for (const m of ['GET', 'HEAD', 'OPTIONS', 'get']) assert.equal(requestAllowed(m, `${web}/api/v1/me`, web), true, m);
  assert.equal(requestAllowed('POST', 'https://oidc.example.test/interaction/Ab3_x-9/login', web), true);
  const refused = [
    ['POST', `${web}/api/v1/works`],
    ['POST', `${web}/interaction/abc/login`],
    ['POST', 'https://oidc.example.test/interaction/abc/login?x=1'],
    ['POST', 'http://oidc.example.test/interaction/abc/login'],
    ['POST', 'https://oidc.example.test/interaction/abc/confirm'],
    ['POST', 'https://oidc.example.test/session/end/confirm'],
    ['PUT', 'https://oidc.example.test/interaction/abc/login'],
    ['PATCH', `${web}/api/v1/settings/values`],
    ['DELETE', `${web}/api/v1/works/1`],
    ['POST', 'not a url'],
  ];
  for (const [method, url] of refused) assert.equal(requestAllowed(method, url, web), false, `${method} ${url}`);
});

test('reports carry no query', () => {
  assert.equal(safeLocation('https://a.example.test/api/v1/auth/callback?code=x&state=y'), 'https://a.example.test/api/v1/auth/callback');
});

test('STAGING_URL must be an https staging origin', () => {
  assert.equal(stagingOrigin(' https://staging.example.test/aplikacija '), 'https://staging.example.test');
  for (const bad of [undefined, '', 'nije url', 'http://staging.example.test', 'https://u:p@staging.example.test', 'https://ductura.org', 'https://app.ductura.org', 'https://DUCTURA.ORG.'])
    assert.throws(() => stagingOrigin(bad), String(bad));
});
