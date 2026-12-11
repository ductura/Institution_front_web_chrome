// CD-STAGING-AUTO: after a merge into main the staging gets exactly the head
// whose ci-ok is green; never production, never a migration, seed or reset.
// The gate and deploy scripts of .github/workflows/deploy-staging.yml run here
// against a fake `gh` and a fake `curl`. Run with pnpm test:helpers (CI job test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseDocument } from 'yaml';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const workflowText = read('.github/workflows/deploy-staging.yml');

function parse(text) {
  const doc = parseDocument(text, { uniqueKeys: true });
  assert.equal(doc.errors.length, 0, doc.errors.map((e) => e.message).join('; '));
  return doc.toJS();
}
const wf = parse(workflowText);
const stepRun = (job, marker) => wf.jobs[job].steps.find((s) => String(s.run ?? '').includes(`# ${marker}:begin`)).run;
const gateScript = stepRun('gate', 'gate');
const deployScript = stepRun('deploy', 'deploy');

const SHA = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const HOST = 'staging.primjer-izmisljeni.test';

// Fake gh: `gh api <path> [--jq .object.sha]`. Fake curl: the Vercel API and
// the health check. Both log each call as one JSON line.
const FAKE_GH = `#!/usr/bin/env node
const fs = require('fs');
const f = JSON.parse(fs.readFileSync(process.env.FAKE, 'utf8'));
const path = process.argv[3];
fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ tool: 'gh', args: process.argv.slice(2) }) + '\\n');
if (path.includes('/check-runs')) process.stdout.write(JSON.stringify(f.checkRuns));
else if (path.endsWith('/git/ref/heads/main')) process.stdout.write(f.head + '\\n');
else process.exit(9);
`;
const FAKE_CURL = `#!/usr/bin/env node
const fs = require('fs');
const f = JSON.parse(fs.readFileSync(process.env.FAKE, 'utf8'));
const args = process.argv.slice(2);
const url = args[args.length - 1];
const at = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const method = at('-X') ?? 'GET';
const data = at('--data');
fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ tool: 'curl', method, url, data }) + '\\n');
const counter = (name) => {
  const file = process.env.FAKE_LOG + '.' + name;
  const n = fs.existsSync(file) ? Number(fs.readFileSync(file, 'utf8')) : 0;
  fs.writeFileSync(file, String(n + 1));
  return n;
};
if (!url.startsWith('https://api.vercel.com/')) {
  const codes = f.health ?? ['200'];
  process.stdout.write(codes[Math.min(counter('health'), codes.length - 1)]);
  process.exit(0);
}
const path = new URL(url).pathname;
let r;
if (method === 'GET' && path.startsWith('/v9/projects/')) r = f.project ?? { code: 200, body: { name: 'izmisljeni-projekt' } };
else if (method === 'POST' && path === '/v13/deployments') r = f.create ?? { code: 200, body: { id: 'dpl_Izmisljeni1', url: 'izmisljeni.example.test' } };
else if (method === 'GET' && path.startsWith('/v13/deployments/')) {
  const polls = f.polls ?? [{ readyState: 'READY', meta: { githubCommitSha: f.sha } }];
  r = { code: 200, body: polls[Math.min(counter('poll'), polls.length - 1)] };
} else if (method === 'POST' && path.endsWith('/aliases')) r = f.alias ?? { code: 200, body: { alias: 'x' } };
else if (method === 'GET' && path.startsWith('/v4/aliases/')) r = { code: 200, body: { deploymentId: f.aliasedId ?? 'dpl_Izmisljeni1' } };
else if (method === 'PATCH' && path.endsWith('/cancel')) r = f.cancel ?? { code: 200, body: { readyState: 'CANCELED' } };
else if (method === 'DELETE' && path.startsWith('/v13/deployments/')) r = f.del ?? { code: 200, body: { state: 'DELETED' } };
else process.exit(7);
process.stdout.write(JSON.stringify(r.body) + '\\n' + r.code);
`;

