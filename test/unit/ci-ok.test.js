// ci-ok is the one required status (DAN-885): a plain job named ci-ok that
// needs every other job of the only pull request workflow and passes only when
// each of them succeeded. The workflows are read with a real YAML parser, so
// quoting, escapes, flow style and anchors cannot hide a job or a trigger.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, matchesGlob } from 'node:path';
import { parseDocument } from 'yaml';

const dir = new URL('../../.github/workflows/', import.meta.url);
const isMap = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

// Parses one workflow; fails on any YAML error, duplicate key or a document
// that is not a mapping.
function workflowOf(text) {
  const doc = parseDocument(text, { uniqueKeys: true, merge: true });
  assert.equal(doc.errors.length, 0, doc.errors.map((e) => e.message).join('; '));
  const value = doc.toJS({ maxAliasCount: 100 });
  assert.ok(isMap(value), 'workflow is a mapping');
  return value;
}

// Event names of a workflow. `on` may also arrive as the key "true" (YAML 1.1
// reads on as a boolean); exactly one of the two must be present.
function eventsOf(wf) {
  const keys = ['on', 'true'].filter((k) => Object.hasOwn(wf, k));
  assert.equal(keys.length, 1, 'workflow has exactly one on key');
  const on = wf[keys[0]];
  if (typeof on === 'string') return [on];
  if (Array.isArray(on)) {
    assert.ok(on.length > 0 && on.every((e) => typeof e === 'string'), 'on list holds event names');
    return on;
  }
  assert.ok(isMap(on) && Object.keys(on).length > 0, 'on is a name, a list or a mapping');
  return Object.keys(on);
}

// Jobs of a workflow as a name -> job mapping.
function jobsOf(wf) {
  assert.ok(isMap(wf.jobs) && Object.keys(wf.jobs).length > 0, 'workflow has jobs');
  for (const [name, job] of Object.entries(wf.jobs)) assert.ok(isMap(job), `job ${name} is a mapping`);
  return wf.jobs;
}

const needsOf = (job) => (typeof job.needs === 'string' ? [job.needs] : job.needs ?? []);

// Events another workflow may have: the engineering gate callers and events
// that never run on a pull request. Anything else (pull_request, push,
// merge_group, pull_request_review, ...) would run jobs ci-ok cannot see.
const ALLOWED = new Set(['workflow_call', 'workflow_dispatch', 'schedule', 'pull_request_target', 'issue_comment']);
// workflow_run runs on the default branch after a workflow has ended and puts
// no check on a pull request; only the staging deploy (after CI on main) and the
// post-deploy mobile check use it.
// codeql.yml reports to code scanning, not to ci-ok, as GitHub's default setup did before it.
const ALLOWED_IN = { 'deploy-staging.yml': new Set(['workflow_run']), 'browserstack.yml': new Set(['workflow_run']), 'codeql.yml': new Set(['push', 'pull_request']) };
const strayEvents = (text, file) =>
  eventsOf(workflowOf(text)).filter((e) => !ALLOWED.has(e) && !(Object.hasOwn(ALLOWED_IN, file ?? '') && ALLOWED_IN[file].has(e)));

const workflow = workflowOf(readFileSync(new URL('ci.yml', dir), 'utf8'));
const ciOk = jobsOf(workflow)['ci-ok'];
const script = ciOk?.steps?.find((s) => typeof s?.run === 'string' && s.run.includes('# ci-ok:begin'))?.run;

const run = (value, env = { EVENT: 'pull_request', DRAFT: 'false' }) => {
  const r = spawnSync('bash', ['-c', script], { env: { PATH: process.env.PATH, NEEDS: value, ...env }, encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr };
};
const needs = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { result: v, outputs: {} }])));

// A needs object with `changes` and its outputs: skipped jobs listed in `off`
// were switched off by changes, the others it wanted to run.
const withChanges = (results, outputs, changes = 'success') =>
  JSON.stringify({
    changes: { result: changes, outputs },
    ...Object.fromEntries(Object.entries(results).map(([k, v]) => [k, { result: v, outputs: {} }])),
  });

const cases = [
  ['skipped job that changes switched off', withChanges({ a: 'success', b: 'skipped' }, { a: 'true', b: 'false' }), 0],
  ['every job switched off', withChanges({ a: 'skipped', b: 'skipped' }, { a: 'false', b: 'false' }), 0],
  ['skipped job that changes wanted', withChanges({ a: 'success', b: 'skipped' }, { a: 'true', b: 'true' }), 1],
  ['skipped job with no changes output', withChanges({ a: 'success', b: 'skipped' }, { a: 'true' }), 1],
  ['skipped job, output not exactly false', withChanges({ b: 'skipped' }, { b: 'False' }), 1],
  ['skipped because changes itself failed', withChanges({ b: 'skipped' }, { b: 'false' }, 'failure'), 1],
  ['changes itself skipped', withChanges({ b: 'success' }, { b: 'true' }, 'skipped'), 1],
  ['switched-off job that failed anyway', withChanges({ b: 'failure' }, { b: 'false' }), 1],
  ['switched-off job cancelled', withChanges({ b: 'cancelled' }, { b: 'false' }), 1],

  ['one failure', needs({ a: 'success', b: 'failure' }), 1],
  ['cancelled', needs({ a: 'success', b: 'cancelled' }), 1],
  ['skipped', needs({ a: 'success', b: 'skipped' }), 1],
  ['unknown result', needs({ a: 'neutral' }), 1],
  ['job without result', JSON.stringify({ a: { outputs: {} } }), 1],
  ['result null', JSON.stringify({ a: { result: null } }), 1],
  ['job value is a string', JSON.stringify({ a: 'success' }), 1],
  ['result is a number', JSON.stringify({ a: { result: 1 } }), 1],
  ['result with a trailing space', needs({ a: 'success ' }), 1],
  ['empty needs', '{}', 1],
  ['empty string', '', 1],
  ['invalid JSON', '{a:', 1],
  ['array instead of object', '[]', 1],
  ['null', 'null', 1],
  ['failure with a space and quote in the name', needs({ 'x "y"': 'failure' }), 1],
  ['all success', needs({ a: 'success', b: 'success' }), 0],
  ['job name with a space and quote', needs({ 'x "y"': 'success' }), 0],
];

for (const [name, value, code] of cases) {
  test(`ci-ok ${code === 0 ? 'passes' : 'fails'}: ${name}`, () => {
    assert.equal(typeof script, 'string', 'ci-ok has a step with the ci-ok:begin block');
    const r = run(value);
    assert.equal(r.code, code, r.out);
  });
}

test('ci-ok names the failing job, not the good one', () => {
  const r = run(needs({ good: 'success', bad: 'failure' }));
  assert.match(r.out, /::error::job bad result: failure/);
  assert.doesNotMatch(r.out, /::error::.*good/);
});

test('ci-ok explains input that is not a non-empty object', () => {
  assert.match(run('null').out, /::error::needs must be a non-empty JSON object/);
});

// Workflows another PR could add: each must be refused by the trigger check.
const strays = [
  ['double-quoted on', '"on": pull_request\njobs: { x: { runs-on: u } }\n', ['pull_request']],
  ['single-quoted on with a list', "'on': [push]\njobs: { x: { runs-on: u } }\n", ['push']],
  ['escaped event name in a list', 'on: ["\\u0070ull_request"]\njobs: { x: { runs-on: u } }\n', ['pull_request']],
  ['escaped event name as a string', 'on: "pull\\u005frequest"\njobs: { x: { runs-on: u } }\n', ['pull_request']],
  ['true key (YAML 1.1 on)', 'true: push\njobs: { x: { runs-on: u } }\n', ['push']],
  ['mapping after jobs', 'jobs: { x: { runs-on: u } }\non:\n  merge_group: {}\n', ['merge_group']],
  ['review event', 'on: [pull_request_review]\njobs: { x: { runs-on: u } }\n', ['pull_request_review']],
  ['anchor and alias', 'x-ev: &ev pull_request\non: [*ev]\njobs: { x: { runs-on: u } }\n', ['pull_request']],
  ['gate callers stay allowed', 'on: [pull_request_target, issue_comment]\njobs: { x: { runs-on: u } }\n', []],
  ['reusable and scheduled stay allowed', 'on:\n  workflow_call: { inputs: {} }\n  schedule: [{ cron: "0 5 * * 1" }]\n  workflow_dispatch:\njobs: { x: { runs-on: u } }\n', []],
];
for (const [name, text, found] of strays) {
  test(`trigger check ${found.length ? 'refuses' : 'allows'}: ${name}`, () => {
    assert.deepEqual(strayEvents(text), found);
  });
}

