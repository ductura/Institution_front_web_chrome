// STG-SMOKE: the staging smoke stays read-only, by hand, and out of the other
// passes. Run with pnpm test:helpers (CI job test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseDocument } from 'yaml';

import { LOGOUT_PATH, READ_POSTS, requestAllowed, safeLocation, stagingOrigin } from '../../e2e/staging-smoke/write-policy.mjs';
import { replayViewKind, studentReplayPath, studentReplayWork } from '../../e2e/staging-smoke/student-replay-work.mjs';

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
});

test('the staging address comes only from the secret STAGING_URL, through env', () => {
  // Masked in the public log; never an input or a repository variable.
  assert.equal(workflow().on.workflow_dispatch, null);
  assert.doesNotMatch(workflowText, /\b(inputs|vars)\./);
  assert.deepEqual(workflowText.match(/\bsecrets\.[A-Za-z_]+/g), ['secrets.STAGING_URL']);
  const smoke = Object.values(workflow().jobs).flatMap((job) => job.steps).find((s) => s.name === 'Smoke');
  assert.equal(smoke.env.STAGING_URL, '${{ secrets.STAGING_URL }}');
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
    // The one write the smoke sends itself is the sign-out in staging.ts, to the logout route only.
    const writes = text.match(/method:\s*['"](POST|PUT|PATCH|DELETE)/gi) ?? [];
    assert.equal(writes.length, path.endsWith('/staging.ts') ? 1 : 0, path);
  }
  const helpers = read('e2e/staging-smoke/staging.ts');
  const start = helpers.indexOf('export async function signOut(');
  assert.ok(start !== -1, 'signOut exists');
  const signOut = helpers.slice(start);
  assert.match(signOut, /fetch\(path, \{ method: 'POST', credentials: 'same-origin', redirect: 'manual' \}\)/);
  assert.match(signOut, /\}, LOGOUT_PATH\);/);
  assert.ok(helpers.indexOf("method: 'POST'") > start, 'the POST is inside signOut');
});

