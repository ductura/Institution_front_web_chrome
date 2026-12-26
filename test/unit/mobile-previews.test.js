import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parse } from 'yaml';

const workflow = parse(readFileSync(new URL('../../.github/workflows/mobile-previews.yml', import.meta.url), 'utf8'));
const job = workflow.jobs.sync;
const script = job.steps[0].run.split("<<'PY'\n")[1].split('failed = False')[0];

test('preview secrets are restricted to main with no PR checkout', () => {
  assert.deepEqual(Object.keys(workflow.on).sort(), ['schedule', 'workflow_dispatch']);
  assert.match(job.if, /github.ref == 'refs\/heads\/main'/);
  assert.equal(job.environment, 'staging');
  assert.equal(job.steps.length, 1);
  assert.equal(job.steps[0].uses, undefined);
  assert.deepEqual(workflow.permissions, {contents:'read', 'pull-requests':'read'});
});

test('preview pins commits, ignores forks and never promotes stale or production builds', () => {
  const result = spawnSync('python3', ['-'], { encoding:'utf8', env:{PATH:process.env.PATH,PROJECT:'prj_example',TEAM:'team_example'},input:script+`
sha='a'*40
calls=[]
record={'id':'dpl_1','meta':{'githubCommitSha':sha},'target':None,'state':'READY'}
deployments=[]
current={}
def api(path, body=None, optional=False):
    if body: calls.append((path,body))
    if '/git/ref/' in path: return {'object':{'sha':sha}}
    if '/pulls?' in path: return [{'number':n,'head':{'sha':sha,'repo':{'id':i}}} for n,i in [(1,1457279534),(2,123)]]
    if path.startswith('/v4/'): return current
    if path.startswith('/v6/'): return {'deployments':deployments}
    if path=='/v13/deployments': return {'id':'dpl_1'}
    if path=='/v13/deployments/dpl_1': return {**record,'readyState':'READY','projectId':project}
    if path=='/v2/deployments/dpl_1/aliases': current.update(projectId=project,deploymentId='dpl_1'); return {}
    raise AssertionError(path)
assert list(heads())==[('main',sha),('pr-1',sha)]
assert sync('main',sha)=='requested'
request=calls.pop()[1]
assert 'target' not in request and request['gitSource']['ref']==request['gitSource']['sha']==sha
deployments.append(record)
record['state']='ERROR'
assert sync('main',sha)=='unavailable' and not calls
record['state']='READY'
assert sync('pr-2',sha)=='superseded' and not calls
assert sync('pr-1',sha)=='updated'
assert calls.pop()[1]=={'alias':'ductura-pregled-pr-1.vercel.app'}
assert sync('pr-1',sha)=='current' and not calls
record['target']='production'
assert sync('main',sha)=='requested' and 'target' not in calls.pop()[1]
current['projectId']='wrong'
try: sync('main',sha)
except ValueError: pass
else: raise AssertionError('foreign alias')
assert not calls
`});
  assert.equal(result.status, 0, result.stderr);
});