const unreadable = [
  ['no on key', 'jobs: { x: { runs-on: u } }\n'],
  ['both on and true', 'on: push\ntrue: push\njobs: { x: { runs-on: u } }\n'],
  ['duplicate on key', 'on: workflow_call\non: push\njobs: { x: { runs-on: u } }\n'],
  ['on is a number', 'on: 1\njobs: { x: { runs-on: u } }\n'],
  ['on list with a mapping', 'on: [{ push: {} }]\njobs: { x: { runs-on: u } }\n'],
  ['empty on mapping', 'on: {}\njobs: { x: { runs-on: u } }\n'],
  ['invalid YAML', 'on: [push\njobs: {}\n'],
  ['document is a list', '- on: push\n'],
];
for (const [name, text] of unreadable) {
  test(`trigger check fails closed: ${name}`, () => {
    assert.throws(() => strayEvents(text));
  });
}

// Jobs that a line-based reader missed are plain jobs to the parser.
test('jobs are read in any YAML spelling', () => {
  const wf = workflowOf("on: push\njobs:\n  a: { runs-on: u }\n  'qa-extra':\n    runs-on: u\n  \"b\": { runs-on: u, needs: a }\n  c: &c { runs-on: u }\n  d: *c\n");
  assert.deepEqual(Object.keys(jobsOf(wf)), ['a', 'qa-extra', 'b', 'c', 'd']);
  assert.deepEqual(needsOf(jobsOf(wf).b), ['a']);
  const crlf = workflowOf('on: push\r\njobs: # all\r\n  a: # first\r\n    runs-on: u\r\n  b:\r\n    needs:\r\n      - a\r\n');
  assert.deepEqual(Object.keys(jobsOf(crlf)), ['a', 'b']);
  assert.deepEqual(needsOf(jobsOf(crlf).b), ['a']);
  assert.throws(() => jobsOf(workflowOf('on: push\njobs:\n  a: { runs-on: u }\n  a: { runs-on: v }\n')));
  assert.throws(() => jobsOf(workflowOf('on: push\njobs:\n\ta: { runs-on: u }\n')));
  assert.throws(() => jobsOf(workflowOf('on: push\njobs:\n  a: run\n')));
});

// Jobs that only report and never block (ZEL-CI-WEB): the pixel baselines of
// the catalogue (Daniel, 22. 11. 2026, until VIZ-0). ci-ok does not need them,
// so it does not wait for them; the test below holds each to report only.
const REPORT_ONLY = ['ui-baselines'];

test('ci-ok is a plain job named ci-ok that runs always over every other job', () => {
  const jobs = jobsOf(workflow);
  assert.ok(isMap(ciOk), 'ci.yml has a ci-ok job');
  assert.equal(ciOk.name, 'ci-ok');
  assert.equal(ciOk['runs-on'], 'ubuntu-slim');
  assert.equal(ciOk.uses, undefined, 'ci-ok is not a reusable workflow call');
  assert.ok(['always()', '${{ always() }}'].includes(ciOk.if), `ci-ok if: ${ciOk.if}`);
  const step = ciOk.steps.find((s) => s.run === script);
  assert.equal(step.env?.NEEDS, '${{ toJSON(needs) }}');
  const others = Object.keys(jobs).filter((j) => j !== 'ci-ok' && !REPORT_ONLY.includes(j));
  assert.ok(others.length > 0);
  assert.deepEqual([...needsOf(ciOk)].sort(), others.sort());
});

test('ci.yml itself runs on pull requests', () => {
  assert.ok(eventsOf(workflow).includes('pull_request'));
});

// needs cannot see another workflow, so ci.yml is the only one that runs on a
// pull request, push or merge queue.
test('workflow_run is limited to the staging deploy and the post-deploy mobile check', () => {
  const text = 'on: { workflow_run: { workflows: [CI], types: [completed] } }\njobs: { x: { runs-on: u } }\n';
  assert.deepEqual(strayEvents(text, 'release.yml'), ['workflow_run']);
  assert.deepEqual(Object.keys(ALLOWED_IN).sort(), ['browserstack.yml', 'codeql.yml', 'deploy-staging.yml']);
  const staging = workflowOf(readFileSync(new URL('deploy-staging.yml', dir), 'utf8'));
  assert.deepEqual(staging.on.workflow_run, { workflows: ['CI'], branches: ['main'], types: ['completed'] });
  assert.deepEqual(Object.keys(staging.on).sort(), ['workflow_dispatch', 'workflow_run']);
  assert.ok(staging.jobs.gate.if.includes("vars.STAGING_AUTO_DEPLOY == 'true'"));
  const mobile = workflowOf(readFileSync(new URL('browserstack.yml', dir), 'utf8'));
  assert.deepEqual(mobile.on.workflow_run, { workflows: ['Deploy staging'], branches: ['main'], types: ['completed'] });
  assert.deepEqual(Object.keys(mobile.on).sort(), ['workflow_dispatch', 'workflow_run']);
  assert.ok(mobile.jobs.gate.if.includes("github.ref == 'refs/heads/main'"));
  assert.ok(mobile.jobs.gate.if.includes("vars.BROWSERSTACK_AFTER_DEPLOY == 'true'"));
  assert.ok(mobile.jobs.gate.steps[0].run.includes('.name == "Deploy to staging" and .conclusion == "success"'));
  assert.deepEqual(mobile.jobs.mobile.needs, ['gate', 'player']);
  assert.equal(mobile.jobs.player.needs, 'gate');
  assert.equal(mobile.jobs.player.environment, undefined);
  assert.ok(!JSON.stringify(mobile.jobs.player).includes('secrets.'));
  assert.ok(mobile.jobs.gate.steps[0].run.includes('.head.repo.full_name == $repo'));
  assert.ok(mobile.on.workflow_dispatch.inputs.device.options.includes('iphone-replay'));
  const device = mobile.jobs.mobile.steps.at(-1);
  assert.ok(mobile.on.workflow_dispatch.inputs.device.options.includes('iphone-notifications'));
  assert.ok(mobile.jobs.mobile.strategy.matrix.phone.includes("inputs.device == 'iphone-notifications'"));
  assert.ok(mobile.on.workflow_dispatch.inputs.device.options.includes('iphone-teacher'));
  assert.ok(mobile.jobs.mobile.strategy.matrix.phone.includes("inputs.device == 'iphone-teacher'"));
  assert.ok(mobile.jobs.player.steps.some(step => step.run?.includes("inputs.device == 'iphone-teacher'") && step.run.includes('build.mjs teacher')));
  assert.equal(device.env.TEACHER_ONLY, "${{ inputs.device == 'iphone-teacher' }}");
  assert.equal(device.env.NOTIFICATIONS_ONLY, "${{ inputs.device == 'iphone-notifications' }}");
  assert.equal(device.env.REPLAY_ONLY, "${{ inputs.device == 'iphone-replay' }}");
  assert.ok(mobile.on.workflow_dispatch.inputs.device.options.includes('iphone-editor'));
  assert.ok(mobile.on.workflow_dispatch.inputs.device.options.includes('samsung-editor'));
  assert.ok(mobile.jobs.mobile.strategy.matrix.phone.includes(`(inputs.device == 'samsung' || inputs.device == 'samsung-editor') && '["samsung"]'`));
  assert.equal(mobile.jobs.mobile.steps.at(-2).if, "matrix.phone == 'iphone' || inputs.device == 'samsung-editor'");
  assert.ok(mobile.jobs.player.steps.some(step => step.run?.includes("inputs.device == 'samsung-editor'") && step.run.includes('build.mjs editor')));
  assert.equal(device.env.EDITOR_ONLY, "${{ inputs.device == 'iphone-editor' || inputs.device == 'samsung-editor' }}");
  assert.ok(mobile.jobs.mobile.strategy.matrix.phone.includes("inputs.device == 'iphone-editor'"));
  assert.ok(mobile.jobs.gate.steps[0].run.includes('$DEVICE" == iphone-replay'));
  assert.equal(device.env.STAGING_URL, "${{ inputs.device != 'iphone-teacher' && inputs.device != 'iphone-notifications' && inputs.device != 'iphone-replay' && inputs.device != 'iphone-editor' && inputs.device != 'samsung-editor' && secrets.STAGING_URL || '' }}");
  assert.equal(mobile.jobs.mobile.steps[0].with.ref, '${{ github.sha }}');
  assert.ok(mobile.jobs.mobile.strategy.matrix.phone.includes("inputs.device == 'iphone-replay'"));
  assert.equal(mobile.jobs.mobile.if, "needs.gate.outputs.run == 'true'");
  assert.equal(mobile.jobs.mobile.environment, 'browserstack');
  for (const file of ['other.yml', 'staging-smoke.yml', undefined, '__proto__', 'constructor'])
    assert.deepEqual(strayEvents(text, file), ['workflow_run'], String(file));
});