test('every signed-in test signs out in afterEach, so it runs when the test fails too', () => {
  const spec = read('e2e/staging-smoke/staging.smoke.ts');
  assert.match(spec, /test\.afterEach\(async \(\{ page \}\) => \{\s*await signOut\(page\);\s*\}\);/);
  const describe = spec.indexOf("test.describe('signed in'");
  const afterEach = spec.indexOf('test.afterEach(');
  assert.ok(describe !== -1 && afterEach > describe, 'afterEach is inside the signed-in describe');
  const signIns = [...spec.matchAll(/await signIn\(/g)].map((m) => m.index);
  assert.ok(signIns.length > 0 && signIns.every((i) => i > afterEach), 'every signIn is under that afterEach');
});

test('the guard lets reads through and, as writes, only the provider sign-in button and the web sign-out', () => {
  const web = 'https://staging.example.test';
  for (const m of ['GET', 'HEAD', 'OPTIONS', 'get']) assert.equal(requestAllowed(m, `${web}/api/v1/me`, web), true, m);
  assert.equal(LOGOUT_PATH, '/api/v1/auth/logout');
  assert.equal(requestAllowed('POST', 'https://oidc.example.test/interaction/Ab3_x-9/login', web), true);
  assert.equal(requestAllowed('POST', `${web}/api/v1/auth/logout`, web), true);
  assert.deepEqual(READ_POSTS, ['/api/v1/teacher/assignment-submissions', '/api/v1/teacher/assignment-submissions-v2']);
  for (const path of READ_POSTS) assert.equal(requestAllowed('POST', web + path, web), true, path);
  const refused = [
    ...READ_POSTS.flatMap((path) => [
      ['PUT', web + path],
      ['POST', `${web}${path}/`],
      ['POST', `${web}${path}?x=1`],
      ['POST', `https://oidc.example.test${path}`],
      ['POST', `http://staging.example.test${path}`],
    ]),
    ['POST', `${web}/api/v1/works`],
    ['POST', `${web}/interaction/abc/login`],
    ['POST', 'https://oidc.example.test/interaction/abc/login?x=1'],
    ['POST', 'http://oidc.example.test/interaction/abc/login'],
    ['POST', 'https://oidc.example.test/interaction/abc/confirm'],
    ['POST', 'https://oidc.example.test/session/end/confirm'],
    ['POST', `${web}/api/v1/auth/logout-all`],
    ['POST', `${web}/api/v1/auth/logout?x=1`],
    ['POST', `${web}/api/v1/auth/logout/`],
    ['POST', 'https://oidc.example.test/api/v1/auth/logout'],
    ['POST', 'http://staging.example.test/api/v1/auth/logout'],
    ['PUT', `${web}/api/v1/auth/logout`],
    ['DELETE', `${web}/api/v1/auth/logout`],
    ['PUT', 'https://oidc.example.test/interaction/abc/login'],
    ['PATCH', `${web}/api/v1/settings/values`],
    ['DELETE', `${web}/api/v1/works/1`],
    ['POST', 'not a url'],
  ];
  for (const [method, url] of refused) assert.equal(requestAllowed(method, url, web), false, `${method} ${url}`);
});

test('reports carry neither an address nor a query', () => {
  const web = 'https://staging.example.test';
  assert.equal(safeLocation(`${web}/api/v1/auth/callback?code=x&state=y`, web), '[staging]/api/v1/auth/callback');
  assert.equal(safeLocation('https://oidc.example.test/interaction/abc?x=1', web), '[drugo podrijetlo]/interaction/abc');
  assert.equal(safeLocation('not a url', web), '(neispravan URL)');
});

test('only the verified demo student replay scope permits the three exact POST reads of that work', () => {
  const web = 'https://staging.example.test';
  const selected = 'ogledni-rad';
  const replay = '/api/v1/evidence/replay';
  const summary = '/api/v1/process-summary';
  for (const [path, body] of [
    [replay, JSON.stringify({ documentId: selected, from: 0 })],
    [summary, JSON.stringify({ documentId: selected })],
    ['/api/v1/comments/list', JSON.stringify({ documentId: selected })],
  ]) {
    assert.equal(requestAllowed('POST', web + path, web), false, 'default or teacher guard');
    assert.equal(requestAllowed('POST', web + path, web, selected, body), true);
    assert.equal(requestAllowed('POST', web + path, web, 'drugi-rad', body), false);
    assert.equal(requestAllowed('POST', web + path, web, selected, null), false);
    assert.equal(requestAllowed('POST', web + path, web, selected, '['), false);
    assert.equal(requestAllowed('PUT', web + path, web, selected, body), false);
    for (const address of [`${web}${path}/`, `${web}${path}?`, `${web}${path}?a=1`, `https://oidc.example.test${path}`, `http://staging.example.test${path}`]) {
      assert.equal(requestAllowed('POST', address, web, selected, body), false);
    }
  }
  assert.equal(requestAllowed('POST', `${web}${summary}/details`, web, selected, JSON.stringify({ documentId: selected })), false);
  const spec = read(`${dir}staging.smoke.ts`);
  assert.equal([...spec.matchAll(/guard\.allowStudentReplay\(/g)].length, 1);
  assert.match(spec, /await signIn\(page, 'demo-student'\);\s*await expectSession\(page, 'student', true\);[\s\S]*?guard\.allowStudentReplay\(work\.documentId\)/);
});

test('only an existing, unambiguous text work with unchanged notice can seed the replay', () => {
  const first = '00000000-0000-4000-8000-000000000001';
  const second = '00000000-0000-4000-8000-000000000002';
  const ongoing = { assignmentId: first, workId: 'rad-u-tijeku', revision: 1, noticeChangedSinceSeen: false, state: 'in_progress', submittedAt: null };
  const submitted = { ...ongoing, assignmentId: second, workId: 'predani-rad', state: 'submitted', submittedAt: '2026-12-20T11:00:00.000Z' };
  assert.deepEqual(studentReplayWork({ works: [submitted, ongoing] }), { assignmentId: first, documentId: ongoing.workId });
  assert.deepEqual(studentReplayWork({ works: [submitted] }), { assignmentId: second, documentId: submitted.workId });
  assert.deepEqual(studentReplayWork({ works: [{ ...ongoing, documentKind: 'text', workKind: 'text' }] }), { assignmentId: first, documentId: ongoing.workId });
  assert.equal(studentReplayWork({ works: [ongoing, { ...ongoing, workId: 'drugi-rad' }] }), null);
  for (const change of [
    { assignmentId: 'not-an-id' }, { assignmentId: `${first}\n` }, { workId: '' }, { revision: -1 },
    { noticeChangedSinceSeen: true }, { noticeChangedSinceSeen: undefined }, { documentKind: 'slides' },
    { documentKind: 'text', workKind: 'spreadsheet' }, { state: 'not_started' }, { submittedAt: submitted.submittedAt },
  ]) assert.equal(studentReplayWork({ works: [{ ...ongoing, ...change }] }), null);
  assert.deepEqual(studentReplayWork({ works: [{ ...ongoing, revision: 0 }, submitted] }), { assignmentId: second, documentId: submitted.workId });
  assert.deepEqual(studentReplayWork({ works: [{ ...ongoing, revision: 0 }] }), { assignmentId: first, documentId: ongoing.workId });
  assert.equal(studentReplayWork({ works: [] }), null);
  assert.throws(() => studentReplayWork(null), /neočekivan oblik/);
  assert.equal(studentReplayPath(first, '/aplikacija'), `/aplikacija/student/radni-prostor/${first}/reprodukcija`);
  assert.throws(() => studentReplayPath(`${first}/urednik`, '/aplikacija'), /Neispravan identifikator/);
});

test('the replay response distinguishes the checked empty view from a record with sessions', () => {
  const replayFormat = 'ductus-evidence-replay-v1';
  assert.equal(replayViewKind({ replayFormat, segmentCount: 0 }), 'empty');
  assert.equal(replayViewKind({ replayFormat, segmentCount: 1 }), 'sessions');
  for (const body of [null, { segmentCount: 0 }, { replayFormat, segmentCount: -1 }, { replayFormat, segmentCount: '0' }]) {
    assert.throws(() => replayViewKind(body), /neočekivan odgovor/);
  }
});

test('a failed request is reported by its path, never by its address', () => {
  assert.match(read(`${dir}staging.ts`), /safeLocation\(message\.location\(\)\.url, webOrigin\)/);
});

test('Vercel is asked to leave its toolbar out; no console error is ignored for it', () => {
  assert.match(configText, /extraHTTPHeaders: \{ 'x-vercel-skip-toolbar': '1' \}/);
  for (const path of smokeFiles) assert.doesNotMatch(read(path), /vercel\.live|style-src/, path);
});

test('STAGING_URL must be a bare https staging origin', () => {
  assert.equal(stagingOrigin('https://staging.example.test'), 'https://staging.example.test');
  // Only the bare origin: the value GitHub masks must cover the whole origin a report could print.
  for (const bad of [' https://staging.example.test ', 'https://staging.example.test/', 'https://staging.example.test/aplikacija', undefined, '', 'nije url', 'http://staging.example.test', 'https://u:p@staging.example.test', 'https://ductura.org', 'https://app.ductura.org', 'https://DUCTURA.ORG.'])
    assert.throws(() => stagingOrigin(bad), String(bad));
});

test('student replay accepts only list with the selected id, never a comment mutation', () => {
  const web = 'https://staging.example.test';
  const base = web + '/api/v1/comments/';
  const selected = 'ogledni-rad';
  const body = JSON.stringify({ documentId: selected });
  for (const action of ['create', 'reply', 'resolve', 'reopen', 'delete', 'create/../list', 'list#fragment']) {
    assert.equal(requestAllowed('POST', base + action, web, selected, body), false);
  }
  for (const extra of ['{}', 'null', '{"documentId":"other","documentId":"ogledni-rad"}',
    JSON.stringify({ documentId: selected, body: 'x' })]) {
    assert.equal(requestAllowed('POST', base + 'list', web, selected, extra), false);
  }
  assert.equal(requestAllowed('POST', base + 'list', web, '', '{"documentId":""}'), false);
});