function harness(fake) {
  const dir = mkdtempSync(join(tmpdir(), 'deploy-staging-'));
  for (const [name, text] of [['gh', FAKE_GH], ['curl', FAKE_CURL]]) {
    writeFileSync(join(dir, name), text);
    chmodSync(join(dir, name), 0o755);
  }
  writeFileSync(join(dir, 'fake.json'), JSON.stringify(fake));
  writeFileSync(join(dir, 'out'), '');
  return dir;
}

function runScript(script, fake, env) {
  const dir = harness(fake);
  try {
    const r = spawnSync('bash', ['-c', script], {
      env: {
        PATH: `${dir}:${process.env.PATH}`,
        FAKE: join(dir, 'fake.json'),
        FAKE_LOG: join(dir, 'log'),
        GITHUB_OUTPUT: join(dir, 'out'),
        ...env,
      },
      encoding: 'utf8',
    });
    const log = existsSync(join(dir, 'log'))
      ? readFileSync(join(dir, 'log'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))
      : [];
    const outputs = Object.fromEntries(
      readFileSync(join(dir, 'out'), 'utf8').trim().split('\n').filter(Boolean).map((l) => l.split('=')),
    );
    return { code: r.status, out: r.stdout + r.stderr, log, outputs };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ---------- gate ----------

const ciOk = (id, status, conclusion, slug = 'github-actions') => ({ id, name: 'ci-ok', status, conclusion, app: { slug } });
const gate = (runs, { head = SHA, sha = SHA } = {}) =>
  runScript(gateScript, { checkRuns: { total_count: runs.length, check_runs: runs }, head }, { REPO: 'ductura/x', SHA: sha });

test('gate: a green ci-ok on the main head deploys exactly that SHA', () => {
  const r = gate([ciOk(1, 'completed', 'success')]);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.outputs.deploy, 'true');
  assert.equal(r.outputs.sha, SHA);
  assert.match(r.log[0].args[1], new RegExp(`commits/${SHA}/check-runs\\?check_name=ci-ok`));
});

for (const [name, runs] of [
  ['a failed ci-ok', [ciOk(1, 'completed', 'failure')]],
  ['a cancelled ci-ok', [ciOk(1, 'completed', 'cancelled')]],
  ['a ci-ok still running', [ciOk(1, 'in_progress', null)]],
  ['a re-run that failed after a green ci-ok', [ciOk(1, 'completed', 'success'), ciOk(2, 'completed', 'failure')]],
]) {
  test(`gate: ${name} deploys nothing`, () => {
    const r = gate(runs);
    assert.equal(r.code, 0, r.out);
    assert.equal(r.outputs.deploy, 'false');
    assert.equal(r.outputs.sha, undefined);
    assert.match(r.out, /staging is not updated/);
  });
}

test('gate: the newest ci-ok decides, also when the API lists it first', () => {
  const r = gate([ciOk(9, 'completed', 'success'), ciOk(3, 'completed', 'failure')]);
  assert.equal(r.outputs.deploy, 'true', r.out);
});

for (const [name, runs] of [
  ['no ci-ok at all', []],
  ['a green ci-ok from another app only', [ciOk(1, 'completed', 'success', 'imposter')]],
]) {
  test(`gate: ${name} fails`, () => {
    const r = gate(runs);
    assert.notEqual(r.code, 0);
    assert.equal(r.outputs.deploy, 'false');
    assert.match(r.out, /no ci-ok check/);
  });
}

test('gate: a SHA that is no longer the main head deploys nothing', () => {
  const r = gate([ciOk(1, 'completed', 'success')], { head: OTHER });
  assert.equal(r.code, 0, r.out);
  assert.equal(r.outputs.deploy, 'false');
  assert.match(r.out, /no longer the head of main/);
});

test('gate: a value that is not a full SHA fails before any API call', () => {
  for (const sha of ['', 'main', SHA.slice(1), `${SHA}; rm -rf /`, SHA.toUpperCase()]) {
    const r = gate([ciOk(1, 'completed', 'success')], { sha });
    assert.notEqual(r.code, 0, sha);
    assert.equal(r.log.length, 0, sha);
    assert.notEqual(r.outputs.deploy, 'true');
  }
});

// ---------- deploy ----------

const deployEnv = (over = {}) => ({
  REPO: 'ductura/x',
  REPO_ID: '123456',
  SHA,
  STAGING_URL: `https://${HOST}`,
  VERCEL_TOKEN: 'izmisljeni-token',
  VERCEL_ORG_ID: 'team_Izmisljeni',
  VERCEL_PROJECT_ID: 'prj_Izmisljeni',
  POLL_SECONDS: '0',
  POLL_LIMIT: '5',
  ...over,
});
const deploy = (fake = {}, env = {}) => runScript(deployScript, { sha: SHA, head: SHA, ...fake }, deployEnv(env));
const vercelCalls = (r) => r.log.filter((c) => c.tool === 'curl' && c.url.startsWith('https://api.vercel.com/'));
const aliasCalls = (r) => vercelCalls(r).filter((c) => c.method === 'POST' && c.url.includes('/aliases'));
const cancelCalls = (r) => vercelCalls(r).filter((c) => c.method === 'PATCH' && c.url.includes('/v12/deployments/dpl_Izmisljeni1/cancel'));
const deleteCalls = (r) => vercelCalls(r).filter((c) => c.method === 'DELETE' && c.url.includes('/v13/deployments/dpl_Izmisljeni1'));

test('deploy: builds the exact commit as a preview, points the staging host at it, checks health', () => {
  const r = deploy({ polls: [{ readyState: 'QUEUED' }, { readyState: 'BUILDING' }, { readyState: 'READY', meta: { githubCommitSha: SHA } }] });
  assert.equal(r.code, 0, r.out);
  const create = vercelCalls(r).find((c) => c.method === 'POST' && c.url.includes('/v13/deployments'));
  const body = JSON.parse(create.data);
  assert.deepEqual(body, {
    name: 'izmisljeni-projekt',
    project: 'prj_Izmisljeni',
    gitSource: { type: 'github', repoId: 123456, ref: 'main', sha: SHA },
  });
  assert.equal(body.target, undefined, 'never production');
  assert.deepEqual(JSON.parse(aliasCalls(r)[0].data), { alias: HOST });
  assert.ok(vercelCalls(r).some((c) => c.method === 'GET' && c.url.includes(`/v4/aliases/${HOST}`)), 'alias is read back');
  assert.equal(cancelCalls(r).length + deleteCalls(r).length, 0, 'a good build is kept');
  assert.ok(r.log.some((c) => c.tool === 'curl' && c.url === `https://${HOST}/api/v1/health`));
  for (const c of vercelCalls(r)) assert.match(c.url, /[?&]teamId=team_Izmisljeni$/);
  assert.match(r.out, new RegExp(`staging runs ${SHA}`));
});

test('deploy: the log prints no address and no token', () => {
  const r = deploy({ create: { code: 403, body: { error: { code: 'forbidden', message: `nema pristupa ${HOST}` } } } });
  assert.notEqual(r.code, 0);
  assert.match(r.out, /HTTP 403 forbidden/);
  for (const secret of [HOST, 'izmisljeni-token', 'izmisljeni.example.test']) assert.ok(!r.out.includes(secret) || r.out.includes(`::add-mask::${secret}`), secret);
  assert.doesNotMatch(r.out.replace(/::add-mask::\S+/g, ''), /https?:\/\/(?!api\.vercel\.com)/);
});

test('deploy: a personal Vercel account sends no teamId', () => {
  const r = deploy({}, { VERCEL_ORG_ID: 'IzmisljeniKorisnik' });
  assert.equal(r.code, 0, r.out);
  for (const c of vercelCalls(r)) assert.doesNotMatch(c.url, /teamId/);
});

for (const url of [
  'https://ductura.org',
  'https://www.ductura.org',
  'https://staging.ductura.org',
  `http://${HOST}`,
  `https://${HOST}/`,
  `https://${HOST}/aplikacija`,
  `https://${HOST}:8443`,
  `https://user:pw@${HOST}`,
  ` https://${HOST}`,
  'https://Staging.Primjer.test',
]) {
  test(`deploy: STAGING_URL ${JSON.stringify(url)} is refused before any call`, () => {
    const r = deploy({}, { STAGING_URL: url });
    assert.notEqual(r.code, 0);
    assert.equal(r.log.length, 0);
  });
}

for (const name of ['VERCEL_TOKEN', 'VERCEL_ORG_ID', 'VERCEL_PROJECT_ID', 'STAGING_URL']) {
  test(`deploy: a missing ${name} fails before any call`, () => {
    const r = deploy({}, { [name]: '' });
    assert.notEqual(r.code, 0);
    assert.match(r.out, new RegExp(`secret ${name} is not set`));
    assert.equal(r.log.length, 0);
  });
}

for (const [name, polls, discarded] of [
  ['a failed build', [{ readyState: 'BUILDING' }, { readyState: 'ERROR' }], false],
  ['a cancelled build', [{ readyState: 'CANCELED' }], false],
  ['a build that never finishes', [{ readyState: 'BUILDING' }], true],
  ['a build of another commit', [{ readyState: 'READY', meta: { githubCommitSha: OTHER } }], true],
  ['a build without a commit', [{ readyState: 'READY', meta: {} }], true],
]) {
  test(`deploy: ${name} fails, leaves the staging host alone${discarded ? ' and discards the build' : ''}`, () => {
    const r = deploy({ polls });
    assert.notEqual(r.code, 0);
    assert.equal(aliasCalls(r).length, 0);
    assert.equal(cancelCalls(r).length, discarded ? 1 : 0);
  });
}

test('deploy: a built deployment that cannot be cancelled is deleted', () => {
  const r = deploy({ polls: [{ readyState: 'READY', meta: { githubCommitSha: OTHER } }], cancel: { code: 400, body: { error: { code: 'bad_request' } } } });
  assert.notEqual(r.code, 0);
  assert.equal(cancelCalls(r).length, 1);
  assert.equal(deleteCalls(r).length, 1);
  assert.match(r.out, /Vercel built another commit/);
});

test('deploy: a deployment that can be neither cancelled nor deleted still fails, with a warning', () => {
  const r = deploy({ create: { code: 200, body: { id: 'dpl_Izmisljeni1', target: 'production' } }, cancel: { code: 500, body: {} }, del: { code: 500, body: {} } });
  assert.notEqual(r.code, 0);
  assert.match(r.out, /could not cancel or delete the deployment/);
  assert.match(r.out, /not a preview/);
});

test('deploy: a staging host that does not point at the new build fails before the health check', () => {
  const r = deploy({ aliasedId: 'dpl_Drugi' });
  assert.notEqual(r.code, 0);
  assert.match(r.out, /does not point at the new build/);
  assert.ok(!r.log.some((c) => c.tool === 'curl' && c.url.endsWith('/api/v1/health')));
});

test('deploy: a production deployment is refused', () => {
  const r = deploy({ create: { code: 200, body: { id: 'dpl_Izmisljeni1', target: 'production' } } });
  assert.notEqual(r.code, 0);
  assert.match(r.out, /not a preview/);
  assert.equal(aliasCalls(r).length, 0);
  assert.equal(cancelCalls(r).length, 1, 'the production deployment is cancelled');
  assert.ok(!vercelCalls(r).some((c) => c.method === 'GET' && c.url.includes('/v13/deployments/')), 'no polling after the refusal');
});

test('deploy: a newer main head keeps the staging host on it', () => {
  const r = deploy({ head: OTHER });
  assert.equal(r.code, 0, r.out);
  assert.equal(aliasCalls(r).length, 0);
  assert.match(r.out, /no longer the head of main/);
});

test('deploy: a failing health check fails the run', () => {
  const r = deploy({ health: ['502'] });
  assert.notEqual(r.code, 0);
  assert.match(r.out, /health check answered 502/);
});

test('deploy: the health check waits for the new build to answer', () => {
  const r = deploy({ health: ['000', '503', '200'] });
  assert.equal(r.code, 0, r.out);
});

// ---------- the workflow ----------

test('runs after CI on main ends, and by hand without inputs; never on a pull request or push', () => {
  assert.deepEqual(Object.keys(wf.on).sort(), ['workflow_dispatch', 'workflow_run']);
  assert.deepEqual(wf.on.workflow_run, { workflows: ['CI'], types: ['completed'], branches: ['main'] });
  assert.equal(wf.on.workflow_dispatch, null);
});

test('the workflow it waits for is ci.yml, named CI, with the job ci-ok', () => {
  const ci = parse(read('.github/workflows/ci.yml'));
  assert.equal(ci.name, 'CI');
  assert.equal(ci.jobs['ci-ok'].name, 'ci-ok');
  const cond = wf.jobs.gate.if.replace(/\s+/g, ' ');
  for (const part of [
    "github.event.workflow_run.event == 'push'",
    "github.event.workflow_run.head_branch == 'main'",
    "github.event.workflow_run.path == '.github/workflows/ci.yml'",
    'github.event.workflow_run.head_repository.full_name == github.repository',
    "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",
  ])
    assert.ok(cond.includes(part), part);
});

test('deploy needs the gate, runs only on its yes, in the environment staging', () => {
  const job = wf.jobs.deploy;
  assert.equal(job.needs, 'gate');
  assert.equal(job.if, "${{ needs.gate.outputs.deploy == 'true' }}");
  assert.equal(job.environment, 'staging');
  assert.equal(job.steps.find((s) => s.run === deployScript).env.SHA, '${{ needs.gate.outputs.sha }}');
});

test('least privilege, one deploy at a time, nothing cancelled halfway', () => {
  assert.deepEqual(wf.permissions, { contents: 'read' });
  assert.deepEqual(wf.jobs.gate.permissions, { checks: 'read', contents: 'read' });
  assert.deepEqual(wf.jobs.deploy.permissions, { contents: 'read' });
  assert.deepEqual(wf.concurrency, { group: 'deploy-staging', 'cancel-in-progress': false });
});

test('no code of the repository runs next to a secret: no action, no checkout', () => {
  for (const job of Object.values(wf.jobs)) for (const step of job.steps) assert.equal(step.uses, undefined, step.name);
});

test('secrets only through env of the deploy step, never inside a script', () => {
  assert.deepEqual(
    [...new Set(workflowText.match(/\bsecrets\.[A-Za-z_]+/g))].sort(),
    ['secrets.STAGING_URL', 'secrets.VERCEL_ORG_ID', 'secrets.VERCEL_PROJECT_ID', 'secrets.VERCEL_TOKEN'],
  );
  assert.doesNotMatch(workflowText, /\b(inputs|vars)\./);
  assert.doesNotMatch(JSON.stringify(wf.jobs.gate), /secrets\./);
  for (const job of Object.values(wf.jobs)) for (const step of job.steps) assert.doesNotMatch(step.run, /\$\{\{/, step.name);
});

test('never production, a migration, a seed or a reset', () => {
  for (const script of [gateScript, deployScript]) {
    const code = script.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    assert.doesNotMatch(code, /--prod\b|target:|"production"|\bmigrat|\bseed\b|\breset\b|db:|psql|pnpm|vercel@/i);
  }
  assert.doesNotMatch(workflowText, /environment:\s*production/);
});

test('no address is written in the workflow', () => {
  const code = workflowText.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  for (const m of code.matchAll(/https?:\/\/[a-z0-9][a-z0-9.-]*\.[a-z]{2,}/gi)) assert.equal(m[0], 'https://api.vercel.com', m[0]);
  assert.doesNotMatch(workflowText, /\.vercel\.app\b|onrender\.com/);
});

test('the setup steps make the main-only staging environment mandatory and the token least-privilege', () => {
  const doc = read('docs/STAGING.md');
  const section = doc.slice(doc.indexOf('## 6. '));
  assert.ok(doc.includes('## 6. ') && section.length > 0, 'section 6 exists');
  const step1 = section.split('\n').find((l) => l.startsWith('1. Environment `staging`'));
  assert.ok(step1, 'step 1 names the environment staging');
  assert.match(step1, /\*\*obavezno\*\*/);
  assert.match(step1, /Deployment branches and tags.*Selected branches and tags.*samo `main`/);
  assert.match(step1, /Tajne staviti tek nakon tog ograničenja/);
  assert.doesNotMatch(step1, /po želji/i);
  const step2 = section.split('\n').find((l) => l.startsWith('2. Tajne environmenta `staging`'));
  assert.match(step2, /`VERCEL_TOKEN` s najmanjim ovlastima/);
  assert.match(step2, /samo projekt staginga/);
  assert.match(step2, /rokom isteka/);
});