test('codeql.yml scans main whole, and a pull request only on sign-in, access and CI paths outside draft', () => {
  const text = readFileSync(new URL('codeql.yml', dir), 'utf8');
  const { on, jobs, permissions } = workflowOf(text);
  assert.deepEqual(on.push, { branches: ['main'] });
  assert.equal(on.schedule.length, 1);
  assert.ok(on.pull_request.types.includes('ready_for_review'));
  // The whole list, so that no path leaves the scan unnoticed.
  assert.deepEqual(on.pull_request.paths, [
    'src/middleware.ts',
    'src/lib/security/**',
    'src/client/**',
    'src/components/auth/**',
    'packages/app/next.config.ts',
    'packages/app/app/**/route.ts',
    'packages/app/src/host/auth/**',
    'packages/app/src/host/signin/**',
    'packages/app/src/host/ulaz/**',
    'packages/app/src/host/account/**',
    'packages/app/src/host/operator/**',
    'packages/app/src/host/**/access-log/**',
    'packages/app/src/host/**/work-access/**',
    'packages/app/src/host/**/session-groups/**',
    'packages/app/src/*.ts',
    'packages/app/src/host/*.ts*',
    'packages/app/src/host/shell/**',
    'packages/app/app/(host)/layout.tsx',
    'src/components/shell/**',
    'src/components/editor/logout-plan.ts',
    'src/components/editor/LogoutDialog.tsx',
    'packages/editor-core/src/journal/**',
    'src/platform/storage.ts',
    'packages/app/public/sw.js',
    'packages/app/src/host/institution/**',
    'packages/app/src/host/teacher/teaching-team/**',
    'packages/app/src/host/student/enrol/**',
    'packages/app/src/host/submitted/**',
    'src/components/teacher/teacher-access.ts',
    'packages/app/src/host/public/student-data-download/**',
    'packages/app/app/(host)/izvoz-podataka/**',
    'packages/app/src/host/public/studomat-entry/**',
    'packages/app/src/host/public/verify/**',
    'packages/app/src/host/editor/attachments/**',
    'packages/app/src/host/editor/image/**',
    'packages/app/src/host/thesis/stage/**',
    'packages/app/src/host/student/submission/**',
    'packages/app/src/host/student/submission-package/**',
    'packages/app/src/host/student/evidence/**',
    'packages/app/src/host/slides/submit/**',
    'packages/app/src/host/teacher/submissions/**',
    'src/components/predaja/**',
    'packages/editor-core/src/document/forensics/**',
    'packages/app/src/host/editor/code-run/**',
    'packages/app/public/code-run/**',
    'packages/app/instrumentation-client.ts',
    'scripts/**',
    '.github/**',
  ]);
  assert.deepEqual(Object.keys(jobs), ['analyze']);
  // A renamed folder must not silently drop out of the scan.
  const files = spawnSync('git', ['ls-files', 'src', 'packages', 'scripts', '.github'], { cwd: new URL('../..', import.meta.url).pathname, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).stdout.split('\n');
  for (const path of on.pull_request.paths) assert.ok(files.some((f) => matchesGlob(f, path)), `${path} matches no file`);
  assert.deepEqual(permissions, { contents: 'read' });
  assert.equal(jobs.analyze.if, "${{ github.event_name != 'pull_request' || !github.event.pull_request.draft }}");
  assert.deepEqual(jobs.analyze.permissions, { contents: 'read', 'security-events': 'write' });
  for (const step of jobs.analyze.steps) assert.match(step.uses, /^[a-z-]+\/[a-z-]+(\/[a-z]+)?@[0-9a-f]{40}$/);
  assert.equal(jobs.analyze.steps[0].with['persist-credentials'], false);
  assert.doesNotMatch(text, /pull_request_target|secrets\./);
});

test('no other workflow runs jobs that ci-ok cannot see', () => {
  for (const file of readdirSync(dir).filter((f) => /\.ya?ml$/i.test(f) && f !== 'ci.yml')) {
    assert.deepEqual(strayEvents(readFileSync(new URL(file, dir), 'utf8'), file), [], file);
  }
});

// The `changes` job decides which jobs a change needs. Its script runs here in
// a throwaway git repository, so a wrong path rule shows up as a failing case.
const changesScript = jobsOf(workflow).changes?.steps?.find((s) => typeof s?.run === 'string' && s.run.includes('# changes:begin'))?.run;

function changesFor(files, { event = 'pull_request', base = true, mergeCommit = false, missingBase = false, headRef, draft } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'changes-'));
  try {
    const git = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8' });
    git('init', '-q');
    git('config', 'user.email', 'a@example.invalid');
    git('config', 'user.name', 'a');
    writeFileSync(join(repo, 'seed.md'), 'x');
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    const baseSha = git('rev-parse', 'HEAD').stdout.trim();
    for (const f of files) {
      mkdirSync(join(repo, dirname(f)), { recursive: true });
      writeFileSync(join(repo, f), 'y');
    }
    git('add', '.');
    git('commit', '-q', '--allow-empty', '-m', 'change');
    // As on a pull request whose base moved: HEAD is a merge commit whose first
    // parent is a newer base, and BASE names a commit this checkout lacks.
    let baseEnv = base ? baseSha : '';
    if (mergeCommit) {
      const change = git('rev-parse', 'HEAD').stdout.trim();
      git('checkout', '-q', '-b', 'newer-base', baseSha);
      writeFileSync(join(repo, 'other.ts'), 'z');
      git('add', '.');
      git('commit', '-q', '-m', 'newer base');
      git('merge', '-q', '--no-ff', '-m', 'merge', change);
    }
    if (mergeCommit || missingBase) baseEnv = '0123456789abcdef0123456789abcdef01234567';
    const out = join(repo, '..', `out-${process.pid}-${Math.random()}`);
    writeFileSync(out, '');
    const r = spawnSync('bash', ['-c', changesScript], {
      cwd: repo,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, EVENT: event, BASE: baseEnv, GITHUB_OUTPUT: out, ...(headRef === undefined ? {} : { HEAD_REF: headRef }), ...(draft === undefined ? {} : { DRAFT: draft }) },
    });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    return Object.fromEntries(readFileSync(out, 'utf8').trim().split('\n').map((l) => l.split('=')));
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
}
const JOBS = ['test', 'client', 'ui', 'app'];
const on = (o) => JOBS.filter((k) => o[k] === 'true').sort().join(',');

const pathCases = [
  [['docs/x.md'], ''],
  [['README.md'], ''],
  [['packages/app/src/host/a.tsx'], 'app,test,ui'],
  [['packages/ui/src/a.tsx'], 'app,test,ui'],
  [['catalog/a.ts'], 'test,ui'],
  [['packages/editor-core/src/a.ts'], 'app,client,test,ui'],
  [['src/client/api.ts'], 'app,client,test,ui'],
  [['src/components/a.tsx'], 'app,test,ui'],
  [['test/unit/a.test.js'], 'test'],
  [['scripts/ci/pw-shard-timings.json'], 'app,test'],
  [['e2e/a.spec.ts'], 'test'],
  [['package.json'], 'app,client,test,ui'],
  [['pnpm-lock.yaml'], 'app,client,test,ui'],
  [['new-module/source.ts'], 'app,client,test,ui'],
  [['scripts/ci/ci-impact.mjs'], 'app,test'],
  [['pnpm-workspace.yaml'], 'app,client,test,ui'],
  [['.github/workflows/ci.yml'], 'app,client,test,ui'],
  [['docs/x.md', 'package.json'], 'app,client,test,ui'],
];
for (const [files, expected] of pathCases) {
  test(`changes: ${files.join(', ')} runs [${expected}]`, () => {
    assert.equal(typeof changesScript, 'string', 'changes has the changes:begin block');
    assert.equal(on(changesFor(files)), expected);
  });
}
// The root e2e fixtures (e2e/*.spec.js) render these sources, so a change of one
// of them alone needs the job test, and ci-ok passes only when it succeeded.
for (const file of [
  'packages/app/src/host/shared/milestone-versions/StageVersions.tsx',
  'packages/app/src/host/teacher/submissions/TeacherSubmissions.tsx',
  'packages/editor-core/src/document/citation.ts', 'packages/ui/src/tokens.css',
  'catalog/package.json', 'src/client/teacher-reads.ts',
]) {
  test(`changes: ${file} alone runs the job test, and ci-ok waits for it`, () => {
    const outputs = changesFor([file]);
    assert.equal(outputs.test, 'true');
    assert.ok(ciOk.needs.includes('test'));
    const results = (test) => ({ ...Object.fromEntries(['ui', 'app'].map((j) => [j, 'success'])), test });
    assert.equal(run(withChanges(results('success'), outputs)).code, 0);
    for (const r of ['failure', 'cancelled', 'skipped']) assert.equal(run(withChanges(results(r), outputs)).code, 1, r);
  });
}
test('changes: a push runs every job', () => {
  assert.equal(on(changesFor(['docs/x.md'], { event: 'push' })), 'app,client,test,ui');
});
test('changes: no base sha runs every job', () => {
  assert.equal(on(changesFor(['docs/x.md'], { base: false })), 'app,client,test,ui');
});
// A base sha missing from the checkout used to run every job ("diff failed").
// The merge commit's first parent gives this change alone, without the files
// the newer base brought in (other.ts would turn test, app and ui on).
test('changes: a base sha missing from the checkout diffs the merge commit', () => {
  assert.equal(on(changesFor(['docs/x.md'], { mergeCommit: true })), '');
  assert.equal(on(changesFor(['catalog/a.ts'], { mergeCommit: true })), 'test,ui');
});
test('changes: a missing base sha and no merge commit still runs every job', () => {
  assert.equal(on(changesFor(['docs/x.md'], { missingBase: true })), 'app,client,test,ui');
});

// ZEL-CI-RED: app-build always follows app, and the checks of src/client run
// inside the ui part `checks`, so every change that turns client on turns ui
// on too (otherwise they would run nowhere).
test('changes: app-build equals app and client implies ui, for every case', () => {
  const runs = [...pathCases.map(([files]) => changesFor(files)), changesFor(['docs/x.md'], { event: 'push' }), changesFor(['docs/x.md'], { base: false })];
  for (const o of runs) {
    assert.ok(['true', 'false'].includes(o.app), JSON.stringify(o));
    assert.equal(o['app-build'], o.app, JSON.stringify(o));
    if (o.client === 'true') assert.equal(o.ui, 'true', JSON.stringify(o));
  }
});

// sistem runs on a pull request that changes the editor, e2e/sistem/,
// its config, real server callers, and public authentication. A logout-only
// change must exercise the actual stack, not only mocked browser APIs.
const sistemCases = [
  [['src/client/migration-contracts.generated.json'], 'true'],
  [['src/client/migration-contract-types.generated.ts'], 'true'],
  [['src/client/migration-contract-vectors.generated.json'], 'true'],
  [['e2e/sistem/a.sistem.ts'], 'true'],
  [['playwright.sistem.config.ts'], 'true'],
  [['packages/app/src/host/editor/a.tsx'], 'true'],
  [['packages/editor-core/src/sync/drain.ts'], 'true'],
  [['packages/editor-core/package.json'], 'true'],
  [['packages/editor-core/tsconfig.json'], 'true'],
  [['src/components/editor/EditorPageWork.tsx'], 'true'],
  [['src/components/teacher/LiveText.tsx'], 'true'],
  [['src/components/teacher/LiveWorkFrame.tsx'], 'true'],
  [['src/components/teacher/LiveWorkView.tsx'], 'true'],
  [['src/components/teacher/TeacherComments.tsx'], 'true'],
  [['src/components/teacher/comments/consultation.ts'], 'true'],
  [['src/components/teacher/comment-place.ts'], 'true'],
  [['src/components/teacher/selection.ts'], 'true'],
  [['packages/app/app/(host)/student/radni-prostor/[assignmentId]/page.tsx'], 'true'],
  [['packages/app/app/(host)/student/radni-prostor/[assignmentId]/predaja/potvrda/page.tsx'], 'true'],
  [['packages/app/app/(host)/nastavnik/rad/[id]/page.tsx'], 'true'],
  [['packages/app/app/(host)/nastavnik/rad/[id]/reprodukcija/page.tsx'], 'true'],
  [['packages/editor-core/README.md'], 'false'],
  [['packages/app/app/(host)/nastavnik/radionice/page.tsx'], 'false'],
  [['src/components/teacher/AssignmentOverview.tsx'], 'false'],
  [['src/client/api.ts'], 'true'],
  [['src/client/logout-request.ts'], 'true'],
  [['src/client/session.ts'], 'true'],
  [['src/components/auth/SignInScreen.tsx'], 'true'],
  [['src/components/shell/SessionObserver.tsx'], 'true'],
  [['src/middleware.ts'], 'true'],
  [['src/lib/security/content-security-policy.ts'], 'true'],
  [['packages/app/src/host/SignOut.tsx'], 'true'],
  [['packages/app/src/host/public/landing/edge.ts'], 'true'],
  [['packages/app/src/app/api/v1/[...path]/route.ts'], 'true'],
  [['packages/app/src/host/teacher/work-team/read.ts'], 'true'],
  [['packages/app/src/host/teacher/changes-since-review/port.ts'], 'true'],
  [['e2e/staging-smoke/staging.ts'], 'true'],
  [['e2e/contracts/canonical-server.test.ts'], 'true'],
  [['e2e/contracts/fixtures/response.json'], 'true'],
  [['src/client/vitest.config.ts'], 'true'],
  [['src/components/public-verification/verify-receipt.ts'], 'false'],
  [['docs/x.md'], 'false'],
];
for (const [files, expected] of sistemCases) {
  test(`changes: sistem ${expected === 'true' ? 'on' : 'off'} for ${files.join(', ')}`, () => {
    const selected = changesFor(files);
    assert.equal(selected.sistem, expected);
    if (expected === 'true') assert.equal(selected.build, 'true', 'Sistem needs the exact frontend build');
  });
}

// A train pull request (head branch vlak/*) always runs sistem, also when it
// changes no editor or e2e path; other branches are unchanged. The head ref is
// read from the env, and a hostile branch name is only ever data.
test('changes: a vlak/* branch turns sistem on without editor paths', () => {
  assert.equal(changesFor(['docs/x.md'], { headRef: 'claude/arh-vlak-web-4' }).sistem, 'true');
  assert.equal(changesFor(['docs/x.md'], { headRef: 'vlak/2811-a' }).sistem, 'true');
  assert.equal(changesFor(['src/client/api.ts'], { headRef: 'vlak/x' }).sistem, 'true');
});
test('changes: an ordinary branch leaves sistem as the paths say', () => {
  for (const headRef of ['migracija/x', 'feature/vlak/x', 'vlakx', 'xvlak/a', '']) {
    assert.equal(changesFor(['docs/x.md'], { headRef }).sistem, 'false', headRef);
    assert.equal(changesFor(['packages/app/src/host/editor/a.tsx'], { headRef }).sistem, 'true', headRef);
  }
});
test('changes: a vlak/* branch does not turn other jobs on', () => {
  assert.equal(on(changesFor(['docs/x.md'], { headRef: 'vlak/a' })), '');
});
test('changes: a hostile head ref is data, not script', () => {
  const o = changesFor(['docs/x.md'], { headRef: 'x"; echo pwned >> "$GITHUB_OUTPUT"; "' });
  assert.equal(o.sistem, 'false');
  assert.equal(o.design, 'false');
  assert.deepEqual(Object.keys(o).sort(), ['app', 'app-build', 'baselines', 'build', 'client', 'contract-drift', 'contract-strict', 'design', 'preglednik', 'sistem', 'test', 'ui']);
});
test('changes: head_ref reaches the script through env only', () => {
  const step = jobsOf(workflow).changes.steps.find((s) => typeof s?.run === 'string' && s.run.includes('# changes:begin'));
  assert.ok(String(step.env?.HEAD_REF).includes('github.head_ref'), 'HEAD_REF comes from github.head_ref');
  assert.ok(!step.run.includes('github.head_ref'), 'the script does not interpolate head_ref');
});

// CI-BRZINA (Daniel 25. 11. 2026): the report-only pixel baselines run on a
// push, by hand and on the schedule (main only); on a pull request only when
// it changes what they show, catalog/ or packages/ui/. Anything else on a
// pull request, a root file and .github/ included, leaves them off.
const baselineCases = [
  [['catalog/a.ts'], 'pull_request', 'true'],
  [['packages/ui/src/a.tsx'], 'pull_request', 'true'],
  [['packages/ui/src/a.module.css'], 'pull_request', 'true'],
  [['docs/x.md', 'catalog/src/b.tsx'], 'pull_request', 'true'],
  [['.github/workflows/ci.yml', 'catalog/a.ts'], 'pull_request', 'false'],
  [['src/catalog/a.ts'], 'pull_request', 'false'],
  [['packages/editor-core/src/a.ts'], 'pull_request', 'false'],
  [['packages/app/src/host/a.tsx'], 'pull_request', 'false'],
  [['docs/x.md'], 'pull_request', 'false'],
  [['.github/workflows/ci.yml'], 'pull_request', 'false'],
  [['pnpm-lock.yaml'], 'pull_request', 'false'],
  [['catalog/a.ts'], 'push', 'true'],
  [['docs/x.md'], 'schedule', 'true'],
  [['docs/x.md'], 'workflow_dispatch', 'true'],
];
for (const [files, event, expected] of baselineCases) {
  test(`changes: baselines ${expected === 'true' ? 'on' : 'off'} for ${event} ${files.join(', ')}`, () => {
    assert.equal(changesFor(files, { event }).baselines, expected);
  });
}
// Checks that read the whole repository run as steps of `changes`, which has
// no `if` and no `needs` (ZEL-W20a; a step of changes since ZEL-CI-RED, one
// runner less per run): nothing can switch them off or skip them.
test('every dependent job needs changes and only selective jobs use path gates', () => {
  for (const [name, job] of Object.entries(jobsOf(workflow))) {
    if (name === 'changes' || REPORT_ONLY.includes(name)) continue;
    if (name === 'quick') {
      assert.deepEqual(needsOf(job), []);
      assert.equal(job.if, undefined);
      assert.equal(job['timeout-minutes'], 5);
      assert.equal(job['continue-on-error'], undefined);
      assert.ok(needsOf(ciOk).includes('quick'));
      assert.ok(job.steps.some(s => s.run?.includes('node scripts/ci/quick-check.mjs')));
      // Missing blobs are fetched in one batch before the check that reads them.
      assert.match(job.steps.map(s => s.run ?? '').join('\n'), /git diff --numstat --no-renames "\$base" HEAD --[^\n]*\n\s*git diff --check "\$base" HEAD --/);
      continue;
    }
    assert.ok(needsOf(job).includes('changes'), `${name} needs changes`);
    // The host build is a job of its own; whoever downloads it waits for it.
    if (name === 'app' || name === 'sistem') assert.ok(needsOf(job).includes('build'), ` needs build`);
    if (name === 'integrity') assert.equal(job.if, undefined, 'always check the index');
    else if (name !== 'ci-ok') assert.equal(job.if, `\${{ needs.changes.outputs.${name} == 'true' }}`, name);
  }
});

// The CRLF check of the index (DAN-952) runs on EVERY pull request (ZEL-W20a,
// review of #435): before, it ran only in the job `test`, which a change to
// docs/, packages/, catalog/ or a .md file switches off. The full index is required even for sparse jobs.
const lineEndings = jobsOf(workflow).integrity;
const lineEndingsScript = lineEndings?.steps?.find((s) => typeof s?.run === 'string' && s.run.includes('# line-endings:begin'))?.run;

test('integrity checks the complete index on every successful changes plan', () => {
  assert.equal(lineEndings.if, undefined);
  assert.deepEqual(needsOf(lineEndings), ['changes']);
  assert.equal(lineEndings.strategy, undefined);
  assert.ok(needsOf(ciOk).includes('integrity'));
  assert.deepEqual(lineEndings.steps[0].with, { 'persist-credentials': false });
  assert.equal(typeof lineEndingsScript, 'string');
  assert.match(lineEndingsScript, /^\s*set -euo pipefail$/m);
  assert.match(lineEndingsScript, /^\s*node --test test\/unit\/gitattributes\.test\.js$/m);
  const step = lineEndings.steps.find((s) => s.run === lineEndingsScript);
  assert.equal(step.if, undefined, 'the check step has no if');
  assert.notEqual(step['continue-on-error'], true, 'the check step blocks');
  assert.ok(!lineEndings.steps.some((s) => s['continue-on-error']), 'no step of integrity is report-only');
  assert.equal(lineEndings['continue-on-error'], undefined);
});

// A pull request that changes only docs/x.md (every job off) or
// packages/ui/a.css: the CRLF check runs in `integrity` either way, and a failed
// check fails `integrity` and so ci-ok.
for (const [file, expected] of [['docs/x.md', ''], ['packages/ui/a.css', 'app,test,ui']]) {
  test(`changes: ${file} only still runs the CRLF check`, () => {
    const outputs = changesFor([file]);
    assert.equal(on(outputs), expected);
    const results = Object.fromEntries(['test', 'ui', 'app'].map((j) => [j, outputs[j] === 'true' ? 'success' : 'skipped']));
    assert.equal(run(withChanges(results, outputs)).code, 0, 'green with the check passing');
    for (const integrity of ['failure', 'cancelled', 'skipped'])
      assert.equal(run(withChanges({ ...results, integrity }, outputs)).code, 1);
    const skippedAll = Object.fromEntries(Object.keys(results).map((j) => [j, 'skipped']));
    for (const r of ['failure', 'cancelled']) {
      const out = run(withChanges(skippedAll, outputs, r));
      assert.equal(out.code, 1, `changes ${r} (the check failed) fails ci-ok`);
      assert.match(out.out, new RegExp(`::error::job changes result: ${r}`));
    }
  });
}

// The check step itself, in a throwaway repository: a CRLF file stored in
// packages/ fails it (so ci-ok is red), the same tree with LF passes.
function lineEndingsIn(path, crlf) {
  const repo = mkdtempSync(join(tmpdir(), 'line-endings-'));
  const home = mkdtempSync(join(tmpdir(), 'line-endings-home-'));
  try {
    const env = { PATH: process.env.PATH, HOME: home, XDG_CONFIG_HOME: home, GIT_CONFIG_NOSYSTEM: '1' };
    const git = (args, input) => {
      const r = spawnSync('git', ['-c', 'core.autocrlf=false', ...args], { cwd: repo, encoding: 'utf8', input, env });
      assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
      return r.stdout.trim();
    };
    git(['init', '-q']);
    git(['config', 'user.email', 'a@example.invalid']);
    git(['config', 'user.name', 'a']);
    mkdirSync(join(repo, 'test', 'unit'), { recursive: true });
    for (const f of ['.gitattributes', 'test/unit/gitattributes.test.js']) {
      writeFileSync(join(repo, f), readFileSync(new URL(`../../${f}`, import.meta.url)));
    }
    git(['add', '.']);
    // .gitattributes would turn CRLF into LF on add, so the blob goes into
    // the index unfiltered, as a client without the file would store it.
    const body = crlf ? 'a { color: red; }\r\nb { color: blue; }\r\n' : 'a { color: red; }\nb { color: blue; }\n';
    const blob = git(['hash-object', '-w', '--no-filters', '--stdin'], body);
    git(['update-index', '--add', '--cacheinfo', `100644,${blob},${path}`]);
    git(['commit', '-q', '-m', 'change']);
    git(['checkout', '-q', '--', '.']);
    const r = spawnSync('bash', ['-c', lineEndingsScript], { cwd: repo, encoding: 'utf8', env });
    return { code: r.status, out: r.stdout + r.stderr };
  } finally {
    rmSync(repo, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  }
}

test('line-endings: CRLF in packages/ fails the check, LF passes', () => {
  assert.equal(typeof lineEndingsScript, 'string', 'changes has the line-endings:begin block');
  const bad = lineEndingsIn('packages/ui/a.css', true);
  assert.notEqual(bad.code, 0, bad.out);
  assert.match(bad.out, /packages\/ui\/a\.css/, 'the failure names the CRLF file');
  const good = lineEndingsIn('packages/ui/a.css', false);
  assert.equal(good.code, 0, good.out);
});

test('line-endings: CRLF in docs/ and a root .md file fails the check too', () => {
  for (const path of ['docs/x.md', 'README.md', 'catalog/a.ts']) {
    const r = lineEndingsIn(path, true);
    assert.notEqual(r.code, 0, `${path}: ${r.out}`);
  }
});

// ZEL-CI-WEB: the ui checks run as two parts of the matrix `ui`, `checks`
// (typecheck and the coverage check) and `unit` (every package's unit tests).
// ci-ok needs `ui`, so it needs both: a failure in either part fails `ui`.
// CI-BRZINA: the unit tests of ./src/** run in `checks`, after the typecheck,
// and `unit` runs the complement, so every workspace package runs in exactly
// one part and no part of its own waits for a runner for 25 s of tests.
const ui = jobsOf(workflow).ui;
const preglednik = jobsOf(workflow).preglednik;
const uiStep = (pattern, job = ui) => job.steps.filter((s) => typeof s.run === 'string' && pattern.test(s.run));

test('ui runs typecheck and unit tests in two blocking parts of its matrix', () => {
  const parts = ui.strategy.matrix.include.map((p) => p.part);
  assert.ok(parts.includes('checks') && parts.includes('unit'), parts.join(','));
  assert.ok(needsOf(ciOk).includes('ui'), 'ci-ok needs ui');
  assert.equal(ui.strategy['fail-fast'], "${{ github.event_name == 'pull_request' && github.event.pull_request.draft }}");
  const [typecheck] = uiStep(/^pnpm -r run typecheck --incremental --tsBuildInfoFile \.tsbuildinfo$/);
  const units = uiStep(/# unit-legs:begin/);
  // CI-WEB-UNIT-NOGE, CI-BRZ-WEB-5MIN: the unit tests are three parallel legs
  // of the part `unit` in one step; leg 3 is the negation of legs 1 and 2, so
  // every package still runs in exactly one leg (ci-unit-legs.test.js runs it).
  assert.equal(units.length, 1, 'one step runs every unit leg');
  assert.match(units[0].run, /pnpm -r "\$\{filters\[@\]\}" --filter "!\{\.\}" run test$/m);
  assert.ok(ui.strategy.matrix.include.every((p) => p.packages === undefined), 'no matrix entry carries a package filter any more');
  assert.deepEqual(ui.strategy.matrix.include.filter((p) => p.part === 'unit').map((p) => [p.leg, p.of]), [[1, 3], [2, 3], [3, 3]], 'three unit legs');
  assert.equal(typecheck?.if, "matrix.part == 'checks'");
  assert.equal(units[0].if, "matrix.part == 'unit' && needs.changes.outputs.ui-scope != 'related'");
  // CI-BRZINA: both axe shells run in one part; the light shell runs also
  // when the dark one failed, and nothing else may skip them.
  // CI-NACRT-BRZO: the browser parts are the job `preglednik`, which ci-ok
  // needs too, on the same filters as the coverage check in `ui (checks)`.
  assert.deepEqual(preglednik.strategy.matrix.include, [
    { part: 'behaviour', leg: 1, of: 3 }, { part: 'behaviour', leg: 2, of: 3 }, { part: 'behaviour', leg: 3, of: 3 }, { part: 'axe' },
  ]);
  assert.ok(needsOf(ciOk).includes('preglednik'), 'ci-ok needs preglednik');
  assert.equal(preglednik.strategy['fail-fast'], false);
  assert.deepEqual(preglednik.env, ui.env, 'the same filters');
  const [behaviour] = uiStep(/unknown behaviour leg/, preglednik);
  assert.equal(behaviour?.if, "matrix.part == 'behaviour'");
  const [dark] = uiStep(/--grep "\$AXE_DARK"$/, preglednik);
  const [light] = uiStep(/--grep "\$AXE_LIGHT"$/, preglednik);
  assert.equal(dark?.if, "matrix.part == 'axe'");
  assert.equal(light?.if, "always() && matrix.part == 'axe'");
  const [coverage] = uiStep(/the ui parts do not cover every catalogue test exactly once/);
  assert.equal(coverage?.if, "matrix.part == 'checks'");
  for (const job of [ui, preglednik]) {
    assert.ok(!job.steps.some((s) => s['continue-on-error']), 'no step is report-only');
    assert.equal(job['continue-on-error'], undefined);
  }
  // Only the browser parts install a browser; checks and unit need none.
  assert.deepEqual([...new Set(ui.strategy.matrix.include.map((p) => p.part))], ['checks', 'unit']);
  assert.equal(uiStep(/pw-install-deps\.sh/).length, 0);
  assert.equal(uiStep(/pw-install-deps\.sh/, preglednik).length, 0);
  assert.match(preglednik.container.image, /^mcr\.microsoft\.com\/playwright@sha256:[a-f0-9]{64}$/);
});

// The two guards of src/client that read the tree run whatever a change
// touches: in `ui (checks)` (the whole suite when client is on, the two alone
// otherwise), and in `integrity` when only test is on (public/), with no `ui`.
test('the tree guards of src/client run on every change that runs tests', () => {
  const run = 'pnpm exec vitest run no-direct-api.test.ts device-forget.test.ts';
  for (const name of ['no-direct-api', 'device-forget']) assert.ok(existsSync(new URL(`../../src/client/${name}.test.ts`, import.meta.url)), name);
  const only = (job) => job.steps.filter((s) => s.run === run);
  const [inUi, ...moreUi] = only(ui);
  assert.deepEqual([inUi?.if, inUi?.['working-directory'], moreUi.length], ["matrix.part == 'checks' && needs.changes.outputs.client != 'true'", 'src/client', 0]);
  const whole = ui.steps.find((s) => s.run === 'pnpm run test' && s['working-directory'] === 'src/client');
  assert.equal(whole.if, "matrix.part == 'checks' && needs.changes.outputs.client == 'true'");
  const integrity = jobsOf(workflow).integrity;
  const [outside] = only(integrity);
  const when = "needs.changes.outputs.test == 'true' && needs.changes.outputs.ui != 'true'";
  assert.equal(outside?.if, `\${{ ${when} }}`);
  const install = integrity.steps.find((s) => s['working-directory'] === 'src/client' && s.run.startsWith('pnpm install'));
  assert.ok(install.if.includes(`(${when})`), install.if);
  assert.ok(integrity.steps.indexOf(install) < integrity.steps.indexOf(outside), 'installed first');
  const publicOnly = changesFor(['public/app.js']);
  assert.deepEqual([publicOnly.test, publicOnly.ui], ['true', 'false']);
});

// CI-NACRT-BRZO (Daniel 22. 12. 2026): a draft runs only the quick checks and
// its ci-ok is never green; the full CI starts when the pull request leaves
// draft, also on the same head, and on every push outside draft.
const greenNeeds = needs({ changes: 'success', ui: 'success' });
const FULL = ['app', 'app-build', 'build', 'contract-drift', 'preglednik', 'sistem', 'test'];

test('ci-ok on a draft is red, also when every job succeeded', () => {
  const r = run(greenNeeds, { EVENT: 'pull_request', DRAFT: 'true' });
  assert.equal(r.code, 1);
  assert.match(r.out, /nacrt: puni CI nije pokrenut/);
});
test('ci-ok on a pull request is red when the draft state is unknown', () => {
  for (const DRAFT of ['', 'null', 'False', 'false ']) assert.notEqual(run(greenNeeds, { EVENT: 'pull_request', DRAFT }).code, 0, JSON.stringify(DRAFT));
  assert.notEqual(run(greenNeeds, { EVENT: 'pull_request' }).code, 0, 'DRAFT missing');
  assert.notEqual(run(greenNeeds, { DRAFT: 'false' }).code, 0, 'EVENT missing');
});
test('ci-ok passes outside draft, on a push, on the schedule and by hand', () => {
  assert.equal(run(greenNeeds).code, 0);
  for (const EVENT of ['push', 'schedule', 'workflow_dispatch']) assert.equal(run(greenNeeds, { EVENT, DRAFT: '' }).code, 0, EVENT);
});
test('changes: a draft runs only ui and client, whatever it changes', () => {
  assert.equal(on(changesFor(['docs/x.md'], { draft: 'true' })), '');
  for (const [files, opts] of [
    [['package.json']], [['.github/workflows/ci.yml']], [['src/client/api.ts']],
    [['src/client/api.ts'], { headRef: 'vlak/a' }], [['src/client/api.ts'], { base: false }],
  ]) {
    const o = changesFor(files, { ...opts, draft: 'true' });
    assert.equal(on(o), 'client,ui', files.join());
    for (const k of [...FULL, 'baselines']) assert.equal(o[k], 'false', `${files.join()} ${k}`);
  }
  assert.equal(on(changesFor(['catalog/src/a.ts'], { draft: 'true' })), 'ui');
  assert.equal(on(changesFor(['docs/x.md'], { headRef: 'vlak/a', draft: 'true' })), '');
});
test('changes: leaving draft on the same change turns the full CI on', () => {
  const full = changesFor(['package.json'], { draft: 'false' });
  for (const k of FULL) assert.equal(full[k], 'true', k);
  assert.deepEqual(changesFor(['package.json']), full, 'an unknown draft state runs the full CI');
});
test('changes: the draft state matters on a pull request only', () => {
  for (const event of ['push', 'schedule', 'workflow_dispatch']) {
    const o = changesFor(['docs/x.md'], { event, draft: 'true' });
    for (const k of [...FULL, 'ui', 'client', 'baselines']) assert.equal(o[k], 'true', `${event} ${k}`);
  }
});
test('changes: preglednik follows ui outside draft', () => {
  for (const files of [['docs/x.md'], ['catalog/src/a.ts'], ['src/client/api.ts'], ['e2e/a.spec.ts'], ['package.json']]) {
    const o = changesFor(files, { draft: 'false' });
    assert.equal(o.preglednik, o.ui, files.join());
  }
});
test('the draft state comes from the event, and changing it starts a run that replaces the older one', () => {
  const step = jobsOf(workflow).changes.steps.find((s) => s.id === 'paths');
  const last = ciOk.steps.find((s) => s.run === script);
  for (const s of [step, last]) {
    assert.equal(s.env.EVENT, '${{ github.event_name }}');
    assert.equal(s.env.DRAFT, '${{ github.event.pull_request.draft }}');
  }
  assert.deepEqual([...workflow.on.pull_request.types].sort(), ['converted_to_draft', 'opened', 'ready_for_review', 'reopened', 'synchronize']);
  assert.match(workflow.concurrency.group, /^ci-\$\{\{ github\.event\.pull_request\.number \|\|/);
  assert.match(workflow.concurrency['cancel-in-progress'], /^\$\{\{ github\.event_name == 'pull_request' \|\|/);
});

test('report-only jobs run only the catalogue baselines, when changes says baselines, outside ci-ok', () => {
  const jobs = jobsOf(workflow);
  for (const name of REPORT_ONLY) {
    const job = jobs[name];
    assert.ok(isMap(job), `${name} exists`);
    assert.ok(!needsOf(ciOk).includes(name), `ci-ok does not need ${name}`);
    assert.equal(job.if, "${{ needs.changes.outputs.baselines == 'true' }}", `${name} runs when changes says baselines`);
    assert.deepEqual(needsOf(job), ['changes'], `${name} needs changes only`);
    assert.equal(job.env?.BASELINES, ui.env.BASELINES, 'the same baseline filter as ui');
    const tests = job.steps.filter((s) => typeof s.run === 'string' && /playwright test|test:visual/.test(s.run));
    assert.equal(tests.length, 1, `${name} runs one test step`);
    assert.equal(tests[0]['continue-on-error'], true, 'the step only reports');
    assert.match(tests[0].run, /^pnpm --filter @ductura\/catalog run test:visual --grep "\$BASELINES" --shard="\$\{\{ matrix\.shard \}\}"$/);
    assert.equal(job.strategy['max-parallel'], 1);
    assert.deepEqual(job.strategy.matrix.shard, ['1/3', '2/3', '3/3']);
  }
});

test('contract-drift blocks (ARH-G1): in ci-ok, gated by changes, read-only, no secrets', () => {
  const job = jobsOf(workflow)['contract-drift'];
  assert.ok(isMap(job), 'contract-drift exists');
  assert.ok(needsOf(ciOk).includes('contract-drift'), 'ci-ok needs contract-drift');
  assert.equal(job['continue-on-error'], undefined, 'a failure is a failure');
  for (const s of job.steps) assert.equal(s['continue-on-error'], undefined, 'no step hides a failure');
  assert.deepEqual(needsOf(job), ['changes'], 'needs changes only');
  assert.deepEqual(job.permissions, { contents: 'read' });
  assert.doesNotMatch(JSON.stringify(job), /secrets\.|GITHUB_TOKEN|github\.token/, 'reads no secret');
  for (const s of job.steps) if (s.uses) assert.match(s.uses, /@[0-9a-f]{40} ?/, `${s.uses} pinned`);
  const drift = job.steps.find((s) => typeof s.run === 'string');
  // The script alone decides the exit code; download, modes and the server's address: contract-drift.test.js.
  assert.equal(drift.run.trim(), 'node scripts/ci/contract-drift.mjs', 'nothing swallows its exit code');
  assert.deepEqual(drift.env, { MODE: "${{ needs.changes.outputs.contract-strict == 'false' && 'warn' || 'strict' }}" }, 'strict unless changes said false');
  // Straight from the path rule: vec-zeleno.mjs passes on only the outputs it knows.
  assert.equal(jobsOf(workflow).changes.outputs['contract-strict'], '${{ steps.paths.outputs.contract-strict }}');
});
const strictFor = (files, options) => {
  const o = changesFor(files, options);
  return `${o['contract-drift']},${o['contract-strict']}`;
};
test('changes: a pull request that touches the contract or its check is strict', () => {
  for (const file of [
    'src/client/api.ts', 'src/client/package.json', 'src/client/migration-contracts.generated.json', 'src/client/migration-contract-types.generated.ts',
    'src/client/migration-contract-vectors.generated.json', 'src/client/revision-plan-types.generated.ts', 'src/client/č.ts',
    'scripts/server-contract-diff.mjs', 'scripts/schema-accepts.mjs', 'scripts/replay-contracts.mjs', 'scripts/ci/contract-drift.mjs',
    'test/unit/server-contract-diff.test.js', 'test/unit/contract-drift.test.js', '.github/workflows/ci.yml',
    'scripts/ci/vec-zeleno.mjs', 'test/unit/ci-ok.test.js', 'test/unit/vec-zeleno.test.js',
    'src/client/a"b.ts', 'src/client/a\\b.ts', 'src/client/a\tb.ts', 'src/client/a\nb.ts',
  ]) {
    assert.equal(strictFor([file]), 'true,true', file);
    assert.equal(strictFor(['docs/x.md', 'packages/app/src/a.tsx', file]), 'true,true', `${file} among others`);
  }
});
test('changes: any other pull request runs contract-drift as a warning', () => {
  for (const file of ['packages/app/src/a.tsx', 'src/components/a.tsx', 'src/clients/a.ts', 'scripts/other.mjs', 'e2e/a.ts', 'package.json', '.github/workflows/codeql.yml']) {
    assert.equal(strictFor([file], { headRef: 'claude/x' }), 'true,false', file);
  }
});
test('changes: a push, a schedule, a run by hand and a train are strict whatever they change', () => {
  for (const event of ['push', 'schedule', 'workflow_dispatch']) assert.equal(strictFor(['packages/app/src/a.tsx'], { event }), 'true,true', event);
  assert.equal(strictFor(['packages/app/src/a.tsx'], { headRef: 'vlak/web-1' }), 'true,true');
  assert.equal(strictFor(['package.json'], { headRef: 'vlak/web-1' }), 'true,true');
  assert.equal(strictFor(['packages/app/src/a.tsx'], { headRef: 'claude/arh-vlak-web-4' }), 'true,true');
  for (const headRef of ['claude/arh-e5-web', 'claude/arh-vlak', 'x/claude/arh-vlak-web-4', 'xvlak/a']) {
    assert.equal(strictFor(['packages/app/src/a.tsx'], { headRef }), 'true,false', headRef);
  }
});
test('changes: without a list of changed files contract-drift is strict', () => {
  assert.equal(strictFor(['packages/app/src/a.tsx'], { base: false }), 'true,true', 'no base sha');
  assert.equal(strictFor(['packages/app/src/a.tsx'], { missingBase: true }), 'true,true', 'diff failed');
  assert.equal(strictFor([]), 'true,true', 'empty diff');
  assert.equal(strictFor(['packages/app/src/a.tsx'], { mergeCommit: true }), 'true,false', 'the merge commit still has the list');
});
test('changes: the list of files names both ends of a move', () => {
  // One git diff, in names(), and both lists (base sha, merge commit) come from it.
  const diffs = changesScript.match(/git [^|)]*diff [^|)]*/g);
  assert.equal(diffs.length, 1);
  assert.match(diffs[0], /--no-renames/, 'a file moved out of src/client/ counts as touched');
  assert.equal(changesScript.match(/files="\$\(/g).length, 2);
  assert.equal(changesScript.match(/files="\$\(names /g).length, 2);
});
// git quotes such a name unless it is asked for -z, and a quoted name matches no path rule.
test('changes: a name with a quote, a backslash, a tab or a line break keeps its path', () => {
  for (const name of ['a"b', 'a\\b', 'a\tb', 'a\nb']) {
    assert.equal(on(changesFor([`src/components/${name}.tsx`])), 'app,test,ui', JSON.stringify(name));
    assert.equal(on(changesFor([`catalog/${name}.ts`], { mergeCommit: true })), 'test,ui', JSON.stringify(name));
  }
});
// More than a pipe holds (64 KiB) after the one file that decides.
test('changes: one deciding file at the top of a very long list still counts', () => {
  const long = Array.from({ length: 1500 }, (_, i) => `docs/${'x'.repeat(200)}${i}.md`);
  assert.equal(on(changesFor(['.github/dependabot.yml', ...long])), 'app,client,test,ui');
  assert.equal(on(changesFor(['config/a.json', ...long])), 'test');
  assert.equal(on(changesFor(long)), '');
});
test('ci-ok is red when contract-drift fails, or is skipped although changes turned it on', () => {
  assert.equal(run(needs({ changes: 'success', 'contract-drift': 'success' })).code, 0);
  assert.notEqual(run(needs({ changes: 'success', 'contract-drift': 'failure' })).code, 0);
  assert.notEqual(run(withChanges({ 'contract-drift': 'skipped' }, { 'contract-drift': 'true' })).code, 0);
});
test('changes: contract-drift runs for the code that names operations and for its own script', () => {
  for (const [file, expected] of [
    ['docs/x.md', 'false'], ['catalog/src/a.ts', 'true'], ['src/client/migration-contracts.generated.json', 'true'],
    ['packages/app/src/a.tsx', 'true'], ['scripts/server-contract-diff.mjs', 'true'], ['scripts/schema-accepts.mjs', 'true'], ['package.json', 'true'],
  ]) assert.equal(changesFor([file])['contract-drift'], expected, file);
});

// The baselines run in the report-only job only: no blocking job greps them in,
// and ui still filters them out of every part (its coverage check counts them out).
test('no blocking job runs the baselines', () => {
  for (const [name, job] of Object.entries(jobsOf(workflow))) {
    if (REPORT_ONLY.includes(name)) continue;
    for (const s of job.steps ?? []) {
      if (typeof s.run !== 'string') continue;
      assert.doesNotMatch(s.run, /--grep "\$BASELINES"/, `${name}: ${s.name ?? s.run}`);
    }
  }
});

// ZEL-CI-RED: the checks of src/client run in the ui part `checks`, only when
// `changes` says client, and the read-only package token reaches its install
// step only.
test('the client checks run in the ui part checks when changes says client', () => {
  const when = "matrix.part == 'checks' && needs.changes.outputs.client == 'true'";
  const [typecheck] = uiStep(/^pnpm run typecheck$/);
  const [tests] = uiStep(/^pnpm run test$/);
  for (const s of [typecheck, tests]) {
    assert.equal(s?.if, when, s?.name);
    assert.equal(s['working-directory'], 'src/client', s.name);
  }
  const withToken = ui.steps.filter((s) => s.env?.NODE_AUTH_TOKEN);
  assert.equal(withToken.length, 1);
  assert.equal(withToken[0].if, "matrix.part == 'checks'");
  assert.equal(ui.permissions?.packages, 'read');
  assert.equal(jobsOf(workflow).client, undefined, 'no separate client job');
});

// ZEL-CI-RED: the host is built once and every app shard starts that build;
// no shard builds again. CI-BRZINA: the build is a job of its own, so `changes`
// stays a few seconds; it runs only when app or sistem needs it (the `build`
// output of `changes`), and both wait for it.
test('app shards download the one build of the job build', () => {
  const jobs = jobsOf(workflow);
  const build = jobs.build;
  const app = jobs.app;
  assert.deepEqual(needsOf(app), ['changes', 'build']);
  assert.equal(jobs['app-build'], undefined, 'no separate app-build job');
  const step = build.steps.find((s) => s.run === 'pnpm run build');
  assert.equal(step?.env?.INSTITUTION_SERVER_URL, 'http://127.0.0.1:9');
  const upload = build.steps.find((s) => String(s.uses).startsWith('actions/upload-artifact@'));
  assert.equal(upload.with.name, 'app-build');
  assert.equal(upload.with['compression-level'], 1);
  for (const job of [build, app]) {
    const paths = job.steps[0].with['sparse-checkout'].trim().split('\n');
    assert.deepEqual(paths, ['/*', '!/docs/design/**/*.png', '!/catalog/e2e/**/*.png', '!/docs/snimke/']);
  }
  assert.equal(upload.with['include-hidden-files'], true);
  assert.equal(upload.with['if-no-files-found'], 'error');
  const download = app.steps.findIndex((s) => String(s.uses).startsWith('actions/download-artifact@'));
  const e2e = app.steps.findIndex((s) => typeof s.run === 'string' && s.run.includes('test:e2e'));
  assert.ok(download >= 0 && download < e2e, 'the shard downloads the build before the e2e');
  assert.equal(app.steps[download].with.path, 'packages/app/.next');
  assert.ok(!app.steps.some((s) => typeof s.run === 'string' && /\bbuild\b/.test(s.run)), 'no shard builds');
});

// ZEL-CI-RED: a newer push to the migration base cancels the older run, as a
// newer push to a pull request does; a push to main never.
test('concurrency cancels older pull request and base runs, never main', () => {
  const { group, 'cancel-in-progress': cancel } = workflow.concurrency;
  assert.match(group, /github\.event\.pull_request\.number/);
  assert.ok(group.includes("github.event_name == 'push' && github.ref == 'refs/heads/main'"));
  assert.deepEqual([...group.matchAll(/endsWith\(github\.run_number, '(\d)'\)/g)].map(m => m[1]), ['1','3','5','7','9']);
  assert.ok(group.includes("&& 'push-main-odd') ||"));
  assert.ok(group.includes("format('{0}-{1}', github.event_name, github.ref)"));
  assert.match(cancel, /github\.event_name == 'pull_request'/);
  assert.match(cancel, /github\.ref == 'refs\/heads\/migracija\/kopija-ductus-front'/);
  assert.doesNotMatch(cancel, /refs\/heads\/main/);
});

// CI-WEB-NOGE: the system pass takes the build of changes instead of
// building the host itself; the fake server URL baked into it is replaced.
test('sistem downloads the build of the job build and does not build again', () => {
  const jobs = jobsOf(workflow);
  assert.deepEqual(needsOf(jobs.sistem), ['changes', 'build']);
  assert.equal(jobs.sistem.with?.build_artifact, true);
  // The build job runs only when changes says build, and no step of changes builds.
  assert.deepEqual(needsOf(jobs.build), ['changes']);
  assert.equal(jobs.build.if, "${{ needs.changes.outputs.build == 'true' }}");
  assert.ok(jobs.build.steps.some((s) => s.run === 'pnpm run build'), 'build builds the host');
  assert.ok(!jobs.changes.steps.some((s) => s.run === 'pnpm run build'), 'changes does not build');
  // ci-ok treats a skipped build as fine only when changes says build=false, so the output must exist.
  for (const o of [changesFor(['docs/x.md']), changesFor(['packages/app/src/a.tsx']), changesFor(['packages/app/src/host/editor/a.tsx']), changesFor(['docs/x.md'], { event: 'push' })]) {
    assert.equal(o.build, o.app === 'true' || o.sistem === 'true' ? 'true' : 'false', JSON.stringify(o));
  }
  const sistem =jobsOf(workflowOf(readFileSync(new URL('sistem.yml', dir), 'utf8'))).sistem;
  const download = sistem.steps.find((s) => String(s.uses).startsWith('actions/download-artifact@'));
  assert.equal(download.with.name, 'app-build');
  assert.equal(download.with.path, 'Institution_front_web_chrome/packages/app/.next');
  assert.equal(download.if, '${{ inputs.build_artifact }}');
  const patch = sistem.steps.find((s) => /routes-manifest/.test(s.run ?? ''));
  assert.match(patch.run, /routes-manifest\.json/);
  assert.match(patch.run, /exit 1/);
  const front = sistem.steps.find((s) => /pnpm start/.test(s.run ?? ''));
  assert.match(front.run, /if \[ "\$BUILD_ARTIFACT" != "true" \]; then pnpm build; fi/);
});

test('Studio remains mandatory whenever the host is built, independently of Next', () => {
  const { build, integrity } = jobsOf(workflow);
  const preview = integrity.steps.find(s => s.run === 'node scripts/design-studio/prepare.mjs');
  const upload = integrity.steps.find(s => s.with?.path === 'dist/web124');
  assert.equal(preview.if, build.if);
  assert.equal(upload.if, build.if);
  assert.equal(upload.with['if-no-files-found'], 'error');
  assert.ok(integrity.steps.indexOf(preview) < integrity.steps.indexOf(upload));
  assert.ok(build.steps.some(s => s.run === 'node scripts/design-studio/check-production.mjs'));
  assert.ok(needsOf(ciOk).includes('integrity'));
  assert.ok(needsOf(ciOk).includes('build'));
});
